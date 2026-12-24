import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { MedicalAccessService } from '../medical/medical-access.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePaymentDto,
  PaymentsQueryDto,
  StartOnlinePaymentDto,
} from './dto/payments.dto';
import { PaymentGateway } from './payment-gateway.service';

const paymentInclude = {
  patient: { select: { id: true, firstName: true, lastName: true } },
  allocations: {
    include: {
      treatment: { select: { id: true, description: true, date: true } },
    },
  },
} satisfies Prisma.PaymentInclude;

export interface StripeEvent {
  type: string;
  data: { object: { metadata?: { paymentId?: string } } };
}

const D = (n: number | string | Prisma.Decimal) => new Prisma.Decimal(n);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly access: MedicalAccessService,
    private readonly audit: AuditService,
    private readonly gateway: PaymentGateway,
    private readonly notifications: NotificationsService,
  ) {}

  /** Cash / card payment recorded by a doctor (or admin) at the clinic. */
  async createManual(user: AuthUser, dto: CreatePaymentDto) {
    const actor = await this.actors.resolve(user);
    if (actor.role === 'DOCTOR') {
      await this.access.assertPatientAccess(actor, dto.patientId, true);
    }

    const amount = D(dto.amount);
    const allocated = dto.allocations.reduce(
      (s, a) => s.plus(D(a.amount)),
      D(0),
    );
    if (!allocated.eq(amount)) {
      throw new BadRequestException('Allocations must add up to the amount.');
    }
    const ids = dto.allocations.map((a) => a.treatmentId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A treatment may appear only once.');
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      await this.lockPatient(tx, dto.patientId);
      for (const a of dto.allocations) {
        await this.assertCanAllocate(
          tx,
          a.treatmentId,
          dto.patientId,
          D(a.amount),
        );
      }
      const created = await tx.payment.create({
        data: {
          patientId: dto.patientId,
          amount,
          method: dto.method,
          status: 'COMPLETED',
          allocations: {
            create: dto.allocations.map((a) => ({
              treatmentId: a.treatmentId,
              amount: D(a.amount),
            })),
          },
        },
        include: paymentInclude,
      });
      await this.audit.log(
        {
          userId: user.userId,
          action: 'CREATE',
          entity: 'Payment',
          entityId: created.id,
          newValue: created,
        },
        tx,
      );
      return created;
    });
    return payment;
  }

  /** Patient starts an online payment: returns the provider checkout URL. */
  async startOnline(user: AuthUser, dto: StartOnlinePaymentDto) {
    const actor = await this.actors.resolve(user);
    const patientId = actor.patientId!;

    const account = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { email: true },
    });

    const payment = await this.prisma.$transaction(async (tx) => {
      await this.lockPatient(tx, patientId);
      const outstanding = await this.outstanding(
        tx,
        dto.treatmentId,
        patientId,
      );
      const amount = dto.amount ? D(dto.amount) : outstanding;
      if (amount.lte(0) || amount.gt(outstanding)) {
        throw new BadRequestException(
          `Invalid amount. Outstanding balance: ${outstanding.toFixed(2)}.`,
        );
      }
      return tx.payment.create({
        data: {
          patientId,
          amount,
          method: 'ONLINE',
          status: 'PENDING',
          allocations: {
            create: [{ treatmentId: dto.treatmentId, amount }],
          },
        },
        include: paymentInclude,
      });
    });

    try {
      const { checkoutUrl } = await this.gateway.createCheckout({
        paymentId: payment.id,
        amountMinor: payment.amount.mul(100).toNumber(),
        description: `DenTh - tratament #${dto.treatmentId}`,
        customerEmail: account!.email,
      });
      return { payment, checkoutUrl, provider: this.gateway.mode };
    } catch (error) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      throw error;
    }
  }

  /** MOCK provider only: the patient "pays" on the fake checkout page. */
  async mockConfirm(user: AuthUser, id: number) {
    if (this.gateway.mode !== 'mock') {
      throw new ForbiddenException(
        'Not available with a real payment provider.',
      );
    }
    const actor = await this.actors.resolve(user);
    const payment = await this.prisma.payment.findFirst({
      where: { id, patientId: actor.patientId, method: 'ONLINE' },
    });
    if (!payment) throw new NotFoundException('Payment not found.');
    return this.completeOnline(payment.id);
  }

  /** Called by the Stripe webhook controller after the signature check. */
  async handleStripeEvent(event: StripeEvent) {
    const paymentId = Number(event.data.object.metadata?.paymentId);
    if (!paymentId) return;

    if (event.type === 'checkout.session.completed') {
      await this.completeOnline(paymentId);
    } else if (event.type === 'checkout.session.expired') {
      await this.prisma.payment.updateMany({
        where: { id: paymentId, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
    }
  }

  async refund(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const payment = await this.loadForActor(actor, id);
    if (payment.status !== 'COMPLETED') {
      throw new ConflictException('Only completed payments can be refunded.');
    }
    if (actor.role === 'DOCTOR') {
      await this.access.assertPatientAccess(actor, payment.patientId, true);
    }
    // NOTE: this records the refund in DenTh. For ONLINE payments the money
    // must still be returned from the provider dashboard.
    const updated = await this.prisma.payment.update({
      where: { id },
      data: { status: 'REFUNDED' },
      include: paymentInclude,
    });
    await this.audit.log({
      userId: user.userId,
      action: 'UPDATE',
      entity: 'Payment',
      entityId: id,
      oldValue: { status: payment.status },
      newValue: { status: 'REFUNDED' },
    });
    return updated;
  }

  async list(user: AuthUser, q: PaymentsQueryDto) {
    const actor = await this.actors.resolve(user);
    const where: Prisma.PaymentWhereInput = {
      AND: [
        this.scopeFor(actor),
        {
          patientId: q.patientId,
          status: q.status,
          date: {
            gte: q.from ? new Date(q.from) : undefined,
            lte: q.to ? new Date(q.to) : undefined,
          },
        },
      ],
    };
    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: paymentInclude,
        orderBy: { date: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.payment.count({ where }),
    ]);
    return paged(data, total, q);
  }

  async get(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    return this.loadForActor(actor, id);
  }

  // ---------------------------------------------------------------- helpers

  private async completeOnline(paymentId: number) {
    const result = await this.prisma.payment.updateMany({
      where: { id: paymentId, status: 'PENDING', method: 'ONLINE' },
      data: { status: 'COMPLETED', date: new Date() },
    });
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        ...paymentInclude,
        patient: {
          select: { id: true, userId: true, firstName: true, lastName: true },
        },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found.');

    if (result.count > 0) {
      await this.audit.log({
        userId: null,
        action: 'UPDATE',
        entity: 'Payment',
        entityId: paymentId,
        oldValue: { status: 'PENDING' },
        newValue: { status: 'COMPLETED' },
      });
      await this.notifications.notify(
        payment.patient.userId,
        'GENERAL',
        {
          ro: `Plata de ${payment.amount.toFixed(2)} RON a fost confirmată. Mulțumim!`,
          en: `Your payment of ${payment.amount.toFixed(2)} RON was confirmed. Thank you!`,
        },
        'BOTH',
      );
    } else if (payment.status !== 'COMPLETED') {
      throw new ConflictException('The payment is not pending.');
    }
    return payment;
  }

  /** Serialises payment operations of one patient (prevents overpaying). */
  private async lockPatient(tx: Prisma.TransactionClient, patientId: number) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${1_000_000_000 + patientId})`;
  }

  /** What can still be paid on a treatment (completed + pending count as paid). */
  private async outstanding(
    tx: Prisma.TransactionClient,
    treatmentId: number,
    patientId: number,
  ) {
    const treatment = await tx.treatment.findUnique({
      where: { id: treatmentId },
      include: {
        medicalRecord: { select: { patientId: true } },
        items: true,
        paymentAllocations: {
          include: { payment: { select: { status: true } } },
        },
      },
    });
    if (!treatment || treatment.medicalRecord.patientId !== patientId) {
      throw new NotFoundException(
        `Treatment ${treatmentId} not found for this patient.`,
      );
    }
    const total = treatment.items.reduce(
      (s, i) => s.plus(i.unitPrice.mul(i.quantity)),
      D(0),
    );
    const reserved = treatment.paymentAllocations
      .filter(
        (a) =>
          a.payment.status === 'COMPLETED' || a.payment.status === 'PENDING',
      )
      .reduce((s, a) => s.plus(a.amount), D(0));
    return total.minus(reserved);
  }

  private async assertCanAllocate(
    tx: Prisma.TransactionClient,
    treatmentId: number,
    patientId: number,
    amount: Prisma.Decimal,
  ) {
    const outstanding = await this.outstanding(tx, treatmentId, patientId);
    if (amount.gt(outstanding)) {
      throw new BadRequestException(
        `Treatment ${treatmentId}: amount exceeds the outstanding balance (${outstanding.toFixed(2)}).`,
      );
    }
  }

  private scopeFor(actor: Actor): Prisma.PaymentWhereInput {
    switch (actor.role) {
      case 'PATIENT':
        return { patientId: actor.patientId };
      case 'DOCTOR':
        return {
          allocations: {
            some: { treatment: { doctor: { clinicId: actor.clinicId } } },
          },
        };
      case 'ADMIN':
        return {};
      default:
        throw new ForbiddenException();
    }
  }

  private async loadForActor(actor: Actor, id: number) {
    const payment = await this.prisma.payment.findFirst({
      where: { AND: [{ id }, this.scopeFor(actor)] },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Payment not found.');
    return payment;
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { dateOnly } from '../common/time.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateTreatmentDto,
  TreatmentItemDto,
  TreatmentsQueryDto,
  UpdateTreatmentDto,
} from './dto/medical.dto';
import { MedicalAccessService } from './medical-access.service';

export const treatmentInclude = {
  doctor: { select: { id: true, firstName: true, lastName: true } },
  medicalRecord: { select: { patientId: true } },
  items: {
    include: {
      clinicMedicalService: {
        select: { medicalService: { select: { id: true, name: true } } },
      },
    },
  },
  medicalDocuments: true,
  paymentAllocations: {
    include: { payment: { select: { status: true } } },
  },
} satisfies Prisma.TreatmentInclude;

type TreatmentFull = Prisma.TreatmentGetPayload<{
  include: typeof treatmentInclude;
}>;

/**
 * Total / paid / balance of a treatment. "Paid" counts only COMPLETED
 * payments; pending online payments are reported separately.
 */
export function treatmentTotals(t: TreatmentFull) {
  const zero = new Prisma.Decimal(0);
  const total = t.items.reduce(
    (sum, i) => sum.plus(i.unitPrice.mul(i.quantity)),
    zero,
  );
  const paid = t.paymentAllocations
    .filter((a) => a.payment.status === 'COMPLETED')
    .reduce((sum, a) => sum.plus(a.amount), zero);
  const pending = t.paymentAllocations
    .filter((a) => a.payment.status === 'PENDING')
    .reduce((sum, a) => sum.plus(a.amount), zero);
  return { total, paid, pending, balance: total.minus(paid) };
}

@Injectable()
export class TreatmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly access: MedicalAccessService,
    private readonly audit: AuditService,
  ) {}

  async create(user: AuthUser, dto: CreateTreatmentDto) {
    const actor = await this.actors.resolve(user);
    await this.access.assertPatientAccess(actor, dto.patientId, true);

    if (dto.appointmentId) {
      const appt = await this.prisma.appointment.findUnique({
        where: { id: dto.appointmentId },
        include: { treatment: { select: { id: true } } },
      });
      if (!appt || appt.patientId !== dto.patientId) {
        throw new BadRequestException(
          'Appointment does not match the patient.',
        );
      }
      if (appt.doctorId !== actor.doctorId) {
        throw new ForbiddenException('This is not your appointment.');
      }
      if (appt.treatment) {
        throw new ConflictException('A treatment already exists for it.');
      }
      if (appt.status !== 'CONFIRMED' && appt.status !== 'COMPLETED') {
        throw new BadRequestException(
          'The appointment must be confirmed or completed.',
        );
      }
    }

    const items = await this.priceItems(actor.clinicId!, dto.items ?? []);

    const id = await this.prisma.$transaction(async (tx) => {
      const record = await this.access.getOrCreateRecord(dto.patientId, tx);
      const created = await tx.treatment.create({
        data: {
          medicalRecordId: record.id,
          appointmentId: dto.appointmentId,
          doctorId: actor.doctorId!,
          description: dto.description,
          date: dto.date
            ? dateOnly(dto.date.slice(0, 10))
            : dateOnly(new Date().toISOString().slice(0, 10)),
          items: { create: items },
        },
      });
      // Documenting the treatment completes the visit.
      if (dto.appointmentId) {
        await tx.appointment.updateMany({
          where: { id: dto.appointmentId, status: 'CONFIRMED' },
          data: { status: 'COMPLETED' },
        });
      }
      await this.audit.log(
        {
          userId: user.userId,
          action: 'CREATE',
          entity: 'Treatment',
          entityId: created.id,
          newValue: { ...dto },
        },
        tx,
      );
      return created.id;
    });

    return this.get(user, id);
  }

  /** Doctor: treatments of a patient (?patientId=). Patient: his own. */
  async list(user: AuthUser, q: TreatmentsQueryDto) {
    const actor = await this.actors.resolve(user);

    let patientId: number;
    if (actor.role === 'PATIENT') {
      patientId = actor.patientId!;
    } else {
      if (!q.patientId) {
        throw new BadRequestException('patientId is required.');
      }
      patientId = q.patientId;
    }
    await this.access.assertPatientAccess(actor, patientId);

    const where: Prisma.TreatmentWhereInput = {
      medicalRecord: { patientId },
    };
    const [rows, total] = await Promise.all([
      this.prisma.treatment.findMany({
        where,
        include: treatmentInclude,
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        ...pageArgs(q),
      }),
      this.prisma.treatment.count({ where }),
    ]);
    return paged(
      rows.map((t) => this.present(t)),
      total,
      q,
    );
  }

  async get(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const treatment = await this.load(id);
    await this.access.assertPatientAccess(
      actor,
      treatment.medicalRecord.patientId,
    );
    return this.present(treatment);
  }

  async update(user: AuthUser, id: number, dto: UpdateTreatmentDto) {
    const actor = await this.actors.resolve(user);
    const before = await this.load(id);
    await this.access.assertPatientAccess(
      actor,
      before.medicalRecord.patientId,
      true,
    );
    this.assertAuthor(actor, before);

    const items = dto.items
      ? await this.priceItems(actor.clinicId!, dto.items)
      : null;

    await this.prisma.$transaction(async (tx) => {
      if (items) {
        // Items cannot shrink below what is already allocated to payments.
        const total = items.reduce(
          (s, i) => s.plus(new Prisma.Decimal(i.unitPrice).mul(i.quantity)),
          new Prisma.Decimal(0),
        );
        const allocated = before.paymentAllocations
          .filter(
            (a) =>
              a.payment.status !== 'FAILED' && a.payment.status !== 'REFUNDED',
          )
          .reduce((s, a) => s.plus(a.amount), new Prisma.Decimal(0));
        if (total.lt(allocated)) {
          throw new ConflictException(
            'The new total is lower than the amount already paid or pending.',
          );
        }
        await tx.treatmentItem.deleteMany({ where: { treatmentId: id } });
        await tx.treatmentItem.createMany({
          data: items.map((i) => ({ ...i, treatmentId: id })),
        });
      }
      await tx.treatment.update({
        where: { id },
        data: {
          description: dto.description,
          date: dto.date ? dateOnly(dto.date.slice(0, 10)) : undefined,
        },
      });
      await this.audit.log(
        {
          userId: user.userId,
          action: 'UPDATE',
          entity: 'Treatment',
          entityId: id,
          oldValue: {
            description: before.description,
            date: before.date,
            items: before.items.map((i) => ({
              clinicMedicalServiceId: i.clinicMedicalServiceId,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
            })),
          },
          newValue: dto,
        },
        tx,
      );
    });

    return this.get(user, id);
  }

  async remove(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const before = await this.load(id);
    await this.access.assertPatientAccess(
      actor,
      before.medicalRecord.patientId,
      true,
    );
    this.assertAuthor(actor, before);

    if (before.paymentAllocations.length > 0) {
      throw new ConflictException(
        'A treatment with payments cannot be deleted.',
      );
    }
    await this.prisma.treatment.delete({ where: { id } });
    await this.audit.log({
      userId: user.userId,
      action: 'DELETE',
      entity: 'Treatment',
      entityId: id,
      oldValue: { description: before.description, date: before.date },
    });
    return { message: 'Treatment deleted.' };
  }

  /** Loads a treatment or fails with 404. Used by documents / payments too. */
  async load(id: number): Promise<TreatmentFull> {
    const treatment = await this.prisma.treatment.findUnique({
      where: { id },
      include: treatmentInclude,
    });
    if (!treatment) throw new NotFoundException('Treatment not found.');
    return treatment;
  }

  present(t: TreatmentFull) {
    const { medicalRecord, paymentAllocations, ...rest } = t;
    void paymentAllocations;
    return {
      ...rest,
      patientId: medicalRecord.patientId,
      totals: treatmentTotals(t),
    };
  }

  private assertAuthor(actor: Actor, t: TreatmentFull) {
    if (actor.doctorId !== t.doctorId) {
      throw new ForbiddenException(
        'Only the doctor who created it can change it.',
      );
    }
  }

  /** Looks up current clinic prices and freezes them into the items. */
  private async priceItems(clinicId: number, items: TreatmentItemDto[]) {
    const ids = items.map((i) => i.clinicMedicalServiceId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each service may appear only once.');
    }
    if (ids.length === 0) return [];

    const services = await this.prisma.clinicMedicalService.findMany({
      where: { id: { in: ids }, clinicId },
    });
    if (services.length !== ids.length) {
      throw new BadRequestException(
        'Some services are not offered in your clinic.',
      );
    }
    const price = new Map(services.map((s) => [s.id, s.price]));
    return items.map((i) => ({
      clinicMedicalServiceId: i.clinicMedicalServiceId,
      quantity: i.quantity,
      unitPrice: price.get(i.clinicMedicalServiceId)!,
    }));
  }
}

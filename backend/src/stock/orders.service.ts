import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { EmailService } from '../email/email.service';
import { supplierOrderTemplate } from '../email/email.templates';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto, OrdersQueryDto } from './dto/stock.dto';

const orderInclude = {
  supplier: { select: { id: true, name: true, email: true } },
  doctor: {
    select: { id: true, firstName: true, lastName: true, clinicId: true },
  },
  items: {
    include: {
      stockItem: { select: { id: true, name: true, unit: true } },
    },
  },
} satisfies Prisma.OrderInclude;

/** Allowed status flow: SENT -> CONFIRMED -> DELIVERED. */
const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  SENT: 'CONFIRMED',
  CONFIRMED: 'DELIVERED',
  DELIVERED: null,
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  /** A doctor orders stock of his own clinic from a supplier. */
  async create(user: AuthUser, dto: CreateOrderDto) {
    const actor = await this.actors.resolve(user);

    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found.');

    const ids = dto.items.map((i) => i.stockItemId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each stock item may appear only once.');
    }
    const stockItems = await this.prisma.stockItem.findMany({
      where: { id: { in: ids }, clinicId: actor.clinicId },
    });
    if (stockItems.length !== ids.length) {
      throw new BadRequestException('Some items do not belong to your clinic.');
    }

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          supplierId: supplier.id,
          doctorId: actor.doctorId!,
          items: {
            create: dto.items.map((i) => ({
              stockItemId: i.stockItemId,
              quantity: i.quantity,
              unitPrice: new Prisma.Decimal(i.unitPrice),
            })),
          },
        },
        include: orderInclude,
      });
      await this.audit.log(
        {
          userId: user.userId,
          action: 'CREATE',
          entity: 'Order',
          entityId: created.id,
          newValue: dto,
        },
        tx,
      );
      return created;
    });

    const clinic = await this.prisma.clinic.findUnique({
      where: { id: actor.clinicId! },
      select: { name: true },
    });
    const mail = supplierOrderTemplate(
      order.id,
      clinic?.name ?? 'DenTh',
      order.items.map((i) => ({
        name: i.stockItem.name,
        quantity: i.quantity,
        unit: i.stockItem.unit,
      })),
    );
    await this.email.send(supplier.email, mail.subject, mail.text);

    return order;
  }

  async list(user: AuthUser, q: OrdersQueryDto) {
    const actor = await this.actors.resolve(user);
    const where: Prisma.OrderWhereInput = {
      status: q.status,
      supplierId: q.supplierId,
      doctor: actor.role === 'ADMIN' ? undefined : { clinicId: actor.clinicId },
    };
    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { date: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.order.count({ where }),
    ]);
    return paged(data, total, q);
  }

  async get(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    return this.loadForActor(actor, id);
  }

  /**
   * Moves the order one step forward. When it becomes DELIVERED the
   * ordered quantities are added to the clinic stock, atomically.
   */
  async advance(user: AuthUser, id: number, target: OrderStatus) {
    const actor = await this.actors.resolve(user);
    const order = await this.loadForActor(actor, id);
    if (actor.role !== 'DOCTOR' && actor.role !== 'ADMIN') {
      throw new ForbiddenException();
    }

    if (NEXT_STATUS[order.status] !== target) {
      throw new ConflictException(
        `Invalid status change ${order.status} -> ${target}.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id, status: order.status },
        data: { status: target },
      });
      if (claimed.count === 0) {
        throw new ConflictException('The order was changed by someone else.');
      }
      if (target === 'DELIVERED') {
        for (const item of order.items) {
          await tx.stockItem.update({
            where: { id: item.stockItemId },
            data: { quantity: { increment: item.quantity } },
          });
        }
      }
      await this.audit.log(
        {
          userId: user.userId,
          action: 'UPDATE',
          entity: 'Order',
          entityId: id,
          oldValue: { status: order.status },
          newValue: { status: target },
        },
        tx,
      );
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
    });
  }

  private async loadForActor(actor: Actor, id: number) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Order not found.');
    this.actors.assertClinicAccess(actor, order.doctor.clinicId);
    return order;
  }
}

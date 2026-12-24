import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdjustStockDto,
  CreateStockItemDto,
  StockQueryDto,
  UpdateStockItemDto,
} from './dto/stock.dto';

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(user: AuthUser, q: StockQueryDto) {
    const actor = await this.actors.resolve(user);
    const clinicId = this.clinicFilter(actor, q.clinicId);

    const base: Prisma.StockItemWhereInput = {
      clinicId,
      category: q.category,
      ...(q.search
        ? { name: { contains: q.search, mode: 'insensitive' } }
        : {}),
    };

    // "quantity < minimumQuantity" compares two columns, which Prisma's
    // filter API cannot express, so low-stock items are filtered here.
    if (q.lowStock) {
      const all = await this.prisma.stockItem.findMany({
        where: base,
        orderBy: { name: 'asc' },
      });
      const low = all.filter((i) => i.quantity < i.minimumQuantity);
      const start = (q.page - 1) * q.limit;
      return paged(low.slice(start, start + q.limit), low.length, q);
    }

    const [data, total] = await Promise.all([
      this.prisma.stockItem.findMany({
        where: base,
        orderBy: { name: 'asc' },
        ...pageArgs(q),
      }),
      this.prisma.stockItem.count({ where: base }),
    ]);
    return paged(data, total, q);
  }

  async create(user: AuthUser, dto: CreateStockItemDto) {
    const actor = await this.actors.resolve(user);
    const clinicId = this.requireClinic(actor, dto.clinicId);

    const item = await this.prisma.stockItem.create({
      data: {
        clinicId,
        name: dto.name,
        category: dto.category,
        quantity: dto.quantity ?? 0,
        minimumQuantity: dto.minimumQuantity,
        unit: dto.unit,
      },
    });
    await this.audit.log({
      userId: user.userId,
      action: 'CREATE',
      entity: 'StockItem',
      entityId: item.id,
      newValue: item,
    });
    return item;
  }

  async update(user: AuthUser, id: number, dto: UpdateStockItemDto) {
    const actor = await this.actors.resolve(user);
    const before = await this.loadForActor(actor, id);
    const item = await this.prisma.stockItem.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      userId: user.userId,
      action: 'UPDATE',
      entity: 'StockItem',
      entityId: id,
      oldValue: before,
      newValue: item,
    });
    await this.alertIfLow(before.quantity, item);
    return item;
  }

  async remove(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const before = await this.loadForActor(actor, id);
    await this.prisma.stockItem.delete({ where: { id } });
    await this.audit.log({
      userId: user.userId,
      action: 'DELETE',
      entity: 'StockItem',
      entityId: id,
      oldValue: before,
    });
    return { message: 'Stock item deleted.' };
  }

  /** Manual stock movement (consumption or correction). */
  async adjust(user: AuthUser, id: number, dto: AdjustStockDto) {
    if (dto.delta === 0) throw new BadRequestException('delta must not be 0.');
    const actor = await this.actors.resolve(user);
    const before = await this.loadForActor(actor, id);

    // Conditional update: never lets the quantity go below zero, even
    // when two adjustments happen at the same time.
    const result = await this.prisma.stockItem.updateMany({
      where: { id, quantity: { gte: dto.delta < 0 ? -dto.delta : 0 } },
      data: { quantity: { increment: dto.delta } },
    });
    if (result.count === 0) {
      throw new ConflictException('Not enough stock for this operation.');
    }
    const item = await this.prisma.stockItem.findUniqueOrThrow({
      where: { id },
    });

    await this.audit.log({
      userId: user.userId,
      action: 'UPDATE',
      entity: 'StockItem',
      entityId: id,
      oldValue: { quantity: before.quantity },
      newValue: { quantity: item.quantity, reason: dto.reason },
    });
    await this.alertIfLow(before.quantity, item);
    return item;
  }

  /**
   * Notifies the clinic's doctors the moment an item DROPS below its
   * minimum (not on every later change while it stays low).
   */
  async alertIfLow(
    quantityBefore: number,
    item: {
      name: string;
      clinicId: number;
      quantity: number;
      minimumQuantity: number;
      unit: string;
    },
  ) {
    const wasOk = quantityBefore >= item.minimumQuantity;
    const isLow = item.quantity < item.minimumQuantity;
    if (!(wasOk && isLow)) return;

    const doctors = await this.prisma.doctor.findMany({
      where: { clinicId: item.clinicId, active: true },
      select: { userId: true },
    });
    await this.notifications.notifyMany(
      doctors.map((d) => d.userId),
      'STOCK_ALERT',
      {
        ro: `Stoc scăzut: ${item.name} (${item.quantity} ${item.unit}, minim ${item.minimumQuantity}).`,
        en: `Low stock: ${item.name} (${item.quantity} ${item.unit}, minimum ${item.minimumQuantity}).`,
      },
      'BOTH',
    );
  }

  // ---------------------------------------------------------------- helpers

  /** Doctors are locked to their clinic; admins may pick one or see all. */
  private clinicFilter(actor: Actor, requested?: number) {
    if (actor.role === 'ADMIN') return requested;
    return actor.clinicId;
  }

  private requireClinic(actor: Actor, requested?: number): number {
    if (actor.role === 'ADMIN') {
      if (!requested) throw new BadRequestException('clinicId is required.');
      return requested;
    }
    return actor.clinicId!;
  }

  async loadForActor(actor: Actor, id: number) {
    const item = await this.prisma.stockItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Stock item not found.');
    this.actors.assertClinicAccess(actor, item.clinicId);
    return item;
  }
}

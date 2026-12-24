import { ForbiddenException, Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional } from 'class-validator';
import { Prisma } from '../../generated/prisma/client';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { utcToLocal } from '../common/time.util';
import { PrismaService } from '../prisma/prisma.service';

export class ReportQueryDto {
  /** Start of the period (YYYY-MM-DD or ISO). Default: 30 days ago. */
  @IsOptional() @IsISO8601() from?: string;
  /** End of the period, inclusive. Default: now. */
  @IsOptional() @IsISO8601() to?: string;
  /** Admins may restrict to one clinic; doctors are always limited to theirs. */
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
}

const D = (n: number | string | Prisma.Decimal) => new Prisma.Decimal(n);
const money = (d: Prisma.Decimal) => d.toDecimalPlaces(2).toString();

/**
 * Read-only statistics for doctors (own clinic) and admins (any clinic).
 * Aggregation is done in JavaScript on already filtered rows - simple and
 * perfectly fine for the data volume of a dental clinic.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
  ) {}

  async appointments(user: AuthUser, q: ReportQueryDto) {
    const { clinicId, from, to } = await this.scope(user, q);

    const rows = await this.prisma.appointment.findMany({
      where: {
        dateTime: { gte: from, lte: to },
        doctor: clinicId ? { clinicId } : undefined,
      },
      select: {
        dateTime: true,
        status: true,
        doctor: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    const byStatus: Record<string, number> = {};
    const byDoctor = new Map<
      number,
      { doctorId: number; name: string; count: number }
    >();
    const byDay = new Map<string, number>();
    for (const r of rows) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      const d = byDoctor.get(r.doctor.id) ?? {
        doctorId: r.doctor.id,
        name: `${r.doctor.firstName} ${r.doctor.lastName}`,
        count: 0,
      };
      d.count += 1;
      byDoctor.set(r.doctor.id, d);
      const day = utcToLocal(r.dateTime).dateStr;
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }

    const cancelled = byStatus['CANCELLED'] ?? 0;
    return {
      period: { from, to },
      total: rows.length,
      byStatus,
      cancellationRate: rows.length
        ? Math.round((cancelled / rows.length) * 1000) / 10
        : 0,
      byDoctor: [...byDoctor.values()].sort((a, b) => b.count - a.count),
      byDay: [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
    };
  }

  async financial(user: AuthUser, q: ReportQueryDto) {
    const { clinicId, from, to } = await this.scope(user, q);
    const inClinic = (id: number | undefined) => !clinicId || id === clinicId;

    // Money that came in / went out during the period.
    const payments = await this.prisma.payment.findMany({
      where: {
        date: { gte: from, lte: to },
        status: { in: ['COMPLETED', 'REFUNDED'] },
        allocations: clinicId
          ? { some: { treatment: { doctor: { clinicId } } } }
          : undefined,
      },
      include: {
        allocations: {
          include: {
            treatment: { select: { doctor: { select: { clinicId: true } } } },
          },
        },
      },
    });

    let collected = D(0);
    let refunded = D(0);
    const byMethod: Record<string, Prisma.Decimal> = {};
    const byDay = new Map<string, Prisma.Decimal>();
    for (const p of payments) {
      const part = p.allocations
        .filter((a) => inClinic(a.treatment.doctor.clinicId))
        .reduce((s, a) => s.plus(a.amount), D(0));
      if (p.status === 'REFUNDED') {
        refunded = refunded.plus(part);
        continue;
      }
      collected = collected.plus(part);
      byMethod[p.method] = (byMethod[p.method] ?? D(0)).plus(part);
      const day = utcToLocal(p.date).dateStr;
      byDay.set(day, (byDay.get(day) ?? D(0)).plus(part));
    }

    // What was billed for treatments of the period and is still unpaid.
    const treatments = await this.prisma.treatment.findMany({
      where: {
        date: { gte: from, lte: to },
        doctor: clinicId ? { clinicId } : undefined,
      },
      include: {
        items: true,
        paymentAllocations: {
          include: { payment: { select: { status: true } } },
        },
      },
    });
    let billed = D(0);
    let paidOnThose = D(0);
    for (const t of treatments) {
      billed = billed.plus(
        t.items.reduce((s, i) => s.plus(i.unitPrice.mul(i.quantity)), D(0)),
      );
      paidOnThose = paidOnThose.plus(
        t.paymentAllocations
          .filter((a) => a.payment.status === 'COMPLETED')
          .reduce((s, a) => s.plus(a.amount), D(0)),
      );
    }

    return {
      period: { from, to },
      currency: 'RON',
      collected: money(collected),
      refunded: money(refunded),
      billedForPeriodTreatments: money(billed),
      outstandingForPeriodTreatments: money(billed.minus(paidOnThose)),
      byMethod: Object.fromEntries(
        Object.entries(byMethod).map(([k, v]) => [k, money(v)]),
      ),
      byDay: [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, amount]) => ({ date, amount: money(amount) })),
    };
  }

  async treatments(user: AuthUser, q: ReportQueryDto) {
    const { clinicId, from, to } = await this.scope(user, q);

    const items = await this.prisma.treatmentItem.findMany({
      where: {
        treatment: {
          date: { gte: from, lte: to },
          doctor: clinicId ? { clinicId } : undefined,
        },
      },
      include: {
        clinicMedicalService: {
          select: { medicalService: { select: { id: true, name: true } } },
        },
      },
    });

    const byService = new Map<
      number,
      {
        serviceId: number;
        name: string;
        quantity: number;
        revenue: Prisma.Decimal;
      }
    >();
    for (const i of items) {
      const s = i.clinicMedicalService.medicalService;
      const row = byService.get(s.id) ?? {
        serviceId: s.id,
        name: s.name,
        quantity: 0,
        revenue: D(0),
      };
      row.quantity += i.quantity;
      row.revenue = row.revenue.plus(i.unitPrice.mul(i.quantity));
      byService.set(s.id, row);
    }

    const perDoctor = await this.prisma.treatment.groupBy({
      by: ['doctorId'],
      where: {
        date: { gte: from, lte: to },
        doctor: clinicId ? { clinicId } : undefined,
      },
      _count: { _all: true },
    });
    const doctors = await this.prisma.doctor.findMany({
      where: { id: { in: perDoctor.map((p) => p.doctorId) } },
      select: { id: true, firstName: true, lastName: true },
    });
    const names = new Map(
      doctors.map((d) => [d.id, `${d.firstName} ${d.lastName}`]),
    );

    return {
      period: { from, to },
      topServices: [...byService.values()]
        .sort((a, b) => b.quantity - a.quantity)
        .map((r) => ({ ...r, revenue: money(r.revenue) })),
      treatmentsPerDoctor: perDoctor
        .map((p) => ({
          doctorId: p.doctorId,
          name: names.get(p.doctorId) ?? `#${p.doctorId}`,
          count: p._count._all,
        }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async patients(user: AuthUser, q: ReportQueryDto) {
    const { clinicId, from, to } = await this.scope(user, q);

    const clinicFilter: Prisma.PatientWhereInput = clinicId
      ? {
          OR: [
            { preferredClinicId: clinicId },
            { appointments: { some: { doctor: { clinicId } } } },
          ],
        }
      : {};

    const [total, newPatients, withAppointments] = await Promise.all([
      this.prisma.patient.count({ where: clinicFilter }),
      this.prisma.patient.count({
        where: {
          AND: [clinicFilter, { user: { createdAt: { gte: from, lte: to } } }],
        },
      }),
      this.prisma.patient.count({
        where: {
          appointments: {
            some: {
              dateTime: { gte: from, lte: to },
              doctor: clinicId ? { clinicId } : undefined,
            },
          },
        },
      }),
    ]);
    return {
      period: { from, to },
      totalPatients: total,
      newPatients,
      activePatients: withAppointments,
    };
  }

  async stock(user: AuthUser, q: ReportQueryDto) {
    const { clinicId } = await this.scope(user, q);

    const items = await this.prisma.stockItem.findMany({
      where: { clinicId },
      orderBy: { name: 'asc' },
    });
    const byCategory: Record<string, number> = {};
    for (const i of items)
      byCategory[i.category] = (byCategory[i.category] ?? 0) + 1;

    const openOrders = await this.prisma.order.count({
      where: {
        status: { in: ['SENT', 'CONFIRMED'] },
        doctor: clinicId ? { clinicId } : undefined,
      },
    });
    return {
      totalItems: items.length,
      byCategory,
      lowStock: items.filter((i) => i.quantity < i.minimumQuantity),
      openOrders,
    };
  }

  /** Resolves clinic + period: doctors are locked to their own clinic. */
  private async scope(user: AuthUser, q: ReportQueryDto) {
    const actor: Actor = await this.actors.resolve(user);
    let clinicId: number | undefined;
    if (actor.role === 'ADMIN') {
      clinicId = q.clinicId;
    } else if (actor.role === 'DOCTOR') {
      clinicId = actor.clinicId;
    } else {
      throw new ForbiddenException();
    }

    const to = q.to
      ? new Date(q.to.length <= 10 ? `${q.to}T23:59:59.999Z` : q.to)
      : new Date();
    const from = q.from
      ? new Date(q.from)
      : new Date(to.getTime() - 30 * 24 * 3600 * 1000);
    return { clinicId, from, to };
  }
}

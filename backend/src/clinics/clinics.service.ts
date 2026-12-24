import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { formatTime, parseTime, timeToMinutes } from '../common/time.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateClinicDto,
  SchedulePeriodDto,
  UpdateClinicDto,
} from './dto/clinic.dto';

const clinicInclude = {
  city: {
    select: {
      id: true,
      name: true,
      county: { select: { id: true, name: true, code: true } },
    },
  },
} as const;

@Injectable()
export class ClinicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.prisma.clinic.findMany({
      include: clinicInclude,
      orderBy: { name: 'asc' },
    });
  }

  async get(id: number) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id },
      include: {
        ...clinicInclude,
        clinicSchedules: true,
      },
    });
    if (!clinic) throw new NotFoundException('Clinic not found.');

    const { clinicSchedules, ...rest } = clinic;
    return { ...rest, schedule: this.mapSchedule(clinicSchedules) };
  }

  async create(userId: number, dto: CreateClinicDto) {
    await this.assertCity(dto.cityId);
    const clinic = await this.prisma.clinic.create({ data: dto });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Clinic',
      entityId: clinic.id,
      newValue: clinic,
    });
    return clinic;
  }

  async update(userId: number, id: number, dto: UpdateClinicDto) {
    const before = await this.prisma.clinic.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Clinic not found.');
    if (dto.cityId) await this.assertCity(dto.cityId);

    const clinic = await this.prisma.clinic.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Clinic',
      entityId: id,
      oldValue: before,
      newValue: clinic,
    });
    return clinic;
  }

  /** Fails with 409 (via the Prisma filter) while doctors/stock still use it. */
  async remove(userId: number, id: number) {
    const before = await this.prisma.clinic.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Clinic not found.');
    await this.prisma.clinic.delete({ where: { id } });
    await this.audit.log({
      userId,
      action: 'DELETE',
      entity: 'Clinic',
      entityId: id,
      oldValue: before,
    });
    return { message: 'Clinic deleted.' };
  }

  async getSchedule(clinicId: number) {
    await this.assertClinic(clinicId);
    const rows = await this.prisma.clinicSchedule.findMany({
      where: { clinicId },
    });
    return this.mapSchedule(rows);
  }

  /** Replaces the weekly opening hours of a clinic. */
  async setSchedule(
    userId: number,
    clinicId: number,
    days: SchedulePeriodDto[],
  ) {
    await this.assertClinic(clinicId);

    const byDay = new Map<string, { s: number; e: number }[]>();
    for (const d of days) {
      const s = timeToMinutes(parseTime(d.openTime));
      const e = timeToMinutes(parseTime(d.closeTime));
      if (s >= e) {
        throw new BadRequestException(
          `${d.weekday}: openTime must be before closeTime.`,
        );
      }
      const list = byDay.get(d.weekday) ?? [];
      if (list.some((p) => s < p.e && e > p.s)) {
        throw new BadRequestException(`${d.weekday}: periods overlap.`);
      }
      list.push({ s, e });
      byDay.set(d.weekday, list);
    }

    await this.prisma.$transaction([
      this.prisma.clinicSchedule.deleteMany({ where: { clinicId } }),
      this.prisma.clinicSchedule.createMany({
        data: days.map((d) => ({
          clinicId,
          weekday: d.weekday,
          openTime: parseTime(d.openTime),
          closeTime: parseTime(d.closeTime),
        })),
      }),
    ]);

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'ClinicSchedule',
      entityId: clinicId,
      newValue: days,
    });
    return this.getSchedule(clinicId);
  }

  private mapSchedule(
    rows: { id: number; weekday: string; openTime: Date; closeTime: Date }[],
  ) {
    const order = [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ];
    return rows
      .map((r) => ({
        id: r.id,
        weekday: r.weekday,
        openTime: formatTime(r.openTime),
        closeTime: formatTime(r.closeTime),
      }))
      .sort(
        (a, b) =>
          order.indexOf(a.weekday) - order.indexOf(b.weekday) ||
          a.openTime.localeCompare(b.openTime),
      );
  }

  private async assertCity(cityId: number) {
    const city = await this.prisma.city.findUnique({ where: { id: cityId } });
    if (!city) throw new NotFoundException('City not found.');
  }

  private async assertClinic(id: number) {
    const clinic = await this.prisma.clinic.findUnique({ where: { id } });
    if (!clinic) throw new NotFoundException('Clinic not found.');
  }
}

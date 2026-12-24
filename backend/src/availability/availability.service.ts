import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import {
  dateOnly,
  formatTime,
  minutesToHHmm,
  parseTime,
  timeToMinutes,
  utcToLocal,
} from '../common/time.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  AvailabilityPeriodDto,
  CreateTimeOffDto,
} from './dto/availability.dto';
import { SlotsService } from './slots.service';

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
    private readonly slots: SlotsService,
  ) {}

  async getAvailability(doctorId: number) {
    await this.assertDoctor(doctorId);
    const rows = await this.prisma.doctorAvailability.findMany({
      where: { doctorId },
    });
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
        startTime: formatTime(r.startTime),
        endTime: formatTime(r.endTime),
      }))
      .sort(
        (a, b) =>
          order.indexOf(a.weekday) - order.indexOf(b.weekday) ||
          a.startTime.localeCompare(b.startTime),
      );
  }

  /** Replaces the doctor's weekly working hours. */
  async setAvailability(
    user: AuthUser,
    doctorId: number,
    days: AvailabilityPeriodDto[],
  ) {
    const actor = await this.actors.resolve(user);
    this.actors.assertDoctorAccess(actor, doctorId);
    const doctor = await this.assertDoctor(doctorId);

    const clinicRows = await this.prisma.clinicSchedule.findMany({
      where: { clinicId: doctor.clinicId },
    });

    const byDay = new Map<string, { s: number; e: number }[]>();
    for (const d of days) {
      const s = timeToMinutes(parseTime(d.startTime));
      const e = timeToMinutes(parseTime(d.endTime));
      if (s >= e) {
        throw new BadRequestException(
          `${d.weekday}: startTime must be before endTime.`,
        );
      }
      const list = byDay.get(d.weekday) ?? [];
      if (list.some((p) => s < p.e && e > p.s)) {
        throw new BadRequestException(`${d.weekday}: periods overlap.`);
      }
      list.push({ s, e });
      byDay.set(d.weekday, list);

      // Must fit inside the clinic opening hours (if the clinic defined them).
      if (clinicRows.length > 0) {
        const fits = clinicRows.some(
          (c) =>
            c.weekday === d.weekday &&
            timeToMinutes(c.openTime) <= s &&
            timeToMinutes(c.closeTime) >= e,
        );
        if (!fits) {
          throw new BadRequestException(
            `${d.weekday} ${d.startTime}-${d.endTime} is outside the clinic opening hours.`,
          );
        }
      }
    }

    await this.prisma.$transaction([
      this.prisma.doctorAvailability.deleteMany({ where: { doctorId } }),
      this.prisma.doctorAvailability.createMany({
        data: days.map((d) => ({
          doctorId,
          weekday: d.weekday,
          startTime: parseTime(d.startTime),
          endTime: parseTime(d.endTime),
        })),
      }),
    ]);

    await this.audit.log({
      userId: user.userId,
      action: 'UPDATE',
      entity: 'DoctorAvailability',
      entityId: doctorId,
      newValue: days,
    });
    return this.getAvailability(doctorId);
  }

  async listTimeOff(doctorId: number) {
    await this.assertDoctor(doctorId);
    return this.prisma.doctorTimeOff.findMany({
      where: { doctorId },
      orderBy: { startDate: 'desc' },
    });
  }

  /**
   * Adds a vacation / absence. Existing bookings inside the interval are
   * NOT cancelled automatically; they are returned so the doctor knows
   * which appointments have to be moved.
   */
  async addTimeOff(user: AuthUser, doctorId: number, dto: CreateTimeOffDto) {
    const actor = await this.actors.resolve(user);
    this.actors.assertDoctorAccess(actor, doctorId);
    await this.assertDoctor(doctorId);

    if (dto.endDate < dto.startDate) {
      throw new BadRequestException('endDate must not be before startDate.');
    }

    const timeOff = await this.prisma.doctorTimeOff.create({
      data: {
        doctorId,
        startDate: dateOnly(dto.startDate),
        endDate: dateOnly(dto.endDate),
        reason: dto.reason,
      },
    });

    const candidates = await this.prisma.appointment.findMany({
      where: {
        doctorId,
        status: { in: ['REQUESTED', 'CONFIRMED'] },
        dateTime: {
          gte: new Date(dateOnly(dto.startDate).getTime() - 24 * 3600 * 1000),
          lt: new Date(dateOnly(dto.endDate).getTime() + 48 * 3600 * 1000),
        },
      },
      select: { id: true, dateTime: true },
    });
    const conflicting = candidates.filter((a) => {
      const d = utcToLocal(a.dateTime).dateStr;
      return d >= dto.startDate && d <= dto.endDate;
    });

    await this.audit.log({
      userId: user.userId,
      action: 'CREATE',
      entity: 'DoctorTimeOff',
      entityId: timeOff.id,
      newValue: timeOff,
    });
    return { timeOff, conflictingAppointments: conflicting };
  }

  async removeTimeOff(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const timeOff = await this.prisma.doctorTimeOff.findUnique({
      where: { id },
    });
    if (!timeOff) throw new NotFoundException('Time off entry not found.');
    this.actors.assertDoctorAccess(actor, timeOff.doctorId);

    await this.prisma.doctorTimeOff.delete({ where: { id } });
    await this.audit.log({
      userId: user.userId,
      action: 'DELETE',
      entity: 'DoctorTimeOff',
      entityId: id,
      oldValue: timeOff,
    });
    return { message: 'Time off entry removed.' };
  }

  /** Free slots of a doctor for one date and one service. */
  async getSlots(
    doctorId: number,
    date: string,
    clinicMedicalServiceId: number,
  ) {
    const doctor = await this.assertDoctor(doctorId);
    const cms = await this.prisma.clinicMedicalService.findUnique({
      where: { id: clinicMedicalServiceId },
      include: { medicalService: true },
    });
    if (!cms || cms.clinicId !== doctor.clinicId) {
      throw new BadRequestException(
        'The service is not offered in the clinic of this doctor.',
      );
    }
    const durationMin = cms.medicalService.estimatedDurationMin;
    const slots = await this.slots.computeSlots(doctorId, date, durationMin);

    return {
      doctorId,
      date,
      durationMin,
      slots: slots.map((s) => {
        const minutes = utcToLocal(s).minutes;
        return {
          start: s.toISOString(),
          time: minutesToHHmm(minutes),
        };
      }),
    };
  }

  private async assertDoctor(doctorId: number) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      select: { id: true, clinicId: true, active: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    return doctor;
  }
}

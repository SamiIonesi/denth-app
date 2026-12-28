import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  addDays,
  CLINIC_TZ,
  dateOnly,
  localToUtc,
  timeToMinutes,
  utcToLocal,
  weekdayOfDate,
} from '../common/time.util';
import { PrismaService } from '../prisma/prisma.service';

/** Distance between two consecutive bookable start times. */
const SLOT_STEP_MIN = Number(process.env.SLOT_STEP_MIN ?? 30);
const MIN = 60_000;

type Db = Prisma.TransactionClient;

/**
 * Calculates free appointment slots LIVE from the doctor's weekly
 * schedule, the clinic opening hours, time off and existing bookings.
 * Nothing is stored: a slot is "free" when none of those block it.
 */
@Injectable()
export class SlotsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Start times (UTC instants) at which an appointment of `durationMin`
   * minutes can begin for this doctor on the given local date.
   * `excludeAppointmentId` ignores one booking (used when rescheduling).
   */
  async computeSlots(
    doctorId: number,
    dateStr: string,
    durationMin: number,
    db: Db = this.prisma,
    excludeAppointmentId?: number,
  ): Promise<Date[]> {
    const doctor = await db.doctor.findUnique({
      where: { id: doctorId },
      select: { active: true, clinicId: true },
    });
    if (!doctor || !doctor.active) return [];

    const weekday = weekdayOfDate(dateStr);
    const dayStart = localToUtc(dateStr, 0, CLINIC_TZ);
    const dayEnd = localToUtc(addDays(dateStr, 1), 0, CLINIC_TZ);

    const [availability, timeOffCount, clinicRows, busy] = await Promise.all([
      db.doctorAvailability.findMany({ where: { doctorId, weekday } }),
      db.doctorTimeOff.count({
        where: {
          doctorId,
          startDate: { lte: dateOnly(dateStr) },
          endDate: { gte: dateOnly(dateStr) },
        },
      }),
      db.clinicSchedule.findMany({ where: { clinicId: doctor.clinicId } }),
      db.appointment.findMany({
        where: {
          doctorId,
          status: { not: 'CANCELLED' },
          id: excludeAppointmentId ? { not: excludeAppointmentId } : undefined,
          dateTime: {
            gte: new Date(dayStart.getTime() - 24 * 60 * MIN),
            lt: dayEnd,
          },
        },
        select: {
          dateTime: true,
          clinicMedicalService: {
            select: {
              medicalService: { select: { estimatedDurationMin: true } },
            },
          },
        },
      }),
    ]);

    if (timeOffCount > 0 || availability.length === 0) return [];

    // Working windows of the doctor, limited to clinic opening hours
    // (when the clinic has a schedule defined at all).
    let windows = availability.map((a) => ({
      start: timeToMinutes(a.startTime),
      end: timeToMinutes(a.endTime),
    }));
    if (clinicRows.length > 0) {
      const open = clinicRows
        .filter((c) => c.weekday === weekday)
        .map((c) => ({
          start: timeToMinutes(c.openTime),
          end: timeToMinutes(c.closeTime),
        }));
      windows = windows.flatMap((w) =>
        open
          .map((o) => ({
            start: Math.max(w.start, o.start),
            end: Math.min(w.end, o.end),
          }))
          .filter((x) => x.start < x.end),
      );
    }

    const busyIntervals = busy.map((b) => ({
      start: b.dateTime.getTime(),
      end:
        b.dateTime.getTime() +
        b.clinicMedicalService.medicalService.estimatedDurationMin * MIN,
    }));

    const nowMs = Date.now();
    const slots = new Map<number, Date>();

    for (const w of windows) {
      const wEnd = localToUtc(dateStr, w.end, CLINIC_TZ).getTime();
      for (
        let t = localToUtc(dateStr, w.start, CLINIC_TZ).getTime();
        t + durationMin * MIN <= wEnd;
        t += SLOT_STEP_MIN * MIN
      ) {
        if (t <= nowMs) continue;
        const end = t + durationMin * MIN;
        const clash = busyIntervals.some((b) => t < b.end && end > b.start);
        if (!clash) slots.set(t, new Date(t));
      }
    }

    return [...slots.values()].sort((a, b) => a.getTime() - b.getTime());
  }

  /** True when `start` is one of the currently free slots. */
  /**
   * The doctor and the service a booking (or a waiting-list entry) refers to, checked together:
   * the doctor must be active, the service offered in his clinic and within his specialization.
   */
  async resolveTarget(doctorId: number, clinicMedicalServiceId: number) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
    });
    if (!doctor || !doctor.active)
      throw new NotFoundException('Doctor not found.');

    const cms = await this.prisma.clinicMedicalService.findUnique({
      where: { id: clinicMedicalServiceId },
      include: { medicalService: true },
    });
    if (!cms || cms.clinicId !== doctor.clinicId) {
      throw new BadRequestException(
        'The service is not offered in the clinic of this doctor.',
      );
    }
    const serviceSpec = cms.medicalService.specializationId;
    if (serviceSpec && serviceSpec !== doctor.specializationId) {
      throw new BadRequestException(
        'This doctor does not perform the selected service.',
      );
    }
    return {
      doctor,
      cms,
      durationMin: cms.medicalService.estimatedDurationMin,
    };
  }

  async isSlotFree(
    doctorId: number,
    start: Date,
    durationMin: number,
    db: Db = this.prisma,
    excludeAppointmentId?: number,
  ): Promise<boolean> {
    const { dateStr } = utcToLocal(start);
    const slots = await this.computeSlots(
      doctorId,
      dateStr,
      durationMin,
      db,
      excludeAppointmentId,
    );
    return slots.some((s) => s.getTime() === start.getTime());
  }
}

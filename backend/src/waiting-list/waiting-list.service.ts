import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SlotsService } from '../availability/slots.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { ActorService } from '../common/actor.service';
import { dateOnly, utcToLocal } from '../common/time.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { JoinWaitingListDto } from './dto/waiting-list.dto';

const entryInclude = {
  doctor: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      clinic: { select: { id: true, name: true, shortName: true } },
    },
  },
  clinicMedicalService: {
    select: { id: true, medicalService: { select: { name: true } } },
  },
} as const;

/**
 * Patients wait for a free slot of one doctor on one day. When a booking of that doctor on that day
 * is cancelled or moved, the waiting patients for whom a slot is really free again are notified.
 */
@Injectable()
export class WaitingListService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly slots: SlotsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async join(user: AuthUser, dto: JoinWaitingListDto) {
    const actor = await this.actors.resolve(user);
    const { durationMin } = await this.slots.resolveTarget(
      dto.doctorId,
      dto.clinicMedicalServiceId,
    );

    if (dto.date < utcToLocal(new Date()).dateStr) {
      throw new ConflictException('The date is in the past.');
    }
    const free = await this.slots.computeSlots(
      dto.doctorId,
      dto.date,
      durationMin,
    );
    if (free.length > 0) {
      throw new ConflictException(
        'There are free slots on this day; book one instead.',
      );
    }

    const where = {
      patientId: actor.patientId!,
      doctorId: dto.doctorId,
      date: dateOnly(dto.date),
    };
    if (
      await this.prisma.waitingListEntry.findUnique({
        where: { patientId_doctorId_date: where },
      })
    ) {
      throw new ConflictException(
        'You are already on the waiting list for this day.',
      );
    }
    const entry = await this.prisma.waitingListEntry.create({
      data: { ...where, clinicMedicalServiceId: dto.clinicMedicalServiceId },
      include: entryInclude,
    });
    await this.audit.log({
      userId: user.userId,
      action: 'CREATE',
      entity: 'WaitingListEntry',
      entityId: entry.id,
      newValue: {
        ...where,
        clinicMedicalServiceId: dto.clinicMedicalServiceId,
      },
    });
    return entry;
  }

  /** The patient's own entries for today and later. */
  async list(user: AuthUser) {
    const actor = await this.actors.resolve(user);
    return this.prisma.waitingListEntry.findMany({
      where: {
        patientId: actor.patientId!,
        date: { gte: dateOnly(utcToLocal(new Date()).dateStr) },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      include: entryInclude,
    });
  }

  async remove(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const entry = await this.prisma.waitingListEntry.findFirst({
      where: { id, patientId: actor.patientId! },
    });
    if (!entry) throw new NotFoundException('Waiting list entry not found.');
    await this.prisma.waitingListEntry.delete({ where: { id } });
    await this.audit.log({
      userId: user.userId,
      action: 'DELETE',
      entity: 'WaitingListEntry',
      entityId: id,
      oldValue: entry,
    });
    return { message: 'Removed from the waiting list.' };
  }

  /** A patient who booked that doctor on that day no longer needs to wait. */
  async clearFor(patientId: number, doctorId: number, dateStr: string) {
    await this.prisma.waitingListEntry.deleteMany({
      where: { patientId, doctorId, date: dateOnly(dateStr) },
    });
  }

  /**
   * Called after a booking of `doctorId` on `dateStr` was cancelled or moved away. Notifies, once,
   * every waiting patient for whom a slot of the wanted service is free now. Never throws.
   */
  async slotFreed(doctorId: number, dateStr: string) {
    try {
      const entries = await this.prisma.waitingListEntry.findMany({
        where: { doctorId, date: dateOnly(dateStr), notifiedAt: null },
        orderBy: { id: 'asc' },
        include: {
          patient: { select: { userId: true } },
          doctor: { select: { lastName: true } },
          clinicMedicalService: {
            select: {
              medicalService: { select: { estimatedDurationMin: true } },
            },
          },
        },
      });
      for (const entry of entries) {
        const free = await this.slots.computeSlots(
          doctorId,
          dateStr,
          entry.clinicMedicalService.medicalService.estimatedDurationMin,
        );
        if (free.length === 0) continue;
        await this.notifications.notify(
          entry.patient.userId,
          'GENERAL',
          {
            ro: `S-a eliberat un loc la dr. ${entry.doctor.lastName} pe ${dateStr}. Programează-te cât mai repede.`,
            en: `A slot opened with Dr. ${entry.doctor.lastName} on ${dateStr}. Book it as soon as you can.`,
          },
          'BOTH',
        );
        await this.prisma.waitingListEntry.update({
          where: { id: entry.id },
          data: { notifiedAt: new Date() },
        });
      }
    } catch {
      // A failed waiting-list notice must never break the cancellation that triggered it.
    }
  }
}

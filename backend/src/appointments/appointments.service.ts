import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { SlotsService } from '../availability/slots.service';
import { AuditService } from '../audit/audit.service';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { formatLocalBoth, utcToLocal } from '../common/time.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  AppointmentsQueryDto,
  CreateAppointmentDto,
  RescheduleAppointmentDto,
} from './dto/appointments.dto';

/** Patients may cancel / reschedule only this many hours in advance. */
const CANCELLATION_MIN_HOURS = Number(process.env.CANCELLATION_MIN_HOURS ?? 24);

export const appointmentInclude = {
  patient: {
    select: {
      id: true,
      userId: true,
      firstName: true,
      lastName: true,
      phoneNo: true,
    },
  },
  doctor: {
    select: {
      id: true,
      userId: true,
      firstName: true,
      lastName: true,
      clinicId: true,
      clinic: { select: { id: true, name: true, shortName: true } },
      specialization: { select: { id: true, name: true } },
    },
  },
  clinicMedicalService: {
    select: {
      id: true,
      price: true,
      medicalService: {
        select: { id: true, name: true, estimatedDurationMin: true },
      },
    },
  },
} satisfies Prisma.AppointmentInclude;

type AppointmentFull = Prisma.AppointmentGetPayload<{
  include: typeof appointmentInclude;
}>;

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly slots: SlotsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /**
   * Books an appointment. A patient books for himself (status REQUESTED,
   * waits for confirmation); staff books for a patient (status CONFIRMED).
   * The doctor row is locked during the check so two people cannot take
   * the same slot at the same moment.
   */
  async create(user: AuthUser, dto: CreateAppointmentDto) {
    const actor = await this.actors.resolve(user);
    const isPatient = actor.role === 'PATIENT';

    let patientId: number;
    if (isPatient) {
      patientId = actor.patientId!;
    } else {
      if (!dto.patientId) {
        throw new BadRequestException('patientId is required for staff.');
      }
      const patient = await this.prisma.patient.findUnique({
        where: { id: dto.patientId },
      });
      if (!patient) throw new NotFoundException('Patient not found.');
      patientId = patient.id;
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { id: dto.doctorId },
    });
    if (!doctor || !doctor.active) {
      throw new NotFoundException('Doctor not found.');
    }
    if (!isPatient) this.actors.assertClinicAccess(actor, doctor.clinicId);

    const cms = await this.prisma.clinicMedicalService.findUnique({
      where: { id: dto.clinicMedicalServiceId },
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

    const start = new Date(dto.dateTime);
    if (start.getTime() <= Date.now()) {
      throw new BadRequestException('The appointment must be in the future.');
    }
    const durationMin = cms.medicalService.estimatedDurationMin;

    const appointment = await this.prisma.$transaction(async (tx) => {
      // Serialises concurrent bookings for the same doctor.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${doctor.id})`;

      const free = await this.slots.isSlotFree(
        doctor.id,
        start,
        durationMin,
        tx,
      );
      if (!free) {
        throw new ConflictException('The selected time slot is not available.');
      }
      await this.assertPatientFree(tx, patientId, start);

      const created = await tx.appointment.create({
        data: {
          patientId,
          doctorId: doctor.id,
          clinicMedicalServiceId: cms.id,
          dateTime: start,
          status: isPatient ? 'REQUESTED' : 'CONFIRMED',
        },
        include: appointmentInclude,
      });
      await this.audit.log(
        {
          userId: user.userId,
          action: 'CREATE',
          entity: 'Appointment',
          entityId: created.id,
          newValue: this.snapshot(created),
        },
        tx,
      );
      return created;
    });

    this.realtime.emitSlotsChanged(doctor.id, utcToLocal(start).dateStr);

    const when = formatLocalBoth(start);
    if (isPatient) {
      await this.notifications.notify(
        appointment.doctor.userId,
        'GENERAL',
        {
          ro: `Cerere nouă de programare: ${appointment.patient.firstName} ${appointment.patient.lastName}, ${when.ro}.`,
          en: `New appointment request: ${appointment.patient.firstName} ${appointment.patient.lastName}, ${when.en}.`,
        },
        'IN_APP',
      );
    } else {
      await this.notifications.notify(
        appointment.patient.userId,
        'GENERAL',
        {
          ro: `Programarea ta la dr. ${appointment.doctor.lastName} a fost confirmată: ${when.ro}.`,
          en: `Your appointment with Dr. ${appointment.doctor.lastName} is confirmed: ${when.en}.`,
        },
        'BOTH',
      );
    }
    return appointment;
  }

  /** Appointments visible to the current user, with filters. */
  async list(user: AuthUser, q: AppointmentsQueryDto) {
    const actor = await this.actors.resolve(user);

    const scope = this.scopeFor(actor, 'view');
    const where: Prisma.AppointmentWhereInput = {
      AND: [
        scope,
        {
          status: q.status,
          doctorId: q.doctorId,
          patientId: q.patientId,
          doctor: q.clinicId ? { clinicId: q.clinicId } : undefined,
          dateTime: {
            gte: q.from ? new Date(q.from) : undefined,
            lte: q.to ? new Date(q.to) : undefined,
          },
        },
      ],
    };

    const [data, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: { dateTime: 'asc' },
        ...pageArgs(q),
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return paged(
      data.map((a) => this.withEditable(actor, a)),
      total,
      q,
    );
  }

  async get(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const appt = await this.loadForActor(actor, id, 'view');
    return this.withEditable(actor, appt);
  }

  /** REQUESTED -> CONFIRMED (doctor, assistant of the clinic, admin). */
  async confirm(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    if (actor.role === 'PATIENT') throw new ForbiddenException();
    const appt = await this.loadForActor(actor, id);

    if (appt.status !== 'REQUESTED') {
      throw new ConflictException(
        'Only requested appointments can be confirmed.',
      );
    }
    const updated = await this.setStatus(user.userId, appt, 'CONFIRMED');

    const when = formatLocalBoth(appt.dateTime);
    await this.notifications.notify(
      appt.patient.userId,
      'GENERAL',
      {
        ro: `Programarea ta la dr. ${appt.doctor.lastName} a fost confirmată: ${when.ro}.`,
        en: `Your appointment with Dr. ${appt.doctor.lastName} is confirmed: ${when.en}.`,
      },
      'BOTH',
    );
    return updated;
  }

  /** Cancels an appointment. Patients are bound by the notice policy. */
  async cancel(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const appt = await this.loadForActor(actor, id);

    if (appt.status !== 'REQUESTED' && appt.status !== 'CONFIRMED') {
      throw new ConflictException(
        'This appointment can no longer be cancelled.',
      );
    }
    if (actor.role === 'PATIENT') this.assertNotice(appt.dateTime);

    const updated = await this.setStatus(user.userId, appt, 'CANCELLED');
    this.realtime.emitSlotsChanged(
      appt.doctorId,
      utcToLocal(appt.dateTime).dateStr,
    );

    const when = formatLocalBoth(appt.dateTime);
    if (actor.role === 'PATIENT') {
      await this.notifications.notify(
        appt.doctor.userId,
        'GENERAL',
        {
          ro: `${appt.patient.firstName} ${appt.patient.lastName} a anulat programarea din ${when.ro}.`,
          en: `${appt.patient.firstName} ${appt.patient.lastName} cancelled the appointment on ${when.en}.`,
        },
        'IN_APP',
      );
    } else {
      await this.notifications.notify(
        appt.patient.userId,
        'GENERAL',
        {
          ro: `Programarea ta din ${when.ro} a fost anulată de clinică.`,
          en: `Your appointment on ${when.en} was cancelled by the clinic.`,
        },
        'BOTH',
      );
    }
    return updated;
  }

  /** Moves an appointment to another free slot of the same doctor. */
  async reschedule(user: AuthUser, id: number, dto: RescheduleAppointmentDto) {
    const actor = await this.actors.resolve(user);
    const appt = await this.loadForActor(actor, id);

    if (appt.status !== 'REQUESTED' && appt.status !== 'CONFIRMED') {
      throw new ConflictException('This appointment can no longer be moved.');
    }
    if (actor.role === 'PATIENT') this.assertNotice(appt.dateTime);

    const start = new Date(dto.dateTime);
    if (start.getTime() <= Date.now()) {
      throw new BadRequestException('The appointment must be in the future.');
    }
    const durationMin =
      appt.clinicMedicalService.medicalService.estimatedDurationMin;
    const oldDate = utcToLocal(appt.dateTime).dateStr;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${appt.doctorId})`;

      const free = await this.slots.isSlotFree(
        appt.doctorId,
        start,
        durationMin,
        tx,
        appt.id,
      );
      if (!free) {
        throw new ConflictException('The selected time slot is not available.');
      }
      await this.assertPatientFree(tx, appt.patientId, start, appt.id);

      const result = await tx.appointment.update({
        where: { id: appt.id },
        data: {
          dateTime: start,
          // A patient-initiated move has to be re-confirmed by the clinic.
          status: actor.role === 'PATIENT' ? 'REQUESTED' : appt.status,
        },
        include: appointmentInclude,
      });
      await this.audit.log(
        {
          userId: user.userId,
          action: 'UPDATE',
          entity: 'Appointment',
          entityId: appt.id,
          oldValue: this.snapshot(appt),
          newValue: this.snapshot(result),
        },
        tx,
      );
      return result;
    });

    this.realtime.emitSlotsChanged(appt.doctorId, oldDate);
    this.realtime.emitSlotsChanged(appt.doctorId, utcToLocal(start).dateStr);

    const when = formatLocalBoth(start);
    if (actor.role === 'PATIENT') {
      await this.notifications.notify(
        appt.doctor.userId,
        'GENERAL',
        {
          ro: `${appt.patient.firstName} ${appt.patient.lastName} a mutat programarea la ${when.ro}. Necesită confirmare.`,
          en: `${appt.patient.firstName} ${appt.patient.lastName} moved the appointment to ${when.en}. Needs confirmation.`,
        },
        'IN_APP',
      );
    } else {
      await this.notifications.notify(
        appt.patient.userId,
        'GENERAL',
        {
          ro: `Programarea ta a fost mutată la ${when.ro}.`,
          en: `Your appointment was moved to ${when.en}.`,
        },
        'BOTH',
      );
    }
    return updated;
  }

  /** CONFIRMED -> COMPLETED (doctor of the appointment or admin). */
  async complete(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    if (actor.role !== 'DOCTOR' && actor.role !== 'ADMIN') {
      throw new ForbiddenException();
    }
    const appt = await this.loadForActor(actor, id);
    if (appt.status !== 'CONFIRMED') {
      throw new ConflictException(
        'Only confirmed appointments can be completed.',
      );
    }
    return this.setStatus(user.userId, appt, 'COMPLETED');
  }

  // ---------------------------------------------------------------- helpers

  /**
   * Which appointments the actor may reach. Staff can VIEW appointments of
   * every clinic (the clinic is shown next to each one), but can only
   * MANAGE the ones of their own scope: a doctor his own, an assistant the
   * clinic's, an admin all.
   */
  private scopeFor(
    actor: Actor,
    mode: 'view' | 'manage' = 'manage',
  ): Prisma.AppointmentWhereInput {
    switch (actor.role) {
      case 'PATIENT':
        return { patientId: actor.patientId };
      case 'DOCTOR':
        return mode === 'view' ? {} : { doctorId: actor.doctorId };
      case 'ASSISTANT':
        return mode === 'view' ? {} : { doctor: { clinicId: actor.clinicId } };
      default:
        return {};
    }
  }

  /** Tells the UI whether the actor may change this appointment. */
  private withEditable(actor: Actor, appt: AppointmentFull) {
    const own =
      actor.role === 'ADMIN' ||
      (actor.role === 'DOCTOR' && appt.doctorId === actor.doctorId) ||
      (actor.role === 'ASSISTANT' && appt.doctor.clinicId === actor.clinicId) ||
      (actor.role === 'PATIENT' && appt.patientId === actor.patientId);
    return { ...appt, editable: own };
  }

  async loadForActor(
    actor: Actor,
    id: number,
    mode: 'view' | 'manage' = 'manage',
  ): Promise<AppointmentFull> {
    const appt = await this.prisma.appointment.findFirst({
      where: { AND: [{ id }, this.scopeFor(actor, mode)] },
      include: appointmentInclude,
    });
    if (!appt) throw new NotFoundException('Appointment not found.');
    return appt;
  }

  private async setStatus(
    userId: number,
    appt: AppointmentFull,
    status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED',
  ) {
    const updated = await this.prisma.appointment.update({
      where: { id: appt.id },
      data: { status },
      include: appointmentInclude,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: appt.id,
      oldValue: { status: appt.status },
      newValue: { status },
    });
    return updated;
  }

  private assertNotice(dateTime: Date) {
    const hours = (dateTime.getTime() - Date.now()) / 3_600_000;
    if (hours < CANCELLATION_MIN_HOURS) {
      throw new BadRequestException(
        `Appointments can only be changed at least ${CANCELLATION_MIN_HOURS} hours in advance. Please call the clinic.`,
      );
    }
  }

  /** A patient cannot have two active appointments at the same time. */
  private async assertPatientFree(
    tx: Prisma.TransactionClient,
    patientId: number,
    start: Date,
    excludeId?: number,
  ) {
    const clash = await tx.appointment.findFirst({
      where: {
        patientId,
        dateTime: start,
        status: { not: 'CANCELLED' },
        id: excludeId ? { not: excludeId } : undefined,
      },
    });
    if (clash) {
      throw new ConflictException(
        'The patient already has an appointment at this time.',
      );
    }
  }

  private snapshot(a: AppointmentFull) {
    return {
      id: a.id,
      patientId: a.patientId,
      doctorId: a.doctorId,
      clinicMedicalServiceId: a.clinicMedicalServiceId,
      dateTime: a.dateTime,
      status: a.status,
    };
  }
}

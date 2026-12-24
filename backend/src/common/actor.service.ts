import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth-user';

/**
 * The logged-in user together with the profile ids that matter for
 * authorization (a doctor's clinic, a patient's id, ...).
 */
export interface Actor {
  userId: number;
  role: UserRole;
  patientId?: number;
  doctorId?: number;
  assistantId?: number;
  clinicId?: number;
}

@Injectable()
export class ActorService {
  constructor(private readonly prisma: PrismaService) {}

  /** Loads the profile ids of the user behind the JWT. */
  async resolve(user: AuthUser): Promise<Actor> {
    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        role: true,
        active: true,
        patient: { select: { id: true } },
        doctor: { select: { id: true, clinicId: true } },
        assistant: { select: { id: true, clinicId: true } },
      },
    });
    if (!row || !row.active) throw new UnauthorizedException();

    return {
      userId: user.userId,
      role: row.role,
      patientId: row.patient?.id,
      doctorId: row.doctor?.id,
      assistantId: row.assistant?.id,
      clinicId: row.doctor?.clinicId ?? row.assistant?.clinicId,
    };
  }

  /** ADMIN may access any clinic; doctors/assistants only their own. */
  assertClinicAccess(actor: Actor, clinicId: number): void {
    if (actor.role === 'ADMIN') return;
    if (
      (actor.role === 'DOCTOR' || actor.role === 'ASSISTANT') &&
      actor.clinicId === clinicId
    ) {
      return;
    }
    throw new ForbiddenException('You cannot access data of another clinic.');
  }

  /** ADMIN or the doctor himself. */
  assertDoctorAccess(actor: Actor, doctorId: number): void {
    if (actor.role === 'ADMIN') return;
    if (actor.role === 'DOCTOR' && actor.doctorId === doctorId) return;
    throw new ForbiddenException('You cannot manage another doctor.');
  }
}

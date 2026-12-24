import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { Actor } from '../common/actor.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Central rule for who may touch a patient's medical data:
 *  - the patient himself (read only),
 *  - a doctor of a clinic where the patient has (had) an appointment or
 *    which the patient chose as preferred clinic.
 * Assistants and admins have NO access to medical records.
 */
@Injectable()
export class MedicalAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** `write` = false means read access is enough. */
  async assertPatientAccess(actor: Actor, patientId: number, write = false) {
    if (actor.role === 'PATIENT') {
      if (!write && actor.patientId === patientId) return;
      throw new ForbiddenException('You cannot access this medical data.');
    }
    if (actor.role === 'DOCTOR' && actor.clinicId) {
      const link = await this.prisma.patient.findFirst({
        where: {
          id: patientId,
          OR: [
            { preferredClinicId: actor.clinicId },
            {
              appointments: { some: { doctor: { clinicId: actor.clinicId } } },
            },
          ],
        },
        select: { id: true },
      });
      if (link) return;
    }
    throw new ForbiddenException('You cannot access this medical data.');
  }

  /** Returns the medical record, creating an empty one if missing. */
  async getOrCreateRecord(
    patientId: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    return db.medicalRecord.upsert({
      where: { patientId },
      create: { patientId, medicalHistory: '', allergies: '' },
      update: {},
    });
  }
}

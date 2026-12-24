import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMedicalRecordDto } from './dto/medical.dto';
import { MedicalAccessService } from './medical-access.service';

@Injectable()
export class MedicalRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly access: MedicalAccessService,
    private readonly audit: AuditService,
  ) {}

  /** The patient reads his own record. */
  async getMine(user: AuthUser) {
    const actor = await this.actors.resolve(user);
    return this.read(actor.patientId!);
  }

  async getForPatient(user: AuthUser, patientId: number) {
    const actor = await this.actors.resolve(user);
    await this.access.assertPatientAccess(actor, patientId);
    return this.read(patientId);
  }

  async update(user: AuthUser, patientId: number, dto: UpdateMedicalRecordDto) {
    const actor = await this.actors.resolve(user);
    await this.access.assertPatientAccess(actor, patientId, true);

    const before = await this.access.getOrCreateRecord(patientId);
    const after = await this.prisma.medicalRecord.update({
      where: { id: before.id },
      data: dto,
    });
    await this.audit.log({
      userId: user.userId,
      action: 'UPDATE',
      entity: 'MedicalRecord',
      entityId: after.id,
      oldValue: before,
      newValue: after,
    });
    return after;
  }

  private async read(patientId: number) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, firstName: true, lastName: true, birthDate: true },
    });
    if (!patient) throw new NotFoundException('Patient not found.');
    const record = await this.access.getOrCreateRecord(patientId);
    return { patient, record };
  }
}

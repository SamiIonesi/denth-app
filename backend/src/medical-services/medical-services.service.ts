import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateMedicalServiceDto,
  UpdateMedicalServiceDto,
} from './dto/medical-service.dto';

@Injectable()
export class MedicalServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Global catalog of services (no prices - prices are per clinic). */
  list(specializationId?: number) {
    return this.prisma.medicalService.findMany({
      where: { specializationId },
      include: { specialization: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async create(userId: number, dto: CreateMedicalServiceDto) {
    const service = await this.prisma.medicalService.create({ data: dto });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'MedicalService',
      entityId: service.id,
      newValue: service,
    });
    return service;
  }

  async update(userId: number, id: number, dto: UpdateMedicalServiceDto) {
    const before = await this.prisma.medicalService.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Service not found.');
    const service = await this.prisma.medicalService.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'MedicalService',
      entityId: id,
      oldValue: before,
      newValue: service,
    });
    return service;
  }

  async remove(userId: number, id: number) {
    const before = await this.prisma.medicalService.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Service not found.');
    await this.prisma.medicalService.delete({ where: { id } });
    await this.audit.log({
      userId,
      action: 'DELETE',
      entity: 'MedicalService',
      entityId: id,
      oldValue: before,
    });
    return { message: 'Service deleted.' };
  }

  /** Public price list of one clinic. */
  async priceList(clinicId: number) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: clinicId },
    });
    if (!clinic) throw new NotFoundException('Clinic not found.');

    return this.prisma.clinicMedicalService.findMany({
      where: { clinicId },
      select: {
        id: true,
        price: true,
        medicalService: {
          select: {
            id: true,
            name: true,
            description: true,
            estimatedDurationMin: true,
            specialization: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { medicalService: { name: 'asc' } },
    });
  }

  /** Sets (or updates) the price of a service in a clinic. */
  async setPrice(
    userId: number,
    clinicId: number,
    serviceId: number,
    price: number,
  ) {
    const [clinic, service] = await Promise.all([
      this.prisma.clinic.findUnique({ where: { id: clinicId } }),
      this.prisma.medicalService.findUnique({ where: { id: serviceId } }),
    ]);
    if (!clinic) throw new NotFoundException('Clinic not found.');
    if (!service) throw new NotFoundException('Service not found.');

    const before = await this.prisma.clinicMedicalService.findUnique({
      where: {
        clinicId_medicalServiceId: { clinicId, medicalServiceId: serviceId },
      },
    });
    const row = await this.prisma.clinicMedicalService.upsert({
      where: {
        clinicId_medicalServiceId: { clinicId, medicalServiceId: serviceId },
      },
      create: { clinicId, medicalServiceId: serviceId, price },
      update: { price },
    });
    await this.audit.log({
      userId,
      action: before ? 'UPDATE' : 'CREATE',
      entity: 'ClinicMedicalService',
      entityId: row.id,
      oldValue: before,
      newValue: row,
    });
    return row;
  }

  async removePrice(userId: number, clinicId: number, serviceId: number) {
    const before = await this.prisma.clinicMedicalService.findUnique({
      where: {
        clinicId_medicalServiceId: { clinicId, medicalServiceId: serviceId },
      },
    });
    if (!before) throw new NotFoundException('Price entry not found.');
    // Fails with 409 if appointments/treatments already use it.
    await this.prisma.clinicMedicalService.delete({ where: { id: before.id } });
    await this.audit.log({
      userId,
      action: 'DELETE',
      entity: 'ClinicMedicalService',
      entityId: before.id,
      oldValue: before,
    });
    return { message: 'Service removed from the clinic price list.' };
  }
}

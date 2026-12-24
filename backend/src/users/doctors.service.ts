import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminUpdateDoctorDto, DoctorsQueryDto } from './dto/users.dto';

/** Public-safe doctor fields (no phone / birth date). */
const publicDoctorSelect = {
  id: true,
  firstName: true,
  lastName: true,
  bio: true,
  clinicId: true,
  specialization: { select: { id: true, name: true } },
  clinic: { select: { id: true, name: true, shortName: true } },
} as const;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Public list used by the patient to choose a doctor. */
  async list(q: DoctorsQueryDto) {
    const where: Prisma.DoctorWhereInput = {
      active: true,
      clinicId: q.clinicId,
      specializationId: q.specializationId,
      ...(q.search
        ? {
            OR: [
              { firstName: { contains: q.search, mode: 'insensitive' } },
              { lastName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const doctors = await this.prisma.doctor.findMany({
      where,
      select: publicDoctorSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    const ratings = await this.ratings(doctors.map((d) => d.id));
    return doctors.map((d) => ({ ...d, rating: ratings.get(d.id) ?? null }));
  }

  async get(id: number) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, active: true },
      select: publicDoctorSelect,
    });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    const ratings = await this.ratings([id]);
    return { ...doctor, rating: ratings.get(id) ?? null };
  }

  /** Admin: all doctors including inactive ones, with contact data. */
  adminList() {
    return this.prisma.doctor.findMany({
      include: {
        specialization: { select: { id: true, name: true } },
        clinic: { select: { id: true, name: true } },
        user: { select: { email: true, active: true } },
      },
      orderBy: { id: 'asc' },
    });
  }

  async adminUpdate(adminId: number, id: number, dto: AdminUpdateDoctorDto) {
    const before = await this.prisma.doctor.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Doctor not found.');
    const after = await this.prisma.doctor.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: adminId,
      action: 'UPDATE',
      entity: 'Doctor',
      entityId: id,
      oldValue: before,
      newValue: after,
    });
    return after;
  }

  private async ratings(doctorIds: number[]) {
    const rows = await this.prisma.review.groupBy({
      by: ['doctorId'],
      where: { doctorId: { in: doctorIds }, approved: true },
      _avg: { score: true },
      _count: { _all: true },
    });
    return new Map(
      rows.map((r) => [
        r.doctorId,
        {
          average: Math.round((r._avg.score ?? 0) * 10) / 10,
          count: r._count._all,
        },
      ]),
    );
  }
}

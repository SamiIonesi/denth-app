import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMeDto, UsersQueryDto } from './dto/users.dto';

const userSelect = {
  id: true,
  email: true,
  role: true,
  emailVerified: true,
  preferredLanguage: true,
  active: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The logged-in user with his role-specific profile. */
  async getMe(user: AuthUser) {
    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        ...userSelect,
        patient: true,
        doctor: { include: { specialization: true } },
        assistant: true,
      },
    });
    if (!row) throw new NotFoundException('User not found.');
    return row;
  }

  async updateMe(user: AuthUser, dto: UpdateMeDto) {
    const common = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      phoneNo: dto.phoneNo,
    };

    if (dto.preferredLanguage) {
      await this.prisma.user.update({
        where: { id: user.userId },
        data: { preferredLanguage: dto.preferredLanguage },
      });
    }

    if (user.role === 'PATIENT') {
      const before = await this.prisma.patient.findUnique({
        where: { userId: user.userId },
      });
      const data: Prisma.PatientUncheckedUpdateInput = {
        ...common,
        nationalId: dto.nationalId,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
        street: dto.street,
        streetNo: dto.streetNo,
        postalCode: dto.postalCode,
        cityId: dto.cityId,
        preferredClinicId: dto.preferredClinicId,
      };
      const after = await this.prisma.patient.update({
        where: { userId: user.userId },
        data,
      });
      await this.audit.log({
        userId: user.userId,
        action: 'UPDATE',
        entity: 'Patient',
        entityId: after.id,
        oldValue: before,
        newValue: after,
      });
    } else if (user.role === 'DOCTOR') {
      await this.prisma.doctor.update({
        where: { userId: user.userId },
        data: {
          ...common,
          bio: dto.bio,
          birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
        },
      });
    } else if (user.role === 'ASSISTANT') {
      await this.prisma.assistant.update({
        where: { userId: user.userId },
        data: common,
      });
    }

    return this.getMe(user);
  }

  /** Admin: browse all accounts. */
  async list(q: UsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      role: q.role,
      active: q.active,
      ...(q.search
        ? { email: { contains: q.search, mode: 'insensitive' } }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { id: 'asc' },
        ...pageArgs(q),
      }),
      this.prisma.user.count({ where }),
    ]);
    return paged(data, total, q);
  }

  /** Admin: activate / deactivate an account (takes effect immediately). */
  async setActive(adminId: number, id: number, active: boolean) {
    const before = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, active: true },
    });
    if (!before) throw new NotFoundException('User not found.');

    const user = await this.prisma.user.update({
      where: { id },
      data: { active },
      select: userSelect,
    });
    await this.audit.log({
      userId: adminId,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      oldValue: { active: before.active },
      newValue: { active },
    });
    return user;
  }
}

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { Actor, ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paged } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { PatientsQueryDto } from './dto/users.dto';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
  ) {}

  /** Patients of the staff member's clinic (admin sees everyone). */
  async list(user: AuthUser, q: PatientsQueryDto) {
    const actor = await this.actors.resolve(user);

    const search: Prisma.PatientWhereInput = q.search
      ? {
          OR: [
            { firstName: { contains: q.search, mode: 'insensitive' } },
            { lastName: { contains: q.search, mode: 'insensitive' } },
            { phoneNo: { contains: q.search } },
            { user: { email: { contains: q.search, mode: 'insensitive' } } },
          ],
        }
      : {};
    const where: Prisma.PatientWhereInput = {
      AND: [this.clinicScope(actor), search],
    };

    const [data, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        select: this.select(actor),
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        ...pageArgs(q),
      }),
      this.prisma.patient.count({ where }),
    ]);
    return paged(data, total, q);
  }

  async get(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const patient = await this.prisma.patient.findFirst({
      where: { AND: [{ id }, this.clinicScope(actor)] },
      select: this.select(actor),
    });
    if (!patient) throw new NotFoundException('Patient not found.');
    return patient;
  }

  private clinicScope(actor: Actor): Prisma.PatientWhereInput {
    if (actor.role === 'ADMIN') return {};
    if (!actor.clinicId) throw new ForbiddenException();
    return {
      OR: [
        { appointments: { some: { doctor: { clinicId: actor.clinicId } } } },
        { preferredClinicId: actor.clinicId },
      ],
    };
  }

  /** Assistants do not get the national id / birth date. */
  private select(actor: Actor) {
    const full = actor.role !== 'ASSISTANT';
    return {
      id: true,
      firstName: true,
      lastName: true,
      phoneNo: true,
      nationalId: full,
      birthDate: full,
      city: { select: { id: true, name: true } },
      preferredClinicId: true,
      user: { select: { email: true, active: true } },
    } satisfies Prisma.PatientSelect;
  }
}

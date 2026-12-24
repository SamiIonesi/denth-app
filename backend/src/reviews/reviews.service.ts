import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { PaginationQueryDto, pageArgs, paged } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly audit: AuditService,
  ) {}

  /** A patient rates the doctor after a COMPLETED appointment (once). */
  async create(
    user: AuthUser,
    dto: { appointmentId: number; score: number; comment?: string },
  ) {
    const actor = await this.actors.resolve(user);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: dto.appointmentId, patientId: actor.patientId },
      include: { review: { select: { id: true } } },
    });
    if (!appointment) throw new NotFoundException('Appointment not found.');
    if (appointment.status !== 'COMPLETED') {
      throw new ConflictException(
        'Only completed appointments can be reviewed.',
      );
    }
    if (appointment.review) {
      throw new ConflictException('This appointment was already reviewed.');
    }

    const review = await this.prisma.review.create({
      data: {
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        appointmentId: appointment.id,
        score: dto.score,
        comment: dto.comment,
      },
    });
    await this.audit.log({
      userId: user.userId,
      action: 'CREATE',
      entity: 'Review',
      entityId: review.id,
      newValue: review,
    });
    return review;
  }

  /** Public: approved reviews of a doctor (patient shown by first name only). */
  async forDoctor(doctorId: number, q: PaginationQueryDto) {
    const where = { doctorId, approved: true };
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        select: {
          id: true,
          score: true,
          comment: true,
          patient: { select: { firstName: true } },
          appointment: { select: { dateTime: true } },
        },
        orderBy: { id: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.review.count({ where }),
    ]);
    return paged(rows, total, q);
  }

  /** Admin: every review, including hidden ones. */
  async adminList(q: PaginationQueryDto) {
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        include: {
          patient: { select: { id: true, firstName: true, lastName: true } },
          doctor: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { id: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.review.count(),
    ]);
    return paged(rows, total, q);
  }

  async setApproval(userId: number, id: number, approved: boolean) {
    const before = await this.prisma.review.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Review not found.');
    const review = await this.prisma.review.update({
      where: { id },
      data: { approved },
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Review',
      entityId: id,
      oldValue: { approved: before.approved },
      newValue: { approved },
    });
    return review;
  }
}

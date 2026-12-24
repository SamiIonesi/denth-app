import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { invitationTemplate, links } from '../email/email.templates';
import { AuditService } from '../audit/audit.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';

const ROLE_LABELS = {
  DOCTOR: 'medic',
  ASSISTANT: 'asistent',
  ADMIN: 'administrator',
} as const;

/**
 * Doctors, assistants and admins cannot self-register. An admin invites
 * them by email; the invitee opens the link, sets a password and the
 * account + profile are created in one transaction.
 */
@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  async create(adminUserId: number, dto: CreateInvitationDto) {
    if (dto.role !== 'ADMIN') {
      if (!dto.clinicId) {
        throw new BadRequestException(
          'clinicId is required for DOCTOR and ASSISTANT invitations.',
        );
      }
      const clinic = await this.prisma.clinic.findUnique({
        where: { id: dto.clinicId },
      });
      if (!clinic) throw new NotFoundException('Clinic not found.');
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    // Replace any older unused invitation sent to the same email.
    await this.prisma.accountInvitation.deleteMany({
      where: { email: dto.email, usedAt: null },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const invitation = await this.prisma.accountInvitation.create({
      data: {
        email: dto.email,
        role: dto.role,
        clinicId: dto.role === 'ADMIN' ? null : dto.clinicId,
        invitedById: adminUserId,
        token,
        expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      },
    });

    const mail = invitationTemplate(
      'ro',
      links.acceptInvitation(token),
      ROLE_LABELS[dto.role],
    );
    await this.email.send(dto.email, mail.subject, mail.text);

    await this.audit.log({
      userId: adminUserId,
      action: 'CREATE',
      entity: 'AccountInvitation',
      entityId: invitation.id,
      newValue: { email: dto.email, role: dto.role, clinicId: dto.clinicId },
    });

    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    };
  }

  list() {
    return this.prisma.accountInvitation.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        clinicId: true,
        expiresAt: true,
        usedAt: true,
      },
      orderBy: { id: 'desc' },
      take: 200,
    });
  }

  async revoke(adminUserId: number, id: number) {
    const invitation = await this.prisma.accountInvitation.findUnique({
      where: { id },
    });
    if (!invitation) throw new NotFoundException('Invitation not found.');
    if (invitation.usedAt) {
      throw new ConflictException('The invitation was already used.');
    }
    await this.prisma.accountInvitation.delete({ where: { id } });
    await this.audit.log({
      userId: adminUserId,
      action: 'DELETE',
      entity: 'AccountInvitation',
      entityId: id,
      oldValue: { email: invitation.email, role: invitation.role },
    });
    return { message: 'Invitation revoked.' };
  }

  /** Public: lets the frontend show who is being invited before the form. */
  async validate(token: string) {
    const invitation = await this.findUsable(token);
    return {
      email: invitation.email,
      role: invitation.role,
      clinic: invitation.clinic
        ? { id: invitation.clinic.id, name: invitation.clinic.name }
        : null,
    };
  }

  async accept(dto: AcceptInvitationDto) {
    const invitation = await this.findUsable(dto.token);

    if (invitation.role === 'DOCTOR') {
      if (!dto.specializationId) {
        throw new BadRequestException(
          'specializationId is required for doctors.',
        );
      }
      const spec = await this.prisma.specialization.findUnique({
        where: { id: dto.specializationId },
      });
      if (!spec) throw new NotFoundException('Specialization not found.');
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: invitation.email },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      // Guards against two simultaneous uses of the same token.
      const claimed = await tx.accountInvitation.updateMany({
        where: { id: invitation.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new ConflictException('The invitation was already used.');
      }

      const created = await tx.user.create({
        data: {
          email: invitation.email,
          passwordHash,
          role: invitation.role,
          emailVerified: true, // the invitation email proves ownership
          gdprConsent: true,
          gdprConsentDate: new Date(),
          preferredLanguage: dto.preferredLanguage ?? 'ro',
        },
      });

      if (invitation.role === 'DOCTOR') {
        await tx.doctor.create({
          data: {
            userId: created.id,
            clinicId: invitation.clinicId!,
            specializationId: dto.specializationId!,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phoneNo: dto.phoneNo,
            birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
          },
        });
      } else if (invitation.role === 'ASSISTANT') {
        await tx.assistant.create({
          data: {
            userId: created.id,
            clinicId: invitation.clinicId!,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phoneNo: dto.phoneNo,
          },
        });
      }
      return created;
    });

    return { id: user.id, email: user.email, role: user.role };
  }

  private async findUsable(token: string) {
    const invitation = await this.prisma.accountInvitation.findUnique({
      where: { token },
      include: { clinic: { select: { id: true, name: true } } },
    });
    if (!invitation) throw new BadRequestException('Invalid invitation.');
    if (invitation.usedAt) {
      throw new BadRequestException('The invitation was already used.');
    }
    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('The invitation has expired.');
    }
    return invitation;
  }
}

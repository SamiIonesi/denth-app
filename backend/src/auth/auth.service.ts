import {
  Injectable,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterPatientDto } from './dto/register-patient.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { BadRequestException } from '@nestjs/common';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { EmailService } from '../email/email.service';
import {
  links,
  resetPasswordTemplate,
  verifyEmailTemplate,
} from '../email/email.templates';

/**
 * Handles authentication-related business logic: registration,
 * login, and (later) email verification, password reset, and
 * account invitations for doctors/assistants.
 */
/** Token lifetimes in seconds; the env vars are optional (defaults: 15 minutes / 7 days). */
const ACCESS_TOKEN_TTL_SEC = Number(process.env.JWT_ACCESS_EXPIRES_IN ?? 900);
const REFRESH_TOKEN_TTL_SEC = Number(
  process.env.JWT_REFRESH_EXPIRES_IN ?? 604800,
);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly email: EmailService,
  ) {}

  /**
   * Registers a new patient account. Creates both the User row
   * (login credentials) and the linked Patient row (profile data)
   * in a single atomic operation.
   */
  async registerPatient(dto: RegisterPatientDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await argon2.hash(dto.password);

    const emailVerificationToken = crypto.randomBytes(32).toString('hex');
    const emailVerificationExpiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    );

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        role: 'PATIENT',
        emailVerificationToken,
        emailVerificationExpiresAt,
        gdprConsent: true,
        gdprConsentDate: new Date(),
        preferredLanguage: dto.preferredLanguage ?? 'ro',
        patient: {
          create: {
            firstName: dto.firstName,
            lastName: dto.lastName,
            phoneNo: dto.phoneNo,
            // Every patient starts with an (empty) medical record.
            medicalRecord: { create: { medicalHistory: '', allergies: '' } },
          },
        },
      },
      include: { patient: true },
    });

    await this.sendVerificationEmail(
      user.email,
      emailVerificationToken,
      user.preferredLanguage,
    );

    return {
      id: user.id,
      email: user.email,
    };
  }

  /**
   * Verifies email/password and, if valid, issues a fresh pair
   * of access + refresh tokens.
   */
  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await argon2.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (
      process.env.REQUIRE_EMAIL_VERIFICATION === 'true' &&
      !user.emailVerified
    ) {
      throw new ForbiddenException('Please verify your email first.');
    }

    const payload = { sub: user.id, role: user.role };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: REFRESH_TOKEN_TTL_SEC,
    });

    return { accessToken, refreshToken };
  }

  /**
   * Verifies a refresh token and, if still valid, issues a fresh
   * access token without requiring the user to log in again.
   */
  async refreshAccessToken(dto: RefreshTokenDto) {
    let payload: { sub: number; role: string };

    try {
      payload = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, active: true },
    });
    if (!user || !user.active) {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, role: user.role },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: ACCESS_TOKEN_TTL_SEC,
      },
    );

    return { accessToken };
  }

  /**
   * Confirms a user's email address using the token generated at registration.
   */
  async verifyEmail(token: string) {
    const user = await this.prisma.user.findFirst({
      where: { emailVerificationToken: token },
    });

    if (!user) {
      throw new BadRequestException('Invalid verification token.');
    }

    if (
      user.emailVerificationExpiresAt &&
      user.emailVerificationExpiresAt < new Date()
    ) {
      throw new BadRequestException('Verification token has expired.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    });

    return { message: 'Email verified successfully.' };
  }

  /**
   * Generates a password reset token if the email belongs to an account.
   * Always returns the same generic message, regardless of whether the
   * email actually exists, to avoid leaking which emails are registered.
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (user) {
      const passwordResetToken = crypto.randomBytes(32).toString('hex');
      const passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordResetToken, passwordResetExpiresAt },
      });

      const mail = resetPasswordTemplate(
        user.preferredLanguage,
        links.resetPassword(passwordResetToken),
      );
      await this.email.send(user.email, mail.subject, mail.text);
    }

    return {
      message: 'If this email is registered, a reset link has been sent.',
    };
  }

  /**
   * Confirms a password reset using the token generated above,
   * and sets the new password.
   */
  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: { passwordResetToken: dto.token },
    });

    if (!user) {
      throw new BadRequestException('Invalid reset token.');
    }

    if (
      user.passwordResetExpiresAt &&
      user.passwordResetExpiresAt < new Date()
    ) {
      throw new BadRequestException('Reset token has expired.');
    }

    const passwordHash = await argon2.hash(dto.newPassword);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
      },
    });

    return { message: 'Password reset successfully.' };
  }

  /**
   * Changes the password of a logged-in user after checking the old one.
   */
  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException();
    }

    const matches = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await argon2.hash(dto.newPassword) },
    });

    return { message: 'Password changed successfully.' };
  }

  /**
   * Sends a new verification email. Always answers with the same message
   * so it cannot be used to discover which emails are registered.
   */
  async resendVerification(dto: ResendVerificationDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (user && !user.emailVerified) {
      const token = crypto.randomBytes(32).toString('hex');
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerificationToken: token,
          emailVerificationExpiresAt: new Date(Date.now() + 24 * 3600 * 1000),
        },
      });
      await this.sendVerificationEmail(
        user.email,
        token,
        user.preferredLanguage,
      );
    }

    return {
      message: 'If the account needs verification, a new link has been sent.',
    };
  }

  private async sendVerificationEmail(
    to: string,
    token: string,
    lang: 'ro' | 'en',
  ) {
    const mail = verifyEmailTemplate(lang, links.verifyEmail(token));
    await this.email.send(to, mail.subject, mail.text);
  }
}

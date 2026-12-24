import { Type } from 'class-transformer';
import { IsEmail, IsEnum, IsInt, IsOptional } from 'class-validator';
import { AccountInvitationRole } from '../../../generated/prisma/client';

export class CreateInvitationDto {
  @IsEmail()
  email!: string;

  @IsEnum(AccountInvitationRole)
  role!: AccountInvitationRole;

  /** Required for DOCTOR and ASSISTANT invitations. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  clinicId?: number;
}

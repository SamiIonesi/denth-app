import { Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class AcceptInvitationDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsString()
  @IsNotEmpty()
  phoneNo!: string;

  /** Required when the invitation role is DOCTOR. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  specializationId?: number;

  @IsOptional()
  @IsISO8601()
  birthDate?: string;

  @IsBoolean()
  @Equals(true, { message: 'GDPR consent must be accepted.' })
  gdprConsent!: boolean;

  @IsOptional()
  @IsIn(['ro', 'en'])
  preferredLanguage?: 'ro' | 'en';
}

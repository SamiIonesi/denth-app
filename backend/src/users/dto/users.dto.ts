import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { UserRole } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../common/pagination';

/**
 * Fields a logged-in user may change on his own profile. Fields that do
 * not apply to the user's role (e.g. `bio` for a patient) are ignored.
 */
export class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsString() @MaxLength(20) phoneNo?: string;
  @IsOptional() @IsIn(['ro', 'en']) preferredLanguage?: 'ro' | 'en';

  // Patient only
  @IsOptional()
  @Matches(/^\d{13}$/, { message: 'nationalId must have 13 digits' })
  nationalId?: string;
  @IsOptional() @IsISO8601() birthDate?: string;
  @IsOptional() @IsString() @MaxLength(150) street?: string;
  @IsOptional() @IsString() @MaxLength(10) streetNo?: string;
  @IsOptional() @IsString() @MaxLength(10) postalCode?: string;
  @IsOptional() @Type(() => Number) @IsInt() cityId?: number;
  @IsOptional() @Type(() => Number) @IsInt() preferredClinicId?: number;

  // Doctor only
  @IsOptional() @IsString() bio?: string;
}

export class UsersQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsString() search?: string;
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  active?: boolean;
}

export class SetActiveDto {
  @IsBoolean() active!: boolean;
}

export class DoctorsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
  @IsOptional() @Type(() => Number) @IsInt() specializationId?: number;
  @IsOptional() @IsString() search?: string;
}

export class AdminUpdateDoctorDto {
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
  @IsOptional() @Type(() => Number) @IsInt() specializationId?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() bio?: string;
}

export class AdminUpdateAssistantDto {
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class PatientsQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() search?: string;
}

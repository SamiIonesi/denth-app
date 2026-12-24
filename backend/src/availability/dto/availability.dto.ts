import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Weekday } from '../../../generated/prisma/client';
import { HHMM_REGEX } from '../../common/time.util';

export class AvailabilityPeriodDto {
  @IsEnum(Weekday) weekday!: Weekday;
  @Matches(HHMM_REGEX, { message: 'startTime must be HH:mm' })
  startTime!: string;
  @Matches(HHMM_REGEX, { message: 'endTime must be HH:mm' }) endTime!: string;
}

/** Replaces the whole weekly working schedule of a doctor. */
export class SetAvailabilityDto {
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityPeriodDto)
  days!: AvailabilityPeriodDto[];
}

export class CreateTimeOffDto {
  @IsISO8601({ strict: true }) startDate!: string; // YYYY-MM-DD
  @IsISO8601({ strict: true }) endDate!: string;
  @IsOptional() @IsString() @MaxLength(150) reason?: string;
}

export class SlotsQueryDto {
  /** Local clinic date, YYYY-MM-DD. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  clinicMedicalServiceId!: number;
}

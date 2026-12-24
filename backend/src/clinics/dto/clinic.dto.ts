import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Weekday } from '../../../generated/prisma/client';
import { HHMM_REGEX } from '../../common/time.util';

export class CreateClinicDto {
  @Type(() => Number) @IsInt() cityId!: number;
  @IsString() @IsNotEmpty() @MaxLength(10) shortName!: string;
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(150) street!: string;
  @IsString() @IsNotEmpty() @MaxLength(10) streetNo!: string;
  @IsString() @IsNotEmpty() @MaxLength(10) postalCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) phoneNo!: string;
  @IsEmail() email!: string;
}

export class UpdateClinicDto extends PartialType(CreateClinicDto) {}

export class SchedulePeriodDto {
  @IsEnum(Weekday) weekday!: Weekday;
  @Matches(HHMM_REGEX, { message: 'openTime must be HH:mm' }) openTime!: string;
  @Matches(HHMM_REGEX, { message: 'closeTime must be HH:mm' })
  closeTime!: string;
}

/** Replaces the whole weekly schedule of a clinic. */
export class SetScheduleDto {
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => SchedulePeriodDto)
  days!: SchedulePeriodDto[];
}

export class CreateSpecializationDto {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() description!: string;
}

export class UpdateSpecializationDto extends PartialType(
  CreateSpecializationDto,
) {}

export class CreateCityDto {
  @Type(() => Number) @IsInt() countyId!: number;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
}

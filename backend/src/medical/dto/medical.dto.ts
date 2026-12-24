import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class UpdateMedicalRecordDto {
  @IsOptional() @IsString() medicalHistory?: string;
  @IsOptional() @IsString() allergies?: string;
}

export class TreatmentItemDto {
  @Type(() => Number) @IsInt() clinicMedicalServiceId!: number;
  @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

export class CreateTreatmentDto {
  @Type(() => Number) @IsInt() patientId!: number;
  @IsOptional() @Type(() => Number) @IsInt() appointmentId?: number;
  @IsString() @IsNotEmpty() description!: string;
  /** Treatment date, YYYY-MM-DD. Defaults to today. */
  @IsOptional() @IsISO8601() date?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TreatmentItemDto)
  items?: TreatmentItemDto[];
}

export class UpdateTreatmentDto {
  @IsOptional() @IsString() @IsNotEmpty() description?: string;
  @IsOptional() @IsISO8601() date?: string;

  /** When present, replaces ALL billable items of the treatment. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TreatmentItemDto)
  items?: TreatmentItemDto[];
}

export class TreatmentsQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
}

import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMedicalServiceDto {
  @IsOptional() @Type(() => Number) @IsInt() specializationId?: number;
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsString() @IsNotEmpty() description!: string;
  @Type(() => Number) @IsInt() @Min(5) @Max(480) estimatedDurationMin!: number;
}

export class UpdateMedicalServiceDto extends PartialType(
  CreateMedicalServiceDto,
) {}

export class SetPriceDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;
}

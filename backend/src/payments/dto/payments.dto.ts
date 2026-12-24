import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../common/pagination';

export class AllocationDto {
  @Type(() => Number) @IsInt() treatmentId!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;
}

/** Payment taken at the clinic (cash / card terminal). */
export class CreatePaymentDto {
  @Type(() => Number) @IsInt() patientId!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsIn(['CASH', 'CARD']) method!: 'CASH' | 'CARD';

  /** How the amount is split between treatments (must sum to `amount`). */
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations!: AllocationDto[];
}

/** Patient pays a treatment online. */
export class StartOnlinePaymentDto {
  @Type(() => Number) @IsInt() treatmentId!: number;

  /** Defaults to the whole outstanding balance of the treatment. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;
}

export class PaymentsQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsOptional() @IsEnum(PaymentStatus) status?: PaymentStatus;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}

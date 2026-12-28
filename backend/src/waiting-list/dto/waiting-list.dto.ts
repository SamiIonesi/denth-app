import { Type } from 'class-transformer';
import { IsInt, Matches } from 'class-validator';

export class JoinWaitingListDto {
  @Type(() => Number) @IsInt() doctorId!: number;
  @Type(() => Number) @IsInt() clinicMedicalServiceId!: number;

  /** The day the patient wants, as YYYY-MM-DD (clinic local date). */
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
}

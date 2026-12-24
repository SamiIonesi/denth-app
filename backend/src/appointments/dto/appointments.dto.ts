import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsISO8601, IsOptional } from 'class-validator';
import { AppointmentStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../common/pagination';

export class CreateAppointmentDto {
  @Type(() => Number) @IsInt() doctorId!: number;
  @Type(() => Number) @IsInt() clinicMedicalServiceId!: number;

  /** Start of the appointment (ISO 8601, e.g. 2027-01-12T09:30:00.000Z). */
  @IsISO8601() dateTime!: string;

  /** Only for staff booking on behalf of a patient. */
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
}

export class RescheduleAppointmentDto {
  @IsISO8601() dateTime!: string;
}

export class AppointmentsQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() doctorId?: number;
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
}

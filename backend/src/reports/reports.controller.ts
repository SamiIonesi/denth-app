import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { ReportQueryDto, ReportsService } from './reports.service';

/** Statistics for doctors (own clinic) and admins (all clinics). */
@ApiTags('reports')
@Controller('reports')
@Auth('DOCTOR', 'ADMIN')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('appointments')
  appointments(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto) {
    return this.reports.appointments(user, q);
  }

  @Get('financial')
  financial(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto) {
    return this.reports.financial(user, q);
  }

  @Get('treatments')
  treatments(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto) {
    return this.reports.treatments(user, q);
  }

  @Get('patients')
  patients(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto) {
    return this.reports.patients(user, q);
  }

  @Get('stock')
  stock(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto) {
    return this.reports.stock(user, q);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { AvailabilityService } from './availability.service';
import {
  CreateTimeOffDto,
  SetAvailabilityDto,
  SlotsQueryDto,
} from './dto/availability.dto';

@ApiTags('availability')
@Controller()
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get('doctors/:id/availability')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.availability.getAvailability(id);
  }

  /** Doctor (own schedule) or admin replaces the weekly working hours. */
  @Put('doctors/:id/availability')
  @Auth('DOCTOR', 'ADMIN')
  set(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.availability.setAvailability(user, id, dto.days);
  }

  @Get('doctors/:id/time-off')
  @Auth()
  listTimeOff(@Param('id', ParseIntPipe) id: number) {
    return this.availability.listTimeOff(id);
  }

  @Post('doctors/:id/time-off')
  @Auth('DOCTOR', 'ADMIN')
  addTimeOff(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTimeOffDto,
  ) {
    return this.availability.addTimeOff(user, id, dto);
  }

  @Delete('time-off/:id')
  @Auth('DOCTOR', 'ADMIN')
  removeTimeOff(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.availability.removeTimeOff(user, id);
  }

  /** Live free slots: GET /doctors/3/slots?date=2027-01-12&clinicMedicalServiceId=5 */
  @Get('doctors/:id/slots')
  @Auth()
  slots(@Param('id', ParseIntPipe) id: number, @Query() q: SlotsQueryDto) {
    return this.availability.getSlots(id, q.date, q.clinicMedicalServiceId);
  }
}

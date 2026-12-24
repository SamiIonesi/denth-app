import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { ClinicsService } from './clinics.service';
import {
  CreateClinicDto,
  SetScheduleDto,
  UpdateClinicDto,
} from './dto/clinic.dto';

@ApiTags('clinics')
@Controller('clinics')
export class ClinicsController {
  constructor(private readonly clinics: ClinicsService) {}

  /** Public: the patient chooses a clinic location. */
  @Get()
  list() {
    return this.clinics.list();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.clinics.get(id);
  }

  @Post()
  @Auth('ADMIN')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateClinicDto) {
    return this.clinics.create(user.userId, dto);
  }

  @Patch(':id')
  @Auth('ADMIN')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateClinicDto,
  ) {
    return this.clinics.update(user.userId, id, dto);
  }

  @Delete(':id')
  @Auth('ADMIN')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.clinics.remove(user.userId, id);
  }

  @Get(':id/schedule')
  getSchedule(@Param('id', ParseIntPipe) id: number) {
    return this.clinics.getSchedule(id);
  }

  @Put(':id/schedule')
  @Auth('ADMIN')
  setSchedule(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetScheduleDto,
  ) {
    return this.clinics.setSchedule(user.userId, id, dto.days);
  }
}

import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { AdminUpdateDoctorDto, DoctorsQueryDto } from './dto/users.dto';
import { DoctorsService } from './doctors.service';

@ApiTags('doctors')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  /** Public: browse doctors (filter by clinic / specialization). */
  @Get()
  list(@Query() q: DoctorsQueryDto) {
    return this.doctors.list(q);
  }

  @Get('admin/all')
  @Auth('ADMIN')
  adminList() {
    return this.doctors.adminList();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.doctors.get(id);
  }

  @Patch(':id')
  @Auth('ADMIN')
  adminUpdate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminUpdateDoctorDto,
  ) {
    return this.doctors.adminUpdate(user.userId, id, dto);
  }
}

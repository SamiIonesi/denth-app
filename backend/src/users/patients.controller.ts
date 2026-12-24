import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { PatientsQueryDto } from './dto/users.dto';
import { PatientsService } from './patients.service';

@ApiTags('patients')
@Controller('patients')
@Auth('DOCTOR', 'ASSISTANT', 'ADMIN')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: PatientsQueryDto) {
    return this.patients.list(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.patients.get(user, id);
  }
}

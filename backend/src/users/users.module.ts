import { Module } from '@nestjs/common';
import { AssistantsController } from './assistants.controller';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [
    UsersController,
    DoctorsController,
    AssistantsController,
    PatientsController,
  ],
  providers: [UsersService, DoctorsService, PatientsService],
  exports: [DoctorsService],
})
export class UsersModule {}

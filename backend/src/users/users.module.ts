import { Module } from '@nestjs/common';
import { MedicalModule } from '../medical/medical.module';
import { AssistantsController } from './assistants.controller';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [MedicalModule],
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

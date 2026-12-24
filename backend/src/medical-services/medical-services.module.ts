import { Module } from '@nestjs/common';
import {
  ClinicServicesController,
  MedicalServicesController,
} from './medical-services.controller';
import { MedicalServicesService } from './medical-services.service';

@Module({
  controllers: [MedicalServicesController, ClinicServicesController],
  providers: [MedicalServicesService],
})
export class MedicalServicesModule {}

import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import {
  DocumentsController,
  MedicalRecordsController,
  TreatmentsController,
} from './medical.controller';
import { MedicalAccessService } from './medical-access.service';
import { MedicalRecordsService } from './medical-records.service';
import { TreatmentsService } from './treatments.service';

@Module({
  controllers: [
    MedicalRecordsController,
    TreatmentsController,
    DocumentsController,
  ],
  providers: [
    MedicalAccessService,
    MedicalRecordsService,
    TreatmentsService,
    DocumentsService,
  ],
  exports: [MedicalAccessService, TreatmentsService],
})
export class MedicalModule {}

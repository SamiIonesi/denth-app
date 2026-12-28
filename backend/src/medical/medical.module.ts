import { Module } from '@nestjs/common';
import { DocumentsService, UPLOAD_DIR } from './documents.service';
import {
  DocumentsController,
  MedicalRecordsController,
  TreatmentsController,
} from './medical.controller';
import { MedicalAccessService } from './medical-access.service';
import { MedicalRecordsService } from './medical-records.service';
import { DocumentStorage } from './storage/document-storage';
import { createDocumentStorage } from './storage/create-document-storage';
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
    {
      provide: DocumentStorage,
      useFactory: () => createDocumentStorage(UPLOAD_DIR),
    },
  ],
  exports: [MedicalAccessService, TreatmentsService],
})
export class MedicalModule {}

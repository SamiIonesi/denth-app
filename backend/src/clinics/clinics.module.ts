import { Module } from '@nestjs/common';
import { GeoController, SpecializationsController } from './catalog.controller';
import { ClinicsController } from './clinics.controller';
import { ClinicsService } from './clinics.service';

@Module({
  controllers: [ClinicsController, GeoController, SpecializationsController],
  providers: [ClinicsService],
  exports: [ClinicsService],
})
export class ClinicsModule {}

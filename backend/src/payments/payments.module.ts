import { Module } from '@nestjs/common';
import { MedicalModule } from '../medical/medical.module';
import { PaymentGateway } from './payment-gateway.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [MedicalModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentGateway],
})
export class PaymentsModule {}

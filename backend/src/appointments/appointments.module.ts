import { Module } from '@nestjs/common';
import { AvailabilityModule } from '../availability/availability.module';
import { WaitingListModule } from '../waiting-list/waiting-list.module';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { RemindersService } from './reminders.service';

@Module({
  imports: [AvailabilityModule, WaitingListModule],
  controllers: [AppointmentsController],
  providers: [AppointmentsService, RemindersService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}

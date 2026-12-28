import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { EmailModule } from './email/email.module';
import { AuditModule } from './audit/audit.module';
import { RealtimeModule } from './realtime/realtime.module';
import { NotificationsModule } from './notifications/notifications.module';
import { InvitationsModule } from './invitations/invitations.module';
import { ClinicsModule } from './clinics/clinics.module';
import { MedicalServicesModule } from './medical-services/medical-services.module';
import { UsersModule } from './users/users.module';
import { AvailabilityModule } from './availability/availability.module';
import { WaitingListModule } from './waiting-list/waiting-list.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { MedicalModule } from './medical/medical.module';
import { PaymentsModule } from './payments/payments.module';
import { StockModule } from './stock/stock.module';
import { ChatModule } from './chat/chat.module';
import { ReviewsModule } from './reviews/reviews.module';
import { ReportsModule } from './reports/reports.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    // Global rate limit: 100 requests / minute / IP (login etc. are stricter).
    // THROTTLE_DISABLED=true is meant only for automated tests.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      skipIf: () => process.env.THROTTLE_DISABLED === 'true',
    }),
    ScheduleModule.forRoot(),

    // Infrastructure (global)
    PrismaModule,
    CommonModule,
    EmailModule,
    AuditModule,
    RealtimeModule,
    NotificationsModule,

    // Features
    AuthModule,
    InvitationsModule,
    ClinicsModule,
    MedicalServicesModule,
    UsersModule,
    AvailabilityModule,
    AppointmentsModule,
    WaitingListModule,
    MedicalModule,
    PaymentsModule,
    StockModule,
    ChatModule,
    ReviewsModule,
    ReportsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

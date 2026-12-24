import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { formatLocalBoth } from '../common/time.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Every hour, reminds patients (in-app + email) about confirmed
 * appointments that start in 23-24 hours. The one-hour window means each
 * appointment is picked up exactly once.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sendReminders() {
    const from = new Date(Date.now() + 23 * 3_600_000);
    const to = new Date(Date.now() + 24 * 3_600_000);

    const appointments = await this.prisma.appointment.findMany({
      where: { status: 'CONFIRMED', dateTime: { gte: from, lt: to } },
      select: {
        dateTime: true,
        patient: { select: { userId: true } },
        doctor: { select: { lastName: true } },
      },
    });

    for (const a of appointments) {
      const when = formatLocalBoth(a.dateTime);
      await this.notifications.notify(
        a.patient.userId,
        'APPOINTMENT_REMINDER',
        {
          ro: `Reminder: ai programare mâine la dr. ${a.doctor.lastName}, ${when.ro}.`,
          en: `Reminder: you have an appointment tomorrow with Dr. ${a.doctor.lastName}, ${when.en}.`,
        },
        'BOTH',
      );
    }
    if (appointments.length > 0) {
      this.logger.log(`Sent ${appointments.length} appointment reminders.`);
    }
  }
}

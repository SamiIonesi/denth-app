import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationChannel,
  NotificationType,
} from '../../generated/prisma/client';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

/** The same message in every supported language. */
export interface Localized {
  ro: string;
  en: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly email: EmailService,
  ) {}

  /**
   * Stores a notification, pushes it live to the user (in-app channel)
   * and/or emails it. Never throws: a failed notification must not
   * break the business operation that triggered it.
   */
  async notify(
    userId: number,
    type: NotificationType,
    message: Localized,
    channel: NotificationChannel = 'IN_APP',
  ) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, preferredLanguage: true },
      });
      if (!user) return null;

      const text = message[user.preferredLanguage];
      const notification = await this.prisma.notification.create({
        data: { userId, type, channel, message: text },
      });

      if (channel !== 'EMAIL') {
        this.realtime.emitToUser(userId, 'notification:new', notification);
      }
      if (channel !== 'IN_APP') {
        await this.email.send(user.email, 'DenTh', text);
      }
      return notification;
    } catch (error) {
      this.logger.error(`notify(${userId}) failed: ${String(error)}`);
      return null;
    }
  }

  async notifyMany(
    userIds: number[],
    type: NotificationType,
    message: Localized,
    channel: NotificationChannel = 'IN_APP',
  ) {
    await Promise.all(
      [...new Set(userIds)].map((id) =>
        this.notify(id, type, message, channel),
      ),
    );
  }

  list(userId: number, unreadOnly: boolean) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { read: false } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async unreadCount(userId: number) {
    const count = await this.prisma.notification.count({
      where: { userId, read: false },
    });
    return { count };
  }

  async markRead(userId: number, id: number) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { read: true },
    });
    return { message: 'Notification marked as read.' };
  }

  async markAllRead(userId: number) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { message: 'All notifications marked as read.' };
  }
}

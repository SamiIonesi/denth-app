import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

/**
 * Sends emails through SMTP when SMTP_HOST is configured. In development
 * (no SMTP configured) the email is only printed to the server log, so
 * verification / reset links can be copied from the terminal.
 * Sending never throws: a failing mail server must not break a request.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly smtpConfigured = !!process.env.SMTP_HOST;
  private readonly transporter = this.smtpConfigured
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: Number(process.env.SMTP_PORT ?? 587) === 465,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
      })
    : nodemailer.createTransport({ jsonTransport: true });

  async send(to: string, subject: string, text: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.EMAIL_FROM ?? 'DenTh <no-reply@denth.local>',
        to,
        subject,
        text,
      });
      if (!this.smtpConfigured) {
        this.logger.log(`[DEV email] to=${to} | ${subject}\n${text}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}: ${String(error)}`);
    }
  }
}

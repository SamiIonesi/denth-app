import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

/**
 * Sends emails through one of three channels, first match wins:
 *   1. BREVO_API_KEY or RESEND_API_KEY: HTTPS API (works on hosts that block SMTP ports, such as free Render)
 *   2. SMTP_HOST: classic SMTP (local development, paid hosting)
 *   3. nothing configured: the email is only printed to the server log, so
 *      verification / reset links can be copied from the terminal.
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
    const from = process.env.EMAIL_FROM ?? 'DenTh <no-reply@denth.local>';
    try {
      if (process.env.BREVO_API_KEY) {
        // "Name <address>" -> { name, email }
        const match = /^(.*)<(.+)>$/.exec(from);
        await this.postJson(
          'https://api.brevo.com/v3/smtp/email',
          { 'api-key': process.env.BREVO_API_KEY },
          {
            sender: match
              ? { name: match[1].trim(), email: match[2].trim() }
              : { email: from },
            to: [{ email: to }],
            subject,
            textContent: text,
          },
        );
        return;
      }
      if (process.env.RESEND_API_KEY) {
        await this.postJson(
          'https://api.resend.com/emails',
          { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
          { from, to: [to], subject, text },
        );
        return;
      }
      await this.transporter.sendMail({ from, to, subject, text });
      if (!this.smtpConfigured) {
        this.logger.log(`[DEV email] to=${to} | ${subject}\n${text}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}: ${String(error)}`);
    }
  }

  /** One HTTPS call shared by every API provider; a non-2xx answer is an error. */
  private async postJson(
    url: string,
    headers: Record<string, string>,
    body: unknown,
  ): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(
        `${response.status} ${(await response.text()).slice(0, 200)}`,
      );
    }
  }
}

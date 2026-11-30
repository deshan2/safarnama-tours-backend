import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import nodemailer from 'nodemailer';
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}
  async send(to: string, subject: string, html: string, template?: string) {
    const host = this.config.get<string>('SMTP_HOST');const from=this.config.get<string>('SMTP_FROM')??this.config.get<string>('SMTP_USER');
    if (!host||!from) {
      await this.prisma.emailLog.create({ data: { recipient: to, subject, template, status: 'NOT_CONFIGURED', error: 'SMTP_HOST or SMTP_FROM is not configured' } });
      return { sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' };
    }
    const smtpUser=this.config.get<string>('SMTP_USER'), smtpPassword=this.config.get<string>('SMTP_PASSWORD');
    const transport = nodemailer.createTransport({ host, port: Number(this.config.get<string>('SMTP_PORT','587')), secure: this.config.get<string>('SMTP_SECURE') === 'true', ...(smtpUser && smtpPassword ? { auth: { user: smtpUser, pass: smtpPassword } } : {}) });
    try {
      const info = await transport.sendMail({ from, to, subject, html });
      await this.prisma.emailLog.create({ data: { recipient: to, subject, template, status: 'SENT', providerRef: info.messageId, sentAt: new Date() } });
      return { sent: true, providerRef: info.messageId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Email delivery failed';
      this.logger.error(message);
      await this.prisma.emailLog.create({ data: { recipient: to, subject, template, status: 'FAILED', error: message } });
      return { sent: false, reason: 'EMAIL_DELIVERY_FAILED' };
    } finally { transport.close(); }
  }
}

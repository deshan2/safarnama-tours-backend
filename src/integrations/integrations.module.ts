import { Global, Module } from '@nestjs/common';
import { EmailService } from './email/email.service';
import { SmsService } from './sms/sms.service';
import { WhatsappService } from './whatsapp/whatsapp.service';
import { StorageService } from './storage/storage.service';
import { NotificationDispatcher } from './notifications/notification-dispatcher.service';
@Global() @Module({ providers: [EmailService, SmsService, WhatsappService, StorageService, NotificationDispatcher], exports: [EmailService, SmsService, WhatsappService, StorageService, NotificationDispatcher] })
export class IntegrationsModule {}

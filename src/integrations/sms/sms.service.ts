import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  constructor(private readonly config: ConfigService) {}
  async send(to: string, message: string) {
    const url = this.config.get<string>('SMS_PROVIDER_URL'), token = this.config.get<string>('SMS_PROVIDER_TOKEN');
    if (!url || !token) { this.logger.warn('SMS provider is not configured'); return { sent: false, reason: 'SMS_PROVIDER_NOT_CONFIGURED' }; }
    const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, message }) });
    if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
    return { sent: true, providerResponse: await response.json().catch(() => null) };
  }
}

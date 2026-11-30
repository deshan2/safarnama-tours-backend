import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class WhatsappService {
  constructor(private readonly config: ConfigService) {}
  async send(to: string, message: string) {
    const url = this.config.get<string>('WHATSAPP_API_URL'), token = this.config.get<string>('WHATSAPP_API_TOKEN');
    if (!url || !token) return { sent: false, reason: 'WHATSAPP_PROVIDER_NOT_CONFIGURED' };
    const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, message }) });
    if (!response.ok) throw new Error(`WhatsApp provider returned ${response.status}`);
    return { sent: true, providerResponse: await response.json().catch(() => null) };
  }
}

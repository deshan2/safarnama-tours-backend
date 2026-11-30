import { createHmac, timingSafeEqual } from 'node:crypto';

export function jazzCashSecureHash(fields: Record<string, unknown>, integritySalt: string): string {
  const keys = Object.keys(fields)
    .filter(key => key.toLowerCase().startsWith('pp') && key !== 'pp_SecureHash' && fields[key] !== undefined && fields[key] !== null && String(fields[key]) !== '')
    .sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const message = [integritySalt, ...keys.map(key => String(fields[key]))].join('&');
  return createHmac('sha256', integritySalt).update(message, 'utf8').digest('hex').toUpperCase();
}

export function verifySafepaySignature(rawBody: Buffer, signature: string, hmacSecret: string): boolean {
  const received = signature.trim().replace(/^sha512=/i, '').toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(received)) return false;

  const expected = createHmac('sha512', hmacSecret).update(rawBody).digest();
  const supplied = Buffer.from(received, 'hex');

  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

import { jazzCashSecureHash, verifySafepaySignature } from './payment-gateway.util';
import { createHmac } from 'node:crypto';

describe('payment gateway signature utilities', () => {
  it('generates a deterministic sorted-field JazzCash HMAC-SHA256 signature', () => {
    const signature = jazzCashSecureHash({ pp_MerchantID: 'MER123', pp_OrderInfo: 'A48cvE28', pp_Amount: '2995' }, '0F5DD14AE2');
    expect(signature).toBe('C7689CDA7474EB1ADCD343FD0C0B676BAD0BA66361CC46DB589BDB0DA4C1C867');
  });
  it('validates Safepay raw-body SHA-512 signatures and rejects tampering', () => {
    const body = Buffer.from('{"type":"payment.succeeded","data":{"tracker":"tracker_123"}}');
    const signature = createHmac('sha512', 'test-secret').update(body).digest('hex');
    expect(verifySafepaySignature(body, signature, 'test-secret')).toBe(true);
    expect(verifySafepaySignature(Buffer.from(`${body.toString()} `), signature, 'test-secret')).toBe(false);
  });
});

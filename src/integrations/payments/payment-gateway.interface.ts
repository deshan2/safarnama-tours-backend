export interface PaymentCheckoutRequest { paymentId: string; amount: number; currency: string; returnUrl: string; cancelUrl: string; customerEmail: string; }
export interface PaymentCheckoutSession { provider: string; checkoutUrl: string; gatewayReference: string; expiresAt?: Date; }
export interface PaymentWebhookEvent { paymentId: string; gatewayReference: string; status: 'success'|'failed'; transactionReference?: string; amount?: number; currency?: string; }
export interface PaymentGatewayAdapter {
  readonly provider: string;
  createCheckoutSession(input: PaymentCheckoutRequest): Promise<PaymentCheckoutSession>;
  verifyWebhook(rawBody: Buffer, signature: string): Promise<PaymentWebhookEvent>;
}

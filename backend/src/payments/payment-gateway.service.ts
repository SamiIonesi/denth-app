import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

export interface CheckoutRequest {
  paymentId: number;
  amountMinor: number; // amount in bani (RON * 100)
  description: string;
  customerEmail: string;
}

/**
 * Online payment provider.
 *  - With STRIPE_SECRET_KEY set it creates real Stripe Checkout sessions
 *    (use Stripe TEST keys) and confirms payments via the webhook.
 *  - Without it, a MOCK provider is used so the whole flow can be built
 *    and demonstrated without an account: the frontend shows its own
 *    fake checkout page and calls POST /payments/:id/mock-confirm.
 */
@Injectable()
export class PaymentGateway {
  private readonly logger = new Logger(PaymentGateway.name);

  readonly mode: 'stripe' | 'mock' = process.env.STRIPE_SECRET_KEY
    ? 'stripe'
    : 'mock';

  private get frontend() {
    return process.env.FRONTEND_URL?.split(',')[0] ?? 'http://localhost:5173';
  }

  async createCheckout(req: CheckoutRequest): Promise<{ checkoutUrl: string }> {
    if (this.mode === 'mock') {
      return {
        checkoutUrl: `${this.frontend}/payments/mock-checkout?paymentId=${req.paymentId}`,
      };
    }

    const body = new URLSearchParams({
      mode: 'payment',
      success_url: `${this.frontend}/payments/result?status=success&paymentId=${req.paymentId}`,
      cancel_url: `${this.frontend}/payments/result?status=cancelled&paymentId=${req.paymentId}`,
      customer_email: req.customerEmail,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'ron',
      'line_items[0][price_data][unit_amount]': String(req.amountMinor),
      'line_items[0][price_data][product_data][name]': req.description,
      'metadata[paymentId]': String(req.paymentId),
    });

    const response = await fetch(
      'https://api.stripe.com/v1/checkout/sessions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      },
    );
    const json = (await response.json()) as {
      url?: string;
      error?: { message?: string };
    };
    if (!response.ok || !json.url) {
      this.logger.error(
        `Stripe error: ${json.error?.message ?? response.status}`,
      );
      throw new BadGatewayException('The payment provider is unavailable.');
    }
    return { checkoutUrl: json.url };
  }

  /** Verifies the `Stripe-Signature` header of a webhook call. */
  verifyStripeSignature(rawBody: Buffer, header: string | undefined): boolean {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret || !header) return false;

    const parts = Object.fromEntries(
      header.split(',').map((p) => p.split('=') as [string, string]),
    );
    const timestamp = parts['t'];
    if (!timestamp) return false;
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody.toString('utf8')}`)
      .digest('hex');

    // A header may contain several v1 signatures.
    return header
      .split(',')
      .filter((p) => p.startsWith('v1='))
      .some((p) => {
        const sig = p.slice(3);
        return (
          sig.length === expected.length &&
          crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
        );
      });
  }
}

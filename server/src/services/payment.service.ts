import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface ProviderOrderResult {
  provider: 'RAZORPAY' | 'DEMO_GATEWAY';
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  isDemoMode: boolean;
  demoSignatureHint?: string;
}

export function isLiveRazorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

/**
 * Creates a payment order with Razorpay when live/test credentials are configured,
 * otherwise uses the documented GrocDash Demo Gateway (still HMAC-SHA256 verified server-side).
 */
export async function createPaymentProviderOrder(params: {
  amountPaise: number;
  receipt: string;
}): Promise<ProviderOrderResult> {
  if (isLiveRazorpayConfigured()) {
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.receipt,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(`Razorpay order creation failed: ${txt}`);
    }
    const data = (await resp.json()) as { id: string; amount: number; currency: string };
    return {
      provider: 'RAZORPAY',
      providerOrderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      keyId: env.RAZORPAY_KEY_ID,
      isDemoMode: false,
    };
  }

  const providerOrderId = `order_demo_${crypto.randomBytes(6).toString('hex')}`;
  return {
    provider: 'DEMO_GATEWAY',
    providerOrderId,
    amountPaise: params.amountPaise,
    currency: 'INR',
    keyId: 'rzp_demo_grocdash',
    isDemoMode: true,
  };
}

export function computePaymentSignature(providerOrderId: string, providerPaymentId: string): string {
  const secret = isLiveRazorpayConfigured() ? env.RAZORPAY_KEY_SECRET : env.RAZORPAY_WEBHOOK_SECRET;
  return crypto
    .createHmac('sha256', secret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
}

export function verifyPaymentSignature(
  providerOrderId: string,
  providerPaymentId: string,
  signature: string
): boolean {
  const expected = computePaymentSignature(providerOrderId, providerPaymentId);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export function verifyWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

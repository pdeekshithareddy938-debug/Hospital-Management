import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

export function isRazorpayConfigured() {
  return Boolean(env.razorpay.keyId && env.razorpay.keySecret);
}

export function isRazorpayWebhookConfigured() {
  return Boolean(env.razorpay.webhookSecret);
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    throw new ApiError(
      503,
      'Razorpay payment gateway is awaiting server configuration (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).'
    );
  }
  return new Razorpay({
    key_id: env.razorpay.keyId,
    key_secret: env.razorpay.keySecret,
  });
}

export async function createRazorpayOrder({ amountInr, receiptNo, notes = {} }) {
  const client = getRazorpayClient();
  const amountPaise = Math.round(Number(amountInr) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new ApiError(400, 'Minimum Razorpay transaction amount is ₹1.00.');
  }
  const order = await client.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: receiptNo,
    notes,
  });
  return {
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: env.razorpay.keyId,
    receipt: order.receipt,
  };
}

export function verifyRazorpayPaymentSignature({
  orderId,
  paymentId,
  signature,
  secret = env.razorpay.keySecret,
}) {
  if (!secret) throw new ApiError(503, 'RAZORPAY_KEY_SECRET is not configured.');
  if (!orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature).trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature({
  rawBody,
  signatureHeader,
  webhookSecret = env.razorpay.webhookSecret,
}) {
  if (!webhookSecret) throw new ApiError(503, 'RAZORPAY_WEBHOOK_SECRET is not configured.');
  if (!rawBody || !signatureHeader) return false;
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(bodyStr)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signatureHeader).trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

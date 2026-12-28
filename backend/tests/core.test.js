import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PORTALS } from '../../shared/portals.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from '../src/services/razorpayService.js';
import { buildMicro360EmailHtml } from '../src/services/brevoService.js';
import { verifyFirebaseIdToken, isFirebaseAdminConfigured } from '../src/services/firebaseService.js';

test('All 19 hospital portals are defined with unique roles, keys, and slugs', () => {
  assert.equal(PORTALS.length, 19);
  const roles = new Set(PORTALS.map((p) => p.role));
  const keys = new Set(PORTALS.map((p) => p.key));
  const slugs = new Set(PORTALS.map((p) => p.slug));
  assert.equal(roles.size, 19);
  assert.equal(keys.size, 19);
  assert.equal(slugs.size, 19);
});

test('JWT access tokens sign and verify tenant and role claims', () => {
  const token = signAccessToken({ id: 'u1', email: 'doctor@micro360.demo', role: 'DOCTOR', hospitalId: 'h1', branchId: 'b1' });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.sub, 'u1');
  assert.equal(decoded.role, 'DOCTOR');
  assert.equal(decoded.hospitalId, 'h1');
});

test('Razorpay payment and webhook HMAC-SHA256 verification accept valid signatures and reject tampering', () => {
  const secret = 'rzp_test_secret_example_123';
  const orderId = 'order_Test12345';
  const paymentId = 'pay_Test67890';
  const validSig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

  assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, secret }), true);
  assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig.replace(/.$/, '0'), secret }), false);

  const whSecret = 'whsec_test_example_456';
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId } } } }));
  const whSig = crypto.createHmac('sha256', whSecret).update(rawBody).digest('hex');

  assert.equal(verifyRazorpayWebhookSignature({ rawBody, signatureHeader: whSig, webhookSecret: whSecret }), true);
  assert.equal(verifyRazorpayWebhookSignature({ rawBody, signatureHeader: 'deadbeef', webhookSecret: whSecret }), false);
});

test('Brevo HTML email templates escape dynamic HTML cleanly', () => {
  const msg = buildMicro360EmailHtml('PAYMENT_RECEIPT', {
    receiptNo: 'RZP-1001',
    amount: 750,
    method: 'RAZORPAY',
    invoiceNo: '<script>alert(1)</script>',
  });
  assert.equal(msg.subject, 'MICRO360 — Payment Receipt Confirmed');
  assert.equal(msg.htmlContent.includes('<script>alert(1)</script>'), false);
  assert.equal(msg.htmlContent.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
});

test('Firebase Admin verification fails explicitly with 503 when server credentials are missing', async () => {
  if (!isFirebaseAdminConfigured()) {
    await assert.rejects(
      () => verifyFirebaseIdToken('dummy.firebase.token'),
      (err) => err?.statusCode === 503
    );
  }
});

import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5180').trim();
const rawOrigins = (process.env.CORS_ORIGIN || `${frontendUrl},http://localhost:5180,http://127.0.0.1:5180`)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (frontendUrl && !rawOrigins.includes(frontendUrl)) {
  rawOrigins.push(frontendUrl);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5055),
  frontendUrl,
  corsOrigins: rawOrigins,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'micro360-smart-dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'micro360-smart-dev-refresh-secret',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  paymentGatewayMode: process.env.PAYMENT_GATEWAY_MODE || 'SANDBOX_MANUAL_VERIFICATION',
  smsProviderMode: process.env.SMS_PROVIDER_MODE || 'SANDBOX_LOG_ONLY',
  emailProviderMode: process.env.EMAIL_PROVIDER_MODE || 'SANDBOX_LOG_ONLY',
  firebase: {
    projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
    clientEmail: (process.env.FIREBASE_CLIENT_EMAIL || '').trim(),
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim(),
  },
  brevo: {
    apiKey: (process.env.BREVO_API_KEY || '').trim(),
    senderEmail: (process.env.BREVO_SENDER_EMAIL || '').trim(),
    senderName: (process.env.BREVO_SENDER_NAME || 'MICRO360 Hospital').trim(),
  },
  razorpay: {
    keyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  },
};

export function getIntegrationStatus() {
  return {
    database: Boolean(process.env.DATABASE_URL),
    firebaseGoogleAuth: Boolean(env.firebase.projectId && env.firebase.clientEmail && env.firebase.privateKey),
    brevoEmail: Boolean(env.brevo.apiKey && env.brevo.senderEmail),
    razorpayCheckout: Boolean(env.razorpay.keyId && env.razorpay.keySecret),
    razorpayWebhook: Boolean(env.razorpay.webhookSecret),
  };
}

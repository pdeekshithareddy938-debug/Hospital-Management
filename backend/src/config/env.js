import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5055),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5180,http://127.0.0.1:5180')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'micro360-smart-dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'micro360-smart-dev-refresh-secret',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  paymentGatewayMode: process.env.PAYMENT_GATEWAY_MODE || 'SANDBOX_MANUAL_VERIFICATION',
  smsProviderMode: process.env.SMS_PROVIDER_MODE || 'SANDBOX_LOG_ONLY',
  emailProviderMode: process.env.EMAIL_PROVIDER_MODE || 'SANDBOX_LOG_ONLY',
};

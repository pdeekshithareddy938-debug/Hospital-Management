import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.JWT_SECRET || !process.env.DATABASE_URL)) {
  throw new Error('Missing required production env vars: JWT_SECRET and DATABASE_URL.');
}

if (isProd && (process.env.JWT_SECRET.includes('dev_only') || process.env.JWT_SECRET.length < 32)) {
  throw new Error('Production JWT_SECRET must be a unique cryptographically strong secret (>= 32 characters).');
}

const rawOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5050),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5175',
  corsOrigins: Array.from(new Set([process.env.CLIENT_URL || 'http://localhost:5175', ...rawOrigins])),
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_micro360_erp_jwt_secret_change_in_prod',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS || 12),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 500),
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 30),
};

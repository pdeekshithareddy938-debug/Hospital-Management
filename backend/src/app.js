import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, getIntegrationStatus } from './config/env.js';
import { verifyDatabaseConnection } from './config/database.js';
import routes from './routes/index.js';
import { errorHandler } from './middleware/auth.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || env.corsOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('CORS blocked origin'));
    },
    credentials: true,
  })
);
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 1200 }));
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Structured production request telemetry without PHI/credentials
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (env.nodeEnv === 'production' || res.statusCode >= 500) {
      console.log(
        JSON.stringify({
          method: req.method,
          path: req.originalUrl.split('?')[0],
          status: res.statusCode,
          durationMs: Date.now() - start,
          ts: new Date().toISOString(),
        })
      );
    }
  });
  next();
});

app.get('/health', async (_req, res) => {
  const db = await verifyDatabaseConnection();
  res.status(db.connected ? 200 : 503).json({
    success: db.connected,
    service: 'MICRO360 Smart Hospital API',
    environment: env.nodeEnv,
    databaseConnected: db.connected,
    integrations: getIntegrationStatus(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Mount canonical /api/v2 and standardized /api paths onto the shared router
app.use('/api/v2', routes);
app.use('/api', routes);
app.use(errorHandler);

import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const isPrismaInitError =
    err.name === 'PrismaClientInitializationError' ||
    err.code === 'P1001' ||
    err.code === 'P1000';

  if (isPrismaInitError) {
    return res.status(503).json({
      success: false,
      message: 'PostgreSQL database is unavailable. Verify PostgreSQL service and DATABASE_URL.',
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      success: false,
      message: 'A duplicate record with this unique identifier already exists.',
      details: err.meta,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Requested database record was not found.',
    });
  }

  if (statusCode >= 500) {
    logger.error(err.message, env.nodeEnv === 'development' ? err.stack : undefined);
  }

  return res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error.',
    ...(err.details ? { details: err.details } : {}),
  });
}

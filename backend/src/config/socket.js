import { Server } from 'socket.io';
import { env } from './env.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';
import { prisma } from './database.js';

let ioInstance = null;

export function initializeSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!origin || origin === env.clientUrl || (env.nodeEnv === 'development' && origin.startsWith('http://localhost:'))) {
          return cb(null, true);
        }
        return cb(new Error('Socket CORS origin rejected'));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '');
    if (!token) {
      return next(new Error('Authentication token required for real-time hospital notifications.'));
    }
    try {
      const decoded = verifyAccessToken(token);
      socket.user = decoded;
      return next();
    } catch {
      return next(new Error('Invalid or expired Socket.IO token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { sub, role, hospitalId, branchId } = socket.user;
    socket.join(`user:${sub}`);
    socket.join(`role:${role}`);
    if (hospitalId) socket.join(`hospital:${hospitalId}`);
    if (branchId) socket.join(`branch:${branchId}`);

    logger.info(`Socket connected: user=${sub} role=${role}`);
    socket.emit('system:connected', {
      status: 'connected',
      timestamp: new Date().toISOString(),
    });

    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: user=${sub} reason=${reason}`);
    });
  });

  return ioInstance;
}

export async function emitHospitalEvent({ hospitalId, branchId, roles = [], event, payload }) {
  const envelope = { ...payload, timestamp: new Date().toISOString() };

  // Persist operational notifications in PostgreSQL for offline/refresh durability
  try {
    const targetRole = roles[0] || null;
    await prisma.notification.create({
      data: {
        role: targetRole,
        title: event.replace(':', ' ').toUpperCase(),
        message: JSON.stringify(payload),
        severity: event.includes('emergency') || event.includes('critical') ? 'CRITICAL' : 'INFO',
      },
    });
  } catch (err) {
    logger.warn(`Notification persist skipped: ${err.message}`);
  }

  if (!ioInstance) return;
  if (roles.length > 0) {
    for (const r of roles) {
      ioInstance.to(`role:${r}`).emit(event, envelope);
    }
  } else if (branchId) {
    ioInstance.to(`branch:${branchId}`).emit(event, envelope);
  } else if (hospitalId) {
    ioInstance.to(`hospital:${hospitalId}`).emit(event, envelope);
  }
}

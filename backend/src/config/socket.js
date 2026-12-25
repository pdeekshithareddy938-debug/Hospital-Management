import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './env.js';

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized socket connection'));
    try {
      const payload = jwt.verify(token, env.jwtAccessSecret);
      socket.user = payload;
      return next();
    } catch {
      return next(new Error('Invalid socket token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.user?.hospitalId) socket.join(`hospital:${socket.user.hospitalId}`);
    if (socket.user?.role) socket.join(`role:${socket.user.role}`);
    if (socket.user?.sub) socket.join(`user:${socket.user.sub}`);
  });

  return ioInstance;
}

export function emitSyncEvent({ hospitalId, roles = [], event, payload = {} }) {
  if (!ioInstance) return;
  const msg = { event, timestamp: new Date().toISOString(), ...payload };
  if (hospitalId) ioInstance.to(`hospital:${hospitalId}`).emit(event, msg);
  roles.forEach((role) => ioInstance.to(`role:${role}`).emit(event, msg));
  if (hospitalId) ioInstance.to(`hospital:${hospitalId}`).emit('data:sync', msg);
}

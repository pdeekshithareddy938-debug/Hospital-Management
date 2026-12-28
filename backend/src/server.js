import http from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { prisma, verifyDatabaseConnection } from './config/database.js';
import { initSocket } from './config/socket.js';

const server = http.createServer(app);
initSocket(server);

async function start() {
  const db = await verifyDatabaseConnection();
  if (!db.connected) {
    console.error('[MICRO360 SMART HMS] Initial PostgreSQL connection check failed:', db.error);
  } else {
    console.log('[MICRO360 SMART HMS] PostgreSQL connection verified.');
  }

  server.listen(env.port, () => {
    console.log(`[MICRO360 SMART HMS] API & Socket.IO listening on port ${env.port} (${env.nodeEnv})`);
  });
}

const shutdown = async () => {
  server.close(async () => {
    await prisma.$disconnect().catch(() => null);
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start();

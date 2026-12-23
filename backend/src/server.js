import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/database.js';
import { initializeSocket } from './config/socket.js';
import { logger } from './utils/logger.js';

const server = http.createServer(app);
initializeSocket(server);

server.listen(env.port, () => {
  logger.info(`MICRO360 ERP API listening on port ${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
  logger.info(`Received ${signal}. Closing MICRO360 ERP server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

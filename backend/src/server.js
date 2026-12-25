import http from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { initSocket } from './config/socket.js';

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`[MICRO360 SMART HMS] API v2 & Socket.IO listening on http://localhost:${env.port}`);
});

import http from 'node:http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { initSocketServer } from './sockets/index.js';
import { startBackgroundJobs, stopBackgroundJobs } from './services/jobs.js';

async function bootstrap() {
  await connectDB();
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  startBackgroundJobs();

  httpServer.listen(env.PORT, () => {
    console.log(`[GrocDash API] Listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
    console.log(`[GrocDash API] Demo mode: ${env.DEMO_MODE ? 'ON' : 'OFF'} | Env: ${env.NODE_ENV}`);
  });

  const shutdown = () => {
    stopBackgroundJobs();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[GrocDash API] Failed to start:', err);
  process.exit(1);
});

import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp, finalizeApp } from './app.js';
import { loadRuntimeConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './lib/db.js';
import { createLogger } from './lib/logger.js';
import { createSocketServer } from './realtime/socket.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');
const frontendRoot = path.join(repoRoot, 'frontend');
const frontendDist = path.join(frontendRoot, 'dist');

async function start() {
  const { config, strict, missingIssues } = loadRuntimeConfig(process.env);
  const logger = createLogger({ level: config.LOG_LEVEL });

  if (!strict && missingIssues.length > 0) {
    logger.warn(
      { missingConfig: missingIssues },
      'Running in non-strict development preview mode; set missing secrets before enabling full API features.'
    );
  }

  if (config.MONGODB_URI) {
    try {
      await connectDatabase(config.MONGODB_URI, { nodeEnv: config.NODE_ENV });
      logger.info('Connected to MongoDB');
    } catch (err) {
      logger.error({ err: { name: err.name, message: err.message } }, 'Failed to connect to MongoDB');
      if (config.NODE_ENV === 'production') {
        process.exit(1);
      }
    }
  } else {
    logger.warn('MONGODB_URI is not configured; /api/v1/ready will report 503 until configured.');
  }

  const app = createApp({ config, logger });

  const serveFrontend = process.env.SERVE_FRONTEND !== 'false';
  if (serveFrontend) {
    if (config.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        root: frontendRoot,
        configFile: path.join(frontendRoot, 'vite.config.js'),
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
          watch: process.env.DISABLE_HMR === 'true' ? null : {},
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
      app.use(express.static(frontendDist));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) {
          return next();
        }
        return res.sendFile(path.join(frontendDist, 'index.html'));
      });
    }
  }

  finalizeApp(app);

  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer, { config, logger });
  app.locals.setIo(io);

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  const port =
    envPort && (!nginxPort || envPort !== nginxPort)
      ? envPort
      : defaultAppPort;

  httpServer.listen(port, '0.0.0.0', () => {
    logger.info({ port, nodeEnv: config.NODE_ENV }, 'AXORA server listening');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down AXORA server');

    await new Promise((resolve) => {
      io.close(() => resolve());
    });
    await new Promise((resolve) => {
      httpServer.close(() => resolve());
    });
    await disconnectDatabase();
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('AXORA failed to start:', err.message);
  process.exit(1);
});

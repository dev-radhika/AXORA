import cors from 'cors';
import helmet from 'helmet';
import { AppError, ERROR_CODES } from '../lib/errors.js';

export function createSecurityMiddleware(config) {
  const isProd = config.NODE_ENV === 'production';
  const allowIframePreview = !isProd || Boolean(process.env.GOOGLE_RUNTIME);

  const cspDirectives = {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    fontSrc: ["'self'", 'data:'],
    imgSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    connectSrc: ["'self'", config.APP_ORIGIN, 'ws:', 'wss:'],
    formAction: ["'self'"],
    frameAncestors: allowIframePreview ? ['*'] : ["'self'"],
  };

  return helmet({
    contentSecurityPolicy: {
      directives: cspDirectives,
    },
    frameguard: allowIframePreview ? false : { action: 'sameorigin' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

export function buildAllowedOrigins(config) {
  const origins = new Set();
  if (config.APP_ORIGIN) {
    origins.add(config.APP_ORIGIN);
  }
  if (config.APP_URL) {
    origins.add(config.APP_URL);
  }
  if (config.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://127.0.0.1:3000');
  }
  return origins;
}

export function createCorsMiddleware(config) {
  const allowedOrigins = buildAllowedOrigins(config);

  return cors({
    origin(origin, callback) {
      // Allow same-origin or non-browser requests with no Origin header
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(
        new AppError(403, ERROR_CODES.FORBIDDEN, 'Origin is not allowed by CORS policy.')
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-Current-Password',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });
}

import pino from 'pino';

export const REDACT_PATHS = Object.freeze([
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-current-password"]',
  'req.headers["x-matcher-key"]',
  'res.headers["set-cookie"]',
  'headers.authorization',
  'headers.cookie',
  'headers["x-current-password"]',
  'headers["x-matcher-key"]',
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'tokenHash',
  'cookie',
  'cookies',
  'authorization',
  'secret',
  'clientSecret',
  'apiKey',
  'text',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.tokenHash',
  '*.cookie',
  '*.cookies',
  '*.authorization',
  '*.secret',
  '*.clientSecret',
  '*.apiKey',
  '*.text',
  '*.*.password',
  '*.*.passwordHash',
  '*.*.token',
  '*.*.accessToken',
  '*.*.refreshToken',
  '*.*.cookie',
  '*.*.text',
]);

export function createLogger(options = {}) {
  const { level = process.env.LOG_LEVEL || 'info', destination } = options;

  const pinoConfig = {
    level,
    base: { service: 'axora-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [...REDACT_PATHS],
      censor: '[Redacted]',
    },
  };

  return destination ? pino(pinoConfig, destination) : pino(pinoConfig);
}

export const logger = createLogger();

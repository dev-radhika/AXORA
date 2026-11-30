import { z } from 'zod';

export class ConfigValidationError extends Error {
  constructor(missingOrInvalidVars) {
    super(`Invalid environment configuration: ${missingOrInvalidVars.join('; ')}`);
    this.name = 'ConfigValidationError';
    this.issues = missingOrInvalidVars;
  }
}

const booleanString = z.enum(['true', 'false']).transform((v) => v === 'true');

const base64Bytes32 = z
  .string()
  .min(1)
  .refine((val) => {
    try {
      const buf = Buffer.from(val, 'base64');
      return buf.length === 32 && buf.toString('base64') === val.trim();
    } catch {
      return false;
    }
  }, 'must be 32 random bytes encoded as base64');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z
    .string()
    .url()
    .refine((v) => !v.endsWith('/'), 'must not end with a trailing slash'),
  APP_URL: z.string().url().optional().or(z.literal('')),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

  MONGODB_URI: z
    .string()
    .min(1)
    .refine((v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'), 'must be a valid MongoDB URI'),

  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().regex(/^\d+[smhd]$/, 'must be a duration like 15m').default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  COOKIE_SECURE: booleanString.default('false'),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().url().optional().or(z.literal('')).default(''),
  OAUTH_COOKIE_SECRET: z.union([base64Bytes32, z.literal('')]).optional().default(''),

  MATCHER_URL: z
    .string()
    .url()
    .refine((v) => !v.endsWith('/'), 'must not end with a trailing slash')
    .default('http://localhost:5001'),
  MATCHER_API_KEY: z.string().min(32, 'must be at least 32 characters'),
  MATCHER_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),

  MAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
  RESEND_API_KEY: z.string().optional().default(''),
  MAIL_FROM: z.string().min(3).default('AXORA <no-reply@example.com>'),
  MAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(1000000).default(100),

  TERMS_VERSION: z.string().min(1).default('1.0'),
  PRIVACY_VERSION: z.string().min(1).default('1.0'),

  DELETION_LEDGER_URI: z.string().optional().default(''),
  DELETION_LEDGER_KEY: z.union([base64Bytes32, z.literal('')]).optional().default(''),

  SENTRY_DSN: z.string().url().optional().or(z.literal('')).default(''),
});

/**
 * Strictly validates environment configuration according to docs/.env.example.md §6.
 * Never includes secret values in error messages.
 */
export function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);
  const issues = [];

  if (!result.success) {
    for (const issue of result.error.issues) {
      const varName = issue.path.join('.') || 'ENV';
      issues.push(`${varName}: ${issue.message}`);
    }
    throw new ConfigValidationError(issues);
  }

  const cfg = result.data;

  if (cfg.MAIL_PROVIDER === 'resend' && !cfg.RESEND_API_KEY) {
    issues.push('RESEND_API_KEY: required when MAIL_PROVIDER is resend');
  }

  if (cfg.DELETION_LEDGER_URI && !cfg.DELETION_LEDGER_KEY) {
    issues.push('DELETION_LEDGER_KEY: required when DELETION_LEDGER_URI is set');
  }

  if (
    cfg.DELETION_LEDGER_URI &&
    !cfg.DELETION_LEDGER_URI.startsWith('mongodb://') &&
    !cfg.DELETION_LEDGER_URI.startsWith('mongodb+srv://')
  ) {
    issues.push('DELETION_LEDGER_URI: must be a valid MongoDB URI');
  }

  if (cfg.NODE_ENV === 'production') {
    if (cfg.COOKIE_SECURE !== true) {
      issues.push('COOKIE_SECURE: must be true in production');
    }
    if (!cfg.APP_ORIGIN.startsWith('https://')) {
      issues.push('APP_ORIGIN: must use https in production');
    }
    if (cfg.MAIL_PROVIDER === 'console') {
      issues.push('MAIL_PROVIDER: cannot be console in production');
    }
    if (!cfg.DELETION_LEDGER_URI) {
      issues.push('DELETION_LEDGER_URI: required in production');
    }
    if (!cfg.DELETION_LEDGER_KEY) {
      issues.push('DELETION_LEDGER_KEY: required in production');
    }
    if (!cfg.GOOGLE_CLIENT_ID || !cfg.GOOGLE_CLIENT_SECRET || !cfg.GOOGLE_REDIRECT_URI || !cfg.OAUTH_COOKIE_SECRET) {
      issues.push('GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_REDIRECT_URI/OAUTH_COOKIE_SECRET: required in production');
    }
  }

  if (issues.length > 0) {
    throw new ConfigValidationError(issues);
  }

  return Object.freeze(cfg);
}

/**
 * Inspects environment readiness for single-port dev preview without fabricating secrets.
 */
export function loadRuntimeConfig(rawEnv = process.env) {
  const strictRequired =
    rawEnv.NODE_ENV === 'production' || rawEnv.STRICT_ENV === 'true';

  if (strictRequired) {
    return { config: parseEnv(rawEnv), strict: true, missingIssues: [] };
  }

  try {
    return { config: parseEnv(rawEnv), strict: true, missingIssues: [] };
  } catch (err) {
    if (!(err instanceof ConfigValidationError)) {
      throw err;
    }

    const port = Number(rawEnv.PORT) || 3000;
    const rawOrigin = rawEnv.APP_ORIGIN || rawEnv.APP_URL || `http://localhost:${port}`;
    const appOrigin = rawOrigin.replace(/\/+$/, '');

    return {
      strict: false,
      missingIssues: err.issues,
      config: Object.freeze({
        NODE_ENV: rawEnv.NODE_ENV || 'development',
        PORT: port,
        APP_ORIGIN: appOrigin,
        APP_URL: (rawEnv.APP_URL || '').replace(/\/+$/, ''),
        LOG_LEVEL: rawEnv.LOG_LEVEL || 'info',
        TRUST_PROXY: Number(rawEnv.TRUST_PROXY) || 0,
        MONGODB_URI: rawEnv.MONGODB_URI || '',
        JWT_ACCESS_SECRET: rawEnv.JWT_ACCESS_SECRET || '',
        ACCESS_TOKEN_TTL: rawEnv.ACCESS_TOKEN_TTL || '15m',
        REFRESH_TOKEN_TTL_DAYS: Number(rawEnv.REFRESH_TOKEN_TTL_DAYS) || 14,
        COOKIE_SECURE: rawEnv.COOKIE_SECURE === 'true',
        GOOGLE_CLIENT_ID: rawEnv.GOOGLE_CLIENT_ID || '',
        GOOGLE_CLIENT_SECRET: rawEnv.GOOGLE_CLIENT_SECRET || '',
        GOOGLE_REDIRECT_URI: rawEnv.GOOGLE_REDIRECT_URI || '',
        OAUTH_COOKIE_SECRET: rawEnv.OAUTH_COOKIE_SECRET || '',
        MATCHER_URL: (rawEnv.MATCHER_URL || 'http://localhost:5001').replace(/\/+$/, ''),
        MATCHER_API_KEY: rawEnv.MATCHER_API_KEY || '',
        MATCHER_TIMEOUT_MS: Number(rawEnv.MATCHER_TIMEOUT_MS) || 5000,
        MAIL_PROVIDER: rawEnv.MAIL_PROVIDER || 'console',
        RESEND_API_KEY: rawEnv.RESEND_API_KEY || '',
        MAIL_FROM: rawEnv.MAIL_FROM || 'AXORA <no-reply@example.com>',
        MAIL_DAILY_LIMIT: Number(rawEnv.MAIL_DAILY_LIMIT) || 100,
        TERMS_VERSION: rawEnv.TERMS_VERSION || '1.0',
        PRIVACY_VERSION: rawEnv.PRIVACY_VERSION || '1.0',
        DELETION_LEDGER_URI: rawEnv.DELETION_LEDGER_URI || '',
        DELETION_LEDGER_KEY: rawEnv.DELETION_LEDGER_KEY || '',
        SENTRY_DSN: rawEnv.SENTRY_DSN || '',
      }),
    };
  }
}

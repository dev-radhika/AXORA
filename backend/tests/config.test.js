import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ConfigValidationError, parseEnv } from '../src/config/env.js';

function makeValidDevEnv(overrides = {}) {
  return {
    NODE_ENV: 'development',
    PORT: '4000',
    APP_ORIGIN: 'http://localhost:5173',
    LOG_LEVEL: 'info',
    TRUST_PROXY: '0',
    MONGODB_URI: 'mongodb://localhost:27017/axora?replicaSet=rs0',
    JWT_ACCESS_SECRET: 'a'.repeat(48),
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: '14',
    COOKIE_SECURE: 'false',
    MATCHER_URL: 'http://localhost:5001',
    MATCHER_API_KEY: 'b'.repeat(48),
    MATCHER_TIMEOUT_MS: '5000',
    MAIL_PROVIDER: 'console',
    MAIL_FROM: 'AXORA <no-reply@example.com>',
    MAIL_DAILY_LIMIT: '100',
    TERMS_VERSION: '1.0',
    PRIVACY_VERSION: '1.0',
    ...overrides,
  };
}

function makeValidProdEnv(overrides = {}) {
  const key32 = crypto.randomBytes(32).toString('base64');
  return makeValidDevEnv({
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://app.axora.example',
    TRUST_PROXY: '1',
    COOKIE_SECURE: 'true',
    GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'google-client-secret-value',
    GOOGLE_REDIRECT_URI: 'https://api.axora.example/api/v1/auth/google/callback',
    OAUTH_COOKIE_SECRET: key32,
    MAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 're_test_key_value',
    DELETION_LEDGER_URI: 'mongodb+srv://ledger.example.mongodb.net/ledger',
    DELETION_LEDGER_KEY: key32,
    ...overrides,
  });
}

describe('config/env startup validation (.env.example.md §6)', () => {
  it('accepts a valid development configuration', () => {
    const cfg = parseEnv(makeValidDevEnv());
    expect(cfg.PORT).toBe(4000);
    expect(cfg.COOKIE_SECURE).toBe(false);
    expect(cfg.MAIL_PROVIDER).toBe('console');
  });

  it('accepts a valid production configuration', () => {
    const cfg = parseEnv(makeValidProdEnv());
    expect(cfg.NODE_ENV).toBe('production');
    expect(cfg.COOKIE_SECURE).toBe(true);
  });

  it('refuses to start when required variables are missing', () => {
    expect(() => parseEnv({})).toThrow(ConfigValidationError);
  });

  it('refuses secrets shorter than 32 chars and never prints secret values', () => {
    const shortSecret = 'super-secret-short-value';
    let caught;
    try {
      parseEnv(makeValidDevEnv({ JWT_ACCESS_SECRET: shortSecret }));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConfigValidationError);
    expect(caught.message).toContain('JWT_ACCESS_SECRET');
    expect(caught.message).not.toContain(shortSecret);
  });

  it('refuses production when COOKIE_SECURE is false, APP_ORIGIN is http, MAIL_PROVIDER is console, or deletion ledger is missing', () => {
    let caught;
    try {
      parseEnv(
        makeValidProdEnv({
          COOKIE_SECURE: 'false',
          APP_ORIGIN: 'http://app.axora.example',
          MAIL_PROVIDER: 'console',
          DELETION_LEDGER_URI: '',
          DELETION_LEDGER_KEY: '',
        })
      );
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConfigValidationError);
    expect(caught.message).toContain('COOKIE_SECURE');
    expect(caught.message).toContain('APP_ORIGIN');
    expect(caught.message).toContain('MAIL_PROVIDER');
    expect(caught.message).toContain('DELETION_LEDGER_URI');
    expect(caught.message).toContain('DELETION_LEDGER_KEY');
  });

  it('requires RESEND_API_KEY when MAIL_PROVIDER is resend', () => {
    expect(() =>
      parseEnv(makeValidDevEnv({ MAIL_PROVIDER: 'resend', RESEND_API_KEY: '' }))
    ).toThrow(/RESEND_API_KEY/);
  });
});

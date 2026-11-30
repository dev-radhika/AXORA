import http from 'node:http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp, finalizeApp } from '../src/app.js';
import { createLogger } from '../src/lib/logger.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { validate } from '../src/middleware/validate.js';
import { createSocketServer } from '../src/realtime/socket.js';

const testConfig = Object.freeze({
  NODE_ENV: 'test',
  PORT: 4000,
  APP_ORIGIN: 'http://localhost:5173',
  APP_URL: '',
  LOG_LEVEL: 'silent',
  TRUST_PROXY: 0,
  TERMS_VERSION: '1.0',
  PRIVACY_VERSION: '1.0',
});

function buildTestApp(overrides = {}) {
  const app = createApp({
    config: testConfig,
    logger: createLogger({ level: 'silent' }),
    checkDb: overrides.checkDb || (async () => true),
    rateLimiter: overrides.rateLimiter,
    extraApiRoutes: overrides.extraApiRoutes,
  });
  return finalizeApp(app);
}

describe('Express foundation pipeline (T0.3)', () => {
  it('returns 200 on GET /api/v1/health with X-Request-Id and security headers', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-request-id']).toMatch(/^req_/);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('returns 200 on GET /api/v1/ready when database is reachable and 503 when not', async () => {
    const readyApp = buildTestApp({ checkDb: async () => true });
    const resOk = await request(readyApp).get('/api/v1/ready');
    expect(resOk.status).toBe(200);
    expect(resOk.body.data.status).toBe('ready');

    const unreadyApp = buildTestApp({ checkDb: async () => false });
    const resDown = await request(unreadyApp).get('/api/v1/ready');
    expect(resDown.status).toBe(503);
    expect(resDown.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(resDown.body.error.requestId).toMatch(/^req_/);
  });

  it('returns shared enums and policy versions from GET /api/v1/meta', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/meta');

    expect(res.status).toBe(200);
    expect(res.body.data.enums.domain).toContain('web');
    expect(res.body.data.policies).toEqual({
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
  });

  it('enforces CORS allow-list and rejects disallowed origins', async () => {
    const app = buildTestApp();

    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-G.5 rejects invalid input and unknown fields with 400 VALIDATION_ERROR and requestId', async () => {
    const schema = z.object({ title: z.string().min(3) }).strict();
    const app = buildTestApp({
      extraApiRoutes(router) {
        router.post('/probe-validate', validate({ body: schema }), (req, res) => {
          res.json({ data: req.body });
        });
      },
    });

    const resUnknown = await request(app)
      .post('/api/v1/probe-validate')
      .send({ title: 'Valid', role: 'admin' });
    expect(resUnknown.status).toBe(400);
    expect(resUnknown.body.error.code).toBe('VALIDATION_ERROR');
    expect(resUnknown.body.error.requestId).toMatch(/^req_/);
    expect(resUnknown.body.error.details.length).toBeGreaterThan(0);

    const resShort = await request(app)
      .post('/api/v1/probe-validate')
      .send({ title: 'ab' });
    expect(resShort.status).toBe(400);
    expect(resShort.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('AC-G.7 returns 429 RATE_LIMITED with Retry-After when limit is exceeded', async () => {
    const app = buildTestApp({
      rateLimiter: createRateLimiter({ windowMs: 60_000, limit: 2 }),
    });

    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    expect((await request(app).get('/api/v1/health')).status).toBe(200);

    const limited = await request(app).get('/api/v1/health');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(limited.body.error.requestId).toMatch(/^req_/);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });

  it('returns standard 404 NOT_FOUND for unknown routes', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toMatch(/^req_/);
  });

  it('Socket.IO rejects unauthenticated connections and accepts verified tokens', async () => {
    const app = buildTestApp();
    const server = http.createServer(app);
    const io = createSocketServer(server, {
      config: testConfig,
      logger: createLogger({ level: 'silent' }),
      verifyToken: async (token) => (token === 'valid-test-token' ? { id: 'u1' } : null),
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}`;

    try {
      const errMsg = await new Promise((resolve) => {
        const badClient = ioClient(url, { transports: ['websocket'] });
        badClient.on('connect_error', (err) => {
          badClient.disconnect();
          resolve(err.message);
        });
      });
      expect(errMsg).toBe('UNAUTHENTICATED');

      const connected = await new Promise((resolve, reject) => {
        const goodClient = ioClient(url, {
          auth: { token: 'valid-test-token' },
          transports: ['websocket'],
        });
        goodClient.on('connect', () => {
          goodClient.disconnect();
          resolve(true);
        });
        goodClient.on('connect_error', reject);
      });
      expect(connected).toBe(true);
    } finally {
      io.close();
      server.close();
    }
  });
});

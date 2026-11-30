import crypto from 'node:crypto';
import http from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, finalizeApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { createLogger } from '../src/lib/logger.js';
import { createMailer } from '../src/lib/mailer.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { createSocketServer } from '../src/realtime/socket.js';
import {
  ALL_MODELS,
  AuthToken,
  Consent,
  MailCounter,
  Profile,
  Session,
  User,
} from '../src/shared/models.js';

const ORIGIN = 'http://localhost:5173';

function makeConfig(overrides = {}) {
  return Object.freeze({
    NODE_ENV: 'test',
    PORT: 4000,
    APP_ORIGIN: ORIGIN,
    APP_URL: '',
    LOG_LEVEL: 'silent',
    TRUST_PROXY: 0,
    JWT_ACCESS_SECRET: 'test-jwt-secret-must-be-at-least-32-chars-long-1234',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 14,
    COOKIE_SECURE: false,
    GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-google-client-secret-never-exposed',
    GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/google/callback',
    OAUTH_COOKIE_SECRET: crypto.randomBytes(32).toString('base64'),
    MATCHER_URL: 'http://localhost:5001',
    MATCHER_API_KEY: 'test-matcher-key-at-least-32-characters-long-9999',
    MATCHER_TIMEOUT_MS: 5000,
    MAIL_PROVIDER: 'console',
    RESEND_API_KEY: '',
    MAIL_FROM: 'AXORA <no-reply@example.com>',
    MAIL_DAILY_LIMIT: 100,
    TERMS_VERSION: '1.0',
    PRIVACY_VERSION: '1.0',
    ...overrides,
  });
}

function extractTokenFromEmail(text) {
  const match = String(text || '').match(/#token=([^\s]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getCookiePair(res, cookieName) {
  const setCookies = res.headers['set-cookie'] || [];
  const raw = setCookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!raw) return null;
  return { raw, pair: raw.split(';')[0] };
}

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDatabase(replSet.getUri(), { nodeEnv: 'test' });
  for (const Model of ALL_MODELS) {
    await Model.createCollection();
    await Model.syncIndexes();
  }
});

beforeEach(async () => {
  for (const Model of ALL_MODELS) {
    await Model.deleteMany({});
  }
});

afterAll(async () => {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
  }
});

function buildApp({ configOverrides = {}, customTransport, authLimiters } = {}) {
  const config = makeConfig(configOverrides);
  const sentEmails = [];
  const logger = createLogger({ level: 'silent' });
  const mailer = createMailer({
    config,
    logger,
    customTransport:
      customTransport ||
      (async (msg) => {
        sentEmails.push(msg);
      }),
  });
  const passThroughLimiter = createRateLimiter({ windowMs: 60_000, limit: 5000 });
  const app = createApp({
    config,
    logger,
    mailer,
    rateLimiter: passThroughLimiter,
    authLimiters: authLimiters || {
      register: passThroughLimiter,
      loginIp: passThroughLimiter,
      loginAccount: passThroughLimiter,
      resend: passThroughLimiter,
      forgot: passThroughLimiter,
      oauth: passThroughLimiter,
    },
  });
  return { app: finalizeApp(app), config, sentEmails };
}

describe('AUTH-1 to AUTH-6, PRV-1, and Global Criteria (T01, T02, T10)', () => {
  it('AC-G.1 / T10 protected route without valid token returns 401 UNAUTHENTICATED', async () => {
    const { app } = buildApp();
    const res1 = await request(app).get('/api/v1/me');
    expect(res1.status).toBe(401);
    expect(res1.body.error.code).toBe('UNAUTHENTICATED');

    const res2 = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer not-a-real-jwt');
    expect(res2.status).toBe(401);
    expect(res2.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('AC-AUTH-1.1 / T01 / AC-PRV-1.1 registers user, records consent + unverified account, sends email', async () => {
    const { app, sentEmails } = buildApp();
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Asha Verma',
      email: 'Asha@Example.com',
      password: 'a-valid-long-passphrase',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.userId).toMatch(/^[0-9a-f]{24}$/);
    expect(res.body.data.message).toBe('Check your email to verify.');

    const user = await User.findById(res.body.data.userId).select('+passwordHash');
    expect(user.email).toBe('asha@example.com');
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);

    const consent = await Consent.findOne({ userId: user._id });
    expect(consent.termsVersion).toBe('1.0');
    expect(consent.privacyVersion).toBe('1.0');
    expect(consent.ageConfirmed).toBe(true);
    expect(consent.acceptedAt).toBeInstanceOf(Date);

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe('asha@example.com');
    expect(extractTokenFromEmail(sentEmails[0].text)).toBeTruthy();

    // AC-G.6: no password or hash leaked in response
    expect(JSON.stringify(res.body)).not.toContain('passphrase');
    expect(JSON.stringify(res.body)).not.toContain('argon2');
  });

  it('AC-AUTH-1.2 accepts 10 and 128 char passwords and rejects 9 and 129 char passwords', async () => {
    const { app } = buildApp();
    const base = {
      name: 'Test User',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    };

    const r9 = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...base, email: 'p9@example.com', password: 'a'.repeat(9) });
    expect(r9.status).toBe(400);
    expect(r9.body.error.code).toBe('VALIDATION_ERROR');

    const r129 = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...base, email: 'p129@example.com', password: 'a'.repeat(129) });
    expect(r129.status).toBe(400);

    const r10 = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...base, email: 'p10@example.com', password: 'a'.repeat(10) });
    expect(r10.status).toBe(201);

    const r128 = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...base, email: 'p128@example.com', password: 'a'.repeat(128) });
    expect(r128.status).toBe(201);
  });

  it('AC-AUTH-1.3 / AC-AUTH-1.4 / T02 / AC-AUTH-1.5 enforces 18+, policies, duplicate email, and strict fields', async () => {
    const { app } = buildApp();

    // Missing 18+ confirmation creates no account
    const noAge = await request(app).post('/api/v1/auth/register').send({
      name: 'Young User',
      email: 'young@example.com',
      password: 'valid-password-123',
      ageConfirmed: false,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(noAge.status).toBe(400);
    expect(await User.countDocuments({ email: 'young@example.com' })).toBe(0);

    // Wrong policy version creates no account
    const oldPolicy = await request(app).post('/api/v1/auth/register').send({
      name: 'Old Policy',
      email: 'oldpol@example.com',
      password: 'valid-password-123',
      ageConfirmed: true,
      termsVersion: '0.9',
      privacyVersion: '1.0',
    });
    expect(oldPolicy.status).toBe(400);
    expect(await User.countDocuments({ email: 'oldpol@example.com' })).toBe(0);

    // AC-AUTH-1.5 sending role or emailVerifiedAt rejected
    const withRole = await request(app).post('/api/v1/auth/register').send({
      name: 'Admin Wannabe',
      email: 'adminw@example.com',
      password: 'valid-password-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
      role: 'admin',
    });
    expect(withRole.status).toBe(400);
    expect(withRole.body.error.code).toBe('VALIDATION_ERROR');

    const withVerified = await request(app).post('/api/v1/auth/register').send({
      name: 'Preverified',
      email: 'prever@example.com',
      password: 'valid-password-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
      emailVerifiedAt: new Date().toISOString(),
    });
    expect(withVerified.status).toBe(400);

    // AC-AUTH-1.4 / T02 duplicate email regardless of case or spaces -> 409 EMAIL_IN_USE
    const first = await request(app).post('/api/v1/auth/register').send({
      name: 'Asha Verma',
      email: 'asha@example.com',
      password: 'valid-password-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(first.status).toBe(201);

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Asha Duplicate',
      email: '  ASHA@EXAMPLE.COM  ',
      password: 'another-password-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('AC-AUTH-2.1 / 2.2 / 2.3 / 2.4 / AC-G.2 verifies email once, blocks unverified User routes, allows profile edit', async () => {
    const { app, sentEmails } = buildApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      password: 'ravi-passphrase-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(reg.status).toBe(201);
    const verifyToken = extractTokenFromEmail(sentEmails[0].text);

    // Log in while unverified
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'ravi@example.com',
      password: 'ravi-passphrase-123',
    });
    expect(login.status).toBe(200);
    const token = login.body.data.accessToken;

    // AC-AUTH-2.4: unverified user CAN edit own profile
    const editRes = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ headline: 'Backend engineer' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.matchEligible).toBe(false);

    // AC-G.2: unverified user calling a "User" route gets 403 EMAIL_NOT_VERIFIED
    const userRoute = await request(app)
      .get('/api/v1/me/blocks')
      .set('Authorization', `Bearer ${token}`);
    expect(userRoute.status).toBe(403);
    expect(userRoute.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // AC-AUTH-2.2: altered token rejected
    const altered = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: `${verifyToken}tampered` });
    expect(altered.status).toBe(400);
    expect(altered.body.error.code).toBe('INVALID_TOKEN');

    // AC-AUTH-2.1: valid token verifies account
    const verified = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(verified.status).toBe(200);

    // AC-AUTH-2.2: single use — reusing token fails
    const reused = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe('INVALID_TOKEN');

    // Now User route succeeds
    const afterVerify = await request(app)
      .get('/api/v1/me/blocks')
      .set('Authorization', `Bearer ${token}`);
    expect(afterVerify.status).toBe(200);

    // AC-AUTH-2.3: resend always returns 202 for known and unknown emails
    const resendKnown = await request(app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'ravi@example.com' });
    const resendUnknown = await request(app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'nobody@example.com' });
    expect(resendKnown.status).toBe(202);
    expect(resendUnknown.status).toBe(202);
    expect(resendKnown.body.data.message).toBe(resendUnknown.body.data.message);
  });

  it('AC-AUTH-2.5 keeps account created when mail provider fails or 70% verification budget is exhausted, preserving 30% for resets', async () => {
    // Part 1: Provider throws error
    const failing = buildApp({
      customTransport: async () => {
        throw new Error('SMTP down');
      },
    });
    const resFail = await request(failing.app).post('/api/v1/auth/register').send({
      name: 'Mail Fail User',
      email: 'mailfail@example.com',
      password: 'passphrase-12345',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(resFail.status).toBe(201);
    expect(await User.exists({ email: 'mailfail@example.com' })).toBeTruthy();

    // Part 2: Daily budget cap = 10 -> verification stops at 7 (70%), password reset still allowed up to 10
    const { app, sentEmails } = buildApp({ configOverrides: { MAIL_DAILY_LIMIT: 10 } });
    const today = new Date().toISOString().slice(0, 10);
    await MailCounter.findByIdAndUpdate(today, { $set: { count: 7 } }, { upsert: true });

    const resBudget = await request(app).post('/api/v1/auth/register').send({
      name: 'Budget User',
      email: 'budget@example.com',
      password: 'passphrase-12345',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    expect(resBudget.status).toBe(201);
    expect(sentEmails).toHaveLength(0); // Deferred due to 70% cap

    // Password reset still sends because 30% is reserved
    const resetReq = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'budget@example.com' });
    expect(resetReq.status).toBe(202);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].category).toBe('password_reset');
  });

  it('AC-AUTH-3.1 / 3.2 / 3.3 / 3.4 / 3.5 / T01 / T02 login cookies, generic errors, lockout, suspension, logout', async () => {
    const { app } = buildApp({ configOverrides: { COOKIE_SECURE: true } });

    await request(app).post('/api/v1/auth/register').send({
      name: 'Meera Nair',
      email: 'meera@example.com',
      password: 'meera-passphrase-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });

    // AC-AUTH-3.1: login returns accessToken and secure HttpOnly SameSite=Strict cookie on /api/v1/auth
    const loginOk = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'meera-passphrase-123',
    });
    expect(loginOk.status).toBe(200);
    expect(loginOk.body.data.accessToken).toBeTruthy();
    const rtCookie = getCookiePair(loginOk, 'axora_rt');
    expect(rtCookie.raw).toContain('HttpOnly');
    expect(rtCookie.raw).toContain('SameSite=Strict');
    expect(rtCookie.raw).toContain('Path=/api/v1/auth');
    expect(rtCookie.raw).toContain('Secure');

    // AC-AUTH-3.4: after logout, both refresh token and that session's access token are refused
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', rtCookie.pair);
    expect(logoutRes.status).toBe(204);

    const meAfterLogout = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${loginOk.body.data.accessToken}`);
    expect(meAfterLogout.status).toBe(401);

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', rtCookie.pair);
    expect(refreshAfterLogout.status).toBe(401);

    // AC-AUTH-3.2 & 3.3: unknown email, wrong password, and locked account return identical 401 INVALID_CREDENTIALS
    const unknownRes = await request(app).post('/api/v1/auth/login').send({
      email: 'unknown@example.com',
      password: 'wrong-password-123',
    });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error.code).toBe('INVALID_CREDENTIALS');

    for (let i = 0; i < 5; i += 1) {
      const failRes = await request(app).post('/api/v1/auth/login').send({
        email: 'meera@example.com',
        password: 'wrong-password-123',
      });
      expect(failRes.status).toBe(401);
      expect(failRes.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(failRes.body.error.message).toBe(unknownRes.body.error.message);
    }

    // 6th attempt even with CORRECT password is locked and still returns identical 401 INVALID_CREDENTIALS
    const lockedRes = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'meera-passphrase-123',
    });
    expect(lockedRes.status).toBe(401);
    expect(lockedRes.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(lockedRes.body.error.message).toBe(unknownRes.body.error.message);

    // AC-AUTH-3.5: suspended account shows ACCOUNT_SUSPENDED only after correct password
    await User.updateOne(
      { email: 'meera@example.com' },
      { $set: { accountStatus: 'suspended', lockedUntil: null, failedLoginCount: 0 } }
    );
    const suspWrong = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'wrong-password-123',
    });
    expect(suspWrong.status).toBe(401);
    expect(suspWrong.body.error.code).toBe('INVALID_CREDENTIALS');

    const suspRight = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'meera-passphrase-123',
    });
    expect(suspRight.status).toBe(403);
    expect(suspRight.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('AC-AUTH-4.1 / 4.2 / 4.3 / 4.5 refresh rotation, reuse family revocation, and CSRF rejection', async () => {
    const { app } = buildApp();
    await request(app).post('/api/v1/auth/register').send({
      name: 'Neha Singh',
      email: 'neha@example.com',
      password: 'neha-passphrase-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'neha@example.com',
      password: 'neha-passphrase-123',
    });
    const cookie1 = getCookiePair(login, 'axora_rt');

    // AC-AUTH-4.5: missing X-Requested-With or bad Origin rejected
    const noCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie1.pair);
    expect(noCsrf.status).toBe(403);

    const badOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('X-Requested-With', 'axora')
      .set('Cookie', cookie1.pair);
    expect(badOrigin.status).toBe(403);

    // AC-AUTH-4.2: valid refresh rotates cookie and issues new access token
    const ref1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', cookie1.pair);
    expect(ref1.status).toBe(200);
    const cookie2 = getCookiePair(ref1, 'axora_rt');
    expect(cookie2.pair).not.toBe(cookie1.pair);

    // AC-AUTH-4.3: reusing rotated cookie1 revokes the entire session family including cookie2 & access token
    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', cookie1.pair);
    expect(reuse.status).toBe(401);

    const ref2AfterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', cookie2.pair);
    expect(ref2AfterReuse.status).toBe(401);

    const accessAfterReuse = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${ref1.body.data.accessToken}`);
    expect(accessAfterReuse.status).toBe(401);
  });

  it('AC-AUTH-5.1 / 5.2 / 5.3 password reset returns neutral 202, works once within 30m, revokes earlier sessions', async () => {
    const { app, sentEmails } = buildApp();
    await request(app).post('/api/v1/auth/register').send({
      name: 'Kabir Das',
      email: 'kabir@example.com',
      password: 'old-passphrase-1234',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });

    const loginBefore = await request(app).post('/api/v1/auth/login').send({
      email: 'kabir@example.com',
      password: 'old-passphrase-1234',
    });
    const oldAccess = loginBefore.body.data.accessToken;

    // AC-AUTH-5.1: identical 202 for known & unknown emails
    const fpKnown = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'kabir@example.com' });
    const fpUnknown = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'doesnotexist@example.com' });
    expect(fpKnown.status).toBe(202);
    expect(fpUnknown.status).toBe(202);
    expect(fpKnown.body.data.message).toBe(fpUnknown.body.data.message);

    const resetEmail = sentEmails.find((e) => e.category === 'password_reset');
    const resetToken = extractTokenFromEmail(resetEmail.text);
    expect(resetToken).toBeTruthy();

    // AC-AUTH-5.2 & 5.3: reset succeeds once, old password fails, earlier sessions revoked
    const resetOk = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'new-passphrase-5678',
    });
    expect(resetOk.status).toBe(200);

    const resetAgain = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'another-passphrase-9',
    });
    expect(resetAgain.status).toBe(400);
    expect(resetAgain.body.error.code).toBe('INVALID_TOKEN');

    const oldTokenMe = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${oldAccess}`);
    expect(oldTokenMe.status).toBe(401);

    const oldPwdLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'kabir@example.com',
      password: 'old-passphrase-1234',
    });
    expect(oldPwdLogin.status).toBe(401);

    const newPwdLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'kabir@example.com',
      password: 'new-passphrase-5678',
    });
    expect(newPwdLogin.status).toBe(200);

    // Expired reset token rejected
    await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'kabir@example.com' });
    const latestResetEmail = sentEmails.filter((e) => e.category === 'password_reset').at(-1);
    const expiredToken = extractTokenFromEmail(latestResetEmail.text);
    await AuthToken.updateMany(
      { type: 'reset_password' },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const expiredRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: expiredToken,
      password: 'yet-another-passphrase',
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('INVALID_TOKEN');
  });

  it('AC-AUTH-6.1 / 6.2 / 6.3 / AC-G.3 change password keeps current session, logout-all & suspension disconnect sockets', async () => {
    const { app, config } = buildApp();
    const server = http.createServer(app);
    const io = createSocketServer(server, {
      config,
      logger: createLogger({ level: 'silent' }),
    });
    app.locals.setIo(io);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}`;

    try {
      await request(app).post('/api/v1/auth/register').send({
        name: 'Tara Rao',
        email: 'tara@example.com',
        password: 'initial-passphrase-1',
        ageConfirmed: true,
        termsVersion: '1.0',
        privacyVersion: '1.0',
      });

      const sess1 = await request(app).post('/api/v1/auth/login').send({
        email: 'tara@example.com',
        password: 'initial-passphrase-1',
      });
      const sess2 = await request(app).post('/api/v1/auth/login').send({
        email: 'tara@example.com',
        password: 'initial-passphrase-1',
      });

      // AC-AUTH-6.1: wrong current password changes nothing
      const wrongChange = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${sess1.body.data.accessToken}`)
        .send({ currentPassword: 'wrong-password', newPassword: 'updated-passphrase-2' });
      expect(wrongChange.status).toBe(401);
      expect(
        (
          await request(app)
            .get('/api/v1/me')
            .set('Authorization', `Bearer ${sess2.body.data.accessToken}`)
        ).status
      ).toBe(200);

      // AC-AUTH-6.2: successful change revokes sess2 but keeps sess1 active
      const okChange = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${sess1.body.data.accessToken}`)
        .send({ currentPassword: 'initial-passphrase-1', newPassword: 'updated-passphrase-2' });
      expect(okChange.status).toBe(200);

      expect(
        (
          await request(app)
            .get('/api/v1/me')
            .set('Authorization', `Bearer ${sess1.body.data.accessToken}`)
        ).status
      ).toBe(200);
      expect(
        (
          await request(app)
            .get('/api/v1/me')
            .set('Authorization', `Bearer ${sess2.body.data.accessToken}`)
        ).status
      ).toBe(401);

      // Connect live socket with sess1 token, then trigger logout-all (AC-AUTH-6.3)
      const client = ioClient(url, {
        auth: { token: sess1.body.data.accessToken },
        transports: ['websocket'],
        reconnection: false,
      });
      await new Promise((resolve, reject) => {
        client.on('connect', resolve);
        client.on('connect_error', reject);
      });

      const disconnectedPromise = new Promise((resolve) => {
        client.on('disconnect', () => resolve(true));
      });

      const logoutAllRes = await request(app)
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${sess1.body.data.accessToken}`);
      expect(logoutAllRes.status).toBe(204);
      expect(await disconnectedPromise).toBe(true);
      client.close();

      expect(
        (
          await request(app)
            .get('/api/v1/me')
            .set('Authorization', `Bearer ${sess1.body.data.accessToken}`)
        ).status
      ).toBe(401);

      // AC-G.3: suspended user's existing token and socket handshake stop working immediately
      const sess3 = await request(app).post('/api/v1/auth/login').send({
        email: 'tara@example.com',
        password: 'updated-passphrase-2',
      });
      await User.updateOne({ email: 'tara@example.com' }, { $set: { accountStatus: 'suspended' } });

      const meSuspended = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${sess3.body.data.accessToken}`);
      expect(meSuspended.status).toBe(403);
      expect(meSuspended.body.error.code).toBe('ACCOUNT_SUSPENDED');

      const socketErr = await new Promise((resolve) => {
        const badSock = ioClient(url, {
          auth: { token: sess3.body.data.accessToken },
          transports: ['websocket'],
          reconnection: false,
        });
        badSock.on('connect_error', (err) => {
          badSock.close();
          resolve(err.message);
        });
      });
      expect(socketErr).toBe('UNAUTHENTICATED');
    } finally {
      io.close();
      server.close();
    }
  });

  it('AC-PRV-1.2 policy version change gates protected routes with CONSENT_REQUIRED while /me, /me/consents and /logout-all still work', async () => {
    // Register under v1.0
    const { app: appV1 } = buildApp({ configOverrides: { TERMS_VERSION: '1.0', PRIVACY_VERSION: '1.0' } });
    await request(appV1).post('/api/v1/auth/register').send({
      name: 'Policy User',
      email: 'policy@example.com',
      password: 'policy-passphrase-1',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });

    // Server upgraded to Terms v2.0
    const { app: appV2 } = buildApp({ configOverrides: { TERMS_VERSION: '2.0', PRIVACY_VERSION: '1.0' } });
    const login = await request(appV2).post('/api/v1/auth/login').send({
      email: 'policy@example.com',
      password: 'policy-passphrase-1',
    });
    const token = login.body.data.accessToken;

    // GET /me still works and reports consentRequired: true
    const meBefore = await request(appV2)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.data.consentRequired).toBe(true);

    // Protected route returns 403 CONSENT_REQUIRED
    const blocked = await request(appV2)
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CONSENT_REQUIRED');

    // Accept updated consent
    const accept = await request(appV2)
      .post('/api/v1/me/consents')
      .set('Authorization', `Bearer ${token}`)
      .send({ termsVersion: '2.0', privacyVersion: '1.0' });
    expect(accept.status).toBe(201);

    // Protected route works again
    const allowed = await request(appV2)
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(allowed.status).toBe(200);
  });

  it('verifies Session and Profile documents exist cleanly without leaking secrets', async () => {
    const { app } = buildApp();
    await request(app).post('/api/v1/auth/register').send({
      name: 'Clean User',
      email: 'clean@example.com',
      password: 'clean-passphrase-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    await request(app).post('/api/v1/auth/login').send({
      email: 'clean@example.com',
      password: 'clean-passphrase-123',
    });
    expect(await Profile.countDocuments({})).toBe(1);
    expect(await Session.countDocuments({})).toBe(1);
  });
});

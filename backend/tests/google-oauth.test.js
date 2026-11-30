import crypto from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, finalizeApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { createLogger } from '../src/lib/logger.js';
import { createMailer } from '../src/lib/mailer.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { computePkceChallenge, validateOidcClaims } from '../src/modules/auth/googleOAuth.js';
import { ALL_MODELS, Consent, Profile, Session, User } from '../src/shared/models.js';

const ORIGIN = 'http://localhost:5173';
const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_CLIENT_SECRET = 'test-google-client-secret-never-leaked';

function makeConfig() {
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
    GOOGLE_CLIENT_ID: TEST_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: TEST_CLIENT_SECRET,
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
  });
}

function getCookie(res, name) {
  const list = res.headers['set-cookie'] || [];
  const raw = list.find((c) => c.startsWith(`${name}=`));
  return raw ? { raw, pair: raw.split(';')[0] } : null;
}

function extractTokenFromEmail(text) {
  const match = String(text || '').match(/#token=([^\s]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Test-only mock Google OAuth adapter (mocking Google ONLY inside automated tests).
 * Enforces PKCE challenge matching and full OIDC claim validation via the real validateOidcClaims().
 */
function createMockGoogleAdapter(claimsByCode = {}) {
  const issuedParams = [];

  return {
    issuedParams,
    isConfigured: () => true,
    buildAuthorizationUrl({ state, nonce, codeVerifier }) {
      const codeChallenge = computePkceChallenge(codeVerifier);
      issuedParams.push({ state, nonce, codeVerifier, codeChallenge });
      const params = new URLSearchParams({
        client_id: TEST_CLIENT_ID,
        redirect_uri: 'http://localhost:4000/api/v1/auth/google/callback',
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    },
    async exchangeAndVerify({ code, codeVerifier, expectedNonce }) {
      const entry = claimsByCode[code];
      if (!entry) {
        throw new Error('Invalid authorization code');
      }
      if (entry.expectedChallenge) {
        if (computePkceChallenge(codeVerifier) !== entry.expectedChallenge) {
          throw new Error('PKCE verifier mismatch');
        }
      }
      const claims =
        typeof entry.buildClaims === 'function'
          ? entry.buildClaims({ nonce: expectedNonce })
          : entry.claims;
      return validateOidcClaims(claims, {
        expectedAudience: TEST_CLIENT_ID,
        expectedNonce,
      });
    },
  };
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

function buildGoogleTestApp(claimsByCode = {}) {
  const config = makeConfig();
  const sentEmails = [];
  const logger = createLogger({ level: 'silent' });
  const mailer = createMailer({
    config,
    logger,
    customTransport: async (msg) => {
      sentEmails.push(msg);
    },
  });
  const googleOAuth = createMockGoogleAdapter(claimsByCode);
  const passThrough = createRateLimiter({ windowMs: 60_000, limit: 5000 });
  const app = createApp({
    config,
    logger,
    mailer,
    googleOAuth,
    rateLimiter: passThrough,
    authLimiters: {
      register: passThrough,
      loginIp: passThrough,
      loginAccount: passThrough,
      resend: passThrough,
      forgot: passThrough,
      oauth: passThrough,
    },
  });
  return { app: finalizeApp(app), config, googleOAuth, sentEmails };
}

describe('AUTH-7: Continue with Google (server-side OAuth 2.0 + PKCE + OIDC)', () => {
  it('AC-AUTH-7.1 / 7.2 / 7.6 new Google user requires 18+ & consent before account creation, returning user logs in by sub, no tokens in URL', async () => {
    const claimsByCode = {
      code_new_user: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'google-sub-1001',
          email: 'asha.google@gmail.com',
          email_verified: true,
          name: 'Asha Google',
        }),
      },
      code_return_user: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'google-sub-1001',
          email: 'asha.google@gmail.com',
          email_verified: true,
          name: 'Asha Google',
        }),
      },
    };
    const { app, googleOAuth } = buildGoogleTestApp(claimsByCode);

    // Step 1: Start OAuth -> 302 to Google + encrypted axora_oauth cookie
    const start1 = await request(app).get('/api/v1/auth/google/start');
    expect(start1.status).toBe(302);
    expect(start1.headers.location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    expect(start1.headers.location).toContain('code_challenge_method=S256');
    expect(start1.headers.location).not.toContain(TEST_CLIENT_SECRET);

    const oauthCookie1 = getCookie(start1, 'axora_oauth');
    expect(oauthCookie1.raw).toContain('HttpOnly');
    expect(oauthCookie1.raw).toContain('SameSite=Lax');
    expect(oauthCookie1.raw).toContain('Path=/api/v1/auth/google');

    const { state: state1, codeChallenge: ch1 } = googleOAuth.issuedParams[0];
    claimsByCode.code_new_user.expectedChallenge = ch1;

    // Step 2: Callback -> redirects to /auth/google/complete, NO account created yet
    const cb1 = await request(app)
      .get(`/api/v1/auth/google/callback?code=code_new_user&state=${encodeURIComponent(state1)}`)
      .set('Cookie', oauthCookie1.pair);
    expect(cb1.status).toBe(302);
    expect(cb1.headers.location).toBe(`${ORIGIN}/auth/google/complete`);
    expect(cb1.headers.location).not.toContain('token');
    expect(cb1.headers.location).not.toContain(TEST_CLIENT_SECRET);
    expect(await User.countDocuments({})).toBe(0);

    const signupCookie = getCookie(cb1, 'axora_signup');
    expect(signupCookie).toBeTruthy();

    // Pending endpoint returns name & email
    const pendingRes = await request(app)
      .get('/api/v1/auth/google/pending')
      .set('Cookie', signupCookie.pair);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data).toEqual({
      name: 'Asha Google',
      email: 'asha.google@gmail.com',
    });

    // Completing without 18+ rejected
    const badComplete = await request(app)
      .post('/api/v1/auth/google/complete')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', signupCookie.pair)
      .send({ ageConfirmed: false, termsVersion: '1.0', privacyVersion: '1.0' });
    expect(badComplete.status).toBe(400);
    expect(await User.countDocuments({})).toBe(0);

    // Step 3: Complete with 18+ & policies -> 201 verified account + consent + refresh cookie
    const completeRes = await request(app)
      .post('/api/v1/auth/google/complete')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', signupCookie.pair)
      .send({ ageConfirmed: true, termsVersion: '1.0', privacyVersion: '1.0' });
    expect(completeRes.status).toBe(201);
    expect(completeRes.body.data.accessToken).toBeTruthy();
    expect(completeRes.body.data.user.emailVerified).toBe(true);
    expect(getCookie(completeRes, 'axora_rt')).toBeTruthy();

    const createdUser = await User.findOne({ email: 'asha.google@gmail.com' }).select('+googleId');
    expect(createdUser.googleId).toBe('google-sub-1001');
    expect(createdUser.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await Consent.countDocuments({ userId: createdUser._id })).toBe(1);

    // AC-AUTH-7.2: Returning Google user logs in to the exact same account via sub
    const start2 = await request(app).get('/api/v1/auth/google/start');
    const oauthCookie2 = getCookie(start2, 'axora_oauth');
    const { state: state2, codeChallenge: ch2 } = googleOAuth.issuedParams[1];
    claimsByCode.code_return_user.expectedChallenge = ch2;

    const cb2 = await request(app)
      .get(`/api/v1/auth/google/callback?code=code_return_user&state=${encodeURIComponent(state2)}`)
      .set('Cookie', oauthCookie2.pair);
    expect(cb2.status).toBe(302);
    expect(cb2.headers.location).toBe(`${ORIGIN}/auth/callback`);
    const returnRt = getCookie(cb2, 'axora_rt');
    expect(returnRt).toBeTruthy();

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', returnRt.pair);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.user.id).toBe(String(createdUser._id));
  });

  it('AC-AUTH-7.3 rejects missing/wrong state, wrong nonce, PKCE mismatch, wrong audience, and expired ID token', async () => {
    const claimsByCode = {
      code_wrong_nonce: {
        buildClaims: () => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce: 'totally-wrong-nonce',
          sub: 'sub-attack-1',
          email: 'attack1@gmail.com',
          email_verified: true,
        }),
      },
      code_wrong_aud: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: 'other-app.apps.googleusercontent.com',
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'sub-attack-2',
          email: 'attack2@gmail.com',
          email_verified: true,
        }),
      },
      code_expired: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) - 10,
          nonce,
          sub: 'sub-attack-3',
          email: 'attack3@gmail.com',
          email_verified: true,
        }),
      },
      code_pkce_mismatch: {
        expectedChallenge: 'different-challenge-than-verifier',
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'sub-attack-4',
          email: 'attack4@gmail.com',
          email_verified: true,
        }),
      },
    };
    const { app, googleOAuth } = buildGoogleTestApp(claimsByCode);

    // 1. Missing cookie / wrong state
    const start1 = await request(app).get('/api/v1/auth/google/start');
    const cookie1 = getCookie(start1, 'axora_oauth');
    const badState = await request(app)
      .get('/api/v1/auth/google/callback?code=code_wrong_nonce&state=forged-state')
      .set('Cookie', cookie1.pair);
    expect(badState.status).toBe(302);
    expect(badState.headers.location).toBe(`${ORIGIN}/login?error=google_failed`);
    expect(getCookie(badState, 'axora_rt')).toBeNull();

    // 2. Wrong nonce
    const state1 = googleOAuth.issuedParams[0].state;
    const badNonce = await request(app)
      .get(`/api/v1/auth/google/callback?code=code_wrong_nonce&state=${encodeURIComponent(state1)}`)
      .set('Cookie', cookie1.pair);
    expect(badNonce.headers.location).toBe(`${ORIGIN}/login?error=google_failed`);

    // 3. Wrong audience
    const start2 = await request(app).get('/api/v1/auth/google/start');
    const badAud = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_wrong_aud&state=${encodeURIComponent(googleOAuth.issuedParams[1].state)}`
      )
      .set('Cookie', getCookie(start2, 'axora_oauth').pair);
    expect(badAud.headers.location).toBe(`${ORIGIN}/login?error=google_failed`);

    // 4. Expired ID token
    const start3 = await request(app).get('/api/v1/auth/google/start');
    const expired = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_expired&state=${encodeURIComponent(googleOAuth.issuedParams[2].state)}`
      )
      .set('Cookie', getCookie(start3, 'axora_oauth').pair);
    expect(expired.headers.location).toBe(`${ORIGIN}/login?error=google_failed`);

    // 5. PKCE mismatch
    const start4 = await request(app).get('/api/v1/auth/google/start');
    const pkceFail = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_pkce_mismatch&state=${encodeURIComponent(googleOAuth.issuedParams[3].state)}`
      )
      .set('Cookie', getCookie(start4, 'axora_oauth').pair);
    expect(pkceFail.headers.location).toBe(`${ORIGIN}/login?error=google_failed`);

    expect(await User.countDocuments({})).toBe(0);
    expect(await Session.countDocuments({})).toBe(0);
  });

  it('AC-AUTH-7.4 never silently links or enters an existing verified email account', async () => {
    const claimsByCode = {
      code_verified_collision: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'google-sub-collision',
          email: 'verified@gmail.com',
          email_verified: true,
          name: 'Verified User',
        }),
      },
    };
    const { app, googleOAuth } = buildGoogleTestApp(claimsByCode);

    // Pre-create verified password account
    await User.create({
      name: 'Verified User',
      email: 'verified@gmail.com',
      emailVerifiedAt: new Date(),
    });

    const start = await request(app).get('/api/v1/auth/google/start');
    const state = googleOAuth.issuedParams[0].state;
    const cb = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_verified_collision&state=${encodeURIComponent(state)}`
      )
      .set('Cookie', getCookie(start, 'axora_oauth').pair);

    expect(cb.status).toBe(302);
    expect(cb.headers.location).toBe(`${ORIGIN}/login?error=account_exists`);
    expect(getCookie(cb, 'axora_rt')).toBeNull();
    const userAfter = await User.findOne({ email: 'verified@gmail.com' }).select('+googleId');
    expect(userAfter.googleId).toBeUndefined();
  });

  it('AC-AUTH-7.5 attacker unverified account gives zero access after authoritative Google sign-in OR password reset takeover', async () => {
    const claimsByCode = {
      code_gmail_owner: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'real-gmail-owner-sub',
          email: 'victim@gmail.com',
          email_verified: true,
          name: 'Real Owner',
        }),
      },
      code_non_authoritative: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'college-owner-sub',
          email: 'student@college.edu',
          email_verified: true,
          name: 'Student Owner',
          // No `hd` claim -> non-authoritative
        }),
      },
    };
    const { app, googleOAuth, sentEmails } = buildGoogleTestApp(claimsByCode);

    // Scenario A: Attacker pre-registers victim@gmail.com (unverified) and logs in
    await request(app).post('/api/v1/auth/register').send({
      name: 'Attacker Name',
      email: 'victim@gmail.com',
      password: 'attacker-password-123',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    const attackerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'victim@gmail.com',
      password: 'attacker-password-123',
    });
    const attackerToken = attackerLogin.body.data.accessToken;

    // Real Gmail owner signs in via Google -> unverified attacker account deleted
    const start1 = await request(app).get('/api/v1/auth/google/start');
    const cb1 = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_gmail_owner&state=${encodeURIComponent(googleOAuth.issuedParams[0].state)}`
      )
      .set('Cookie', getCookie(start1, 'axora_oauth').pair);
    expect(cb1.headers.location).toBe(`${ORIGIN}/auth/google/complete`);

    // Attacker's existing token is immediately invalid and attacker password fails
    expect(
      (await request(app).get('/api/v1/me').set('Authorization', `Bearer ${attackerToken}`)).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'victim@gmail.com', password: 'attacker-password-123' })
      ).status
    ).toBe(401);

    // Scenario B: Non-authoritative domain (college.edu without hd) -> redirects to account_exists,
    // real owner uses Forgot Password which verifies email, revokes attacker sessions, and clears attacker's profile edits!
    await request(app).post('/api/v1/auth/register').send({
      name: 'Attacker Student',
      email: 'student@college.edu',
      password: 'attacker-password-456',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    const attackerCollegeLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'student@college.edu',
      password: 'attacker-password-456',
    });
    await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${attackerCollegeLogin.body.data.accessToken}`)
      .send({ headline: 'Attacker spam headline', bio: 'Spam bio' });

    const start2 = await request(app).get('/api/v1/auth/google/start');
    const cb2 = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_non_authoritative&state=${encodeURIComponent(googleOAuth.issuedParams[1].state)}`
      )
      .set('Cookie', getCookie(start2, 'axora_oauth').pair);
    expect(cb2.headers.location).toBe(`${ORIGIN}/login?error=account_exists`);

    // Real owner resets password
    await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'student@college.edu' });
    const resetEmail = sentEmails.find((e) => e.category === 'password_reset');
    const resetToken = extractTokenFromEmail(resetEmail.text);
    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'real-owner-passphrase-789',
    });
    expect(resetRes.status).toBe(200);

    // Attacker token revoked; user now verified; attacker's pre-verification profile data wiped
    expect(
      (
        await request(app)
          .get('/api/v1/me')
          .set('Authorization', `Bearer ${attackerCollegeLogin.body.data.accessToken}`)
      ).status
    ).toBe(401);

    const ownerUser = await User.findOne({ email: 'student@college.edu' });
    expect(ownerUser.emailVerifiedAt).toBeInstanceOf(Date);
    const ownerProfile = await Profile.findOne({ userId: ownerUser._id });
    expect(ownerProfile.headline).toBe('');
    expect(ownerProfile.bio).toBe('');
  });

  it('AC-AUTH-7.7 handles cancelled consent and suspended Google accounts safely', async () => {
    const claimsByCode = {
      code_suspended: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'suspended-google-sub',
          email: 'suspended@gmail.com',
          email_verified: true,
        }),
      },
    };
    const { app, googleOAuth } = buildGoogleTestApp(claimsByCode);

    // Cancelled
    const start1 = await request(app).get('/api/v1/auth/google/start');
    const cancelled = await request(app)
      .get('/api/v1/auth/google/callback?error=access_denied')
      .set('Cookie', getCookie(start1, 'axora_oauth').pair);
    expect(cancelled.status).toBe(302);
    expect(cancelled.headers.location).toBe(`${ORIGIN}/login?error=google_cancelled`);

    // Suspended
    await User.create({
      name: 'Suspended User',
      email: 'suspended@gmail.com',
      googleId: 'suspended-google-sub',
      emailVerifiedAt: new Date(),
      accountStatus: 'suspended',
    });
    const start2 = await request(app).get('/api/v1/auth/google/start');
    const suspCb = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_suspended&state=${encodeURIComponent(googleOAuth.issuedParams[1].state)}`
      )
      .set('Cookie', getCookie(start2, 'axora_oauth').pair);
    expect(suspCb.status).toBe(302);
    expect(suspCb.headers.location).toBe(`${ORIGIN}/login?error=suspended`);
    expect(getCookie(suspCb, 'axora_rt')).toBeNull();
  });

  it('AC-AUTH-7.8 / 7.9 / 7.10 link requires password & live session, prevents duplicate link, Google-only gets PASSWORD_NOT_SET and can set password, deleted user can re-signup', async () => {
    const claimsByCode = {
      code_link_1: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'shared-google-sub-99',
          email: 'linkme@gmail.com',
          email_verified: true,
        }),
      },
      code_google_only: {
        buildClaims: ({ nonce }) => ({
          iss: 'https://accounts.google.com',
          aud: TEST_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce,
          sub: 'google-only-sub-77',
          email: 'googleonly@gmail.com',
          email_verified: true,
          name: 'Google Only',
        }),
      },
    };
    const { app, googleOAuth, sentEmails } = buildGoogleTestApp(claimsByCode);

    // User 1 registers with password
    await request(app).post('/api/v1/auth/register').send({
      name: 'User One',
      email: 'u1@example.com',
      password: 'user-one-passphrase',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    const login1 = await request(app).post('/api/v1/auth/login').send({
      email: 'u1@example.com',
      password: 'user-one-passphrase',
    });

    // Wrong password refused on link start
    const badPwdLink = await request(app)
      .post('/api/v1/auth/google/link/start')
      .set('Authorization', `Bearer ${login1.body.data.accessToken}`)
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .send({ password: 'wrong-password' });
    expect(badPwdLink.status).toBe(401);

    // Valid link start -> callback links Google
    const okLinkStart = await request(app)
      .post('/api/v1/auth/google/link/start')
      .set('Authorization', `Bearer ${login1.body.data.accessToken}`)
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .send({ password: 'user-one-passphrase' });
    expect(okLinkStart.status).toBe(200);
    expect(okLinkStart.body.data.url).toContain('accounts.google.com');
    const linkCookie1 = getCookie(okLinkStart, 'axora_oauth');
    const linkState1 = googleOAuth.issuedParams.at(-1).state;

    const linkCb1 = await request(app)
      .get(`/api/v1/auth/google/callback?code=code_link_1&state=${encodeURIComponent(linkState1)}`)
      .set('Cookie', linkCookie1.pair);
    expect(linkCb1.headers.location).toBe(`${ORIGIN}/settings?google=linked`);

    // User 2 tries linking the SAME Google account -> google_in_use
    await request(app).post('/api/v1/auth/register').send({
      name: 'User Two',
      email: 'u2@example.com',
      password: 'user-two-passphrase',
      ageConfirmed: true,
      termsVersion: '1.0',
      privacyVersion: '1.0',
    });
    const login2 = await request(app).post('/api/v1/auth/login').send({
      email: 'u2@example.com',
      password: 'user-two-passphrase',
    });
    const okLinkStart2 = await request(app)
      .post('/api/v1/auth/google/link/start')
      .set('Authorization', `Bearer ${login2.body.data.accessToken}`)
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .send({ password: 'user-two-passphrase' });
    const linkCb2 = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_link_1&state=${encodeURIComponent(googleOAuth.issuedParams.at(-1).state)}`
      )
      .set('Cookie', getCookie(okLinkStart2, 'axora_oauth').pair);
    expect(linkCb2.headers.location).toBe(`${ORIGIN}/settings?error=google_in_use`);

    // User 1 unlinks Google with password
    const unlinkOk = await request(app)
      .delete('/api/v1/auth/google/link')
      .set('Authorization', `Bearer ${login1.body.data.accessToken}`)
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .send({ password: 'user-one-passphrase' });
    expect(unlinkOk.status).toBe(204);

    // AC-AUTH-7.9: Google-only account gets 409 PASSWORD_NOT_SET on change-password & unlink, can set password via forgot-password
    const gStart = await request(app).get('/api/v1/auth/google/start');
    const gCb = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_google_only&state=${encodeURIComponent(googleOAuth.issuedParams.at(-1).state)}`
      )
      .set('Cookie', getCookie(gStart, 'axora_oauth').pair);
    const gComplete = await request(app)
      .post('/api/v1/auth/google/complete')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', getCookie(gCb, 'axora_signup').pair)
      .send({ ageConfirmed: true, termsVersion: '1.0', privacyVersion: '1.0' });
    const gAccess = gComplete.body.data.accessToken;

    const changeNoPwd = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${gAccess}`)
      .send({ currentPassword: 'anything', newPassword: 'new-passphrase-123' });
    expect(changeNoPwd.status).toBe(409);
    expect(changeNoPwd.body.error.code).toBe('PASSWORD_NOT_SET');

    const unlinkNoPwd = await request(app)
      .delete('/api/v1/auth/google/link')
      .set('Authorization', `Bearer ${gAccess}`)
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .send({ password: 'anything' });
    expect(unlinkNoPwd.status).toBe(409);
    expect(unlinkNoPwd.body.error.code).toBe('PASSWORD_NOT_SET');

    // Set password through Forgot password
    await request(app).post('/api/v1/auth/forgot-password').send({ email: 'googleonly@gmail.com' });
    const gResetToken = extractTokenFromEmail(sentEmails.at(-1).text);
    const gReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: gResetToken,
      password: 'now-has-password-123',
    });
    expect(gReset.status).toBe(200);

    const gPwdLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'googleonly@gmail.com',
      password: 'now-has-password-123',
    });
    expect(gPwdLogin.status).toBe(200);

    // AC-AUTH-7.10: After deletion (tombstoned with unset googleId & anonymized email), same Google account can sign up cleanly
    await User.updateOne(
      { email: 'googleonly@gmail.com' },
      {
        $set: {
          accountStatus: 'deleted',
          deletedAt: new Date(),
          name: 'Deleted user',
          email: `deleted+${Date.now()}@deleted.invalid`,
        },
        $unset: { googleId: '', passwordHash: '' },
      }
    );

    const reStart = await request(app).get('/api/v1/auth/google/start');
    const reCb = await request(app)
      .get(
        `/api/v1/auth/google/callback?code=code_google_only&state=${encodeURIComponent(googleOAuth.issuedParams.at(-1).state)}`
      )
      .set('Cookie', getCookie(reStart, 'axora_oauth').pair);
    expect(reCb.headers.location).toBe(`${ORIGIN}/auth/google/complete`);

    const reComplete = await request(app)
      .post('/api/v1/auth/google/complete')
      .set('Origin', ORIGIN)
      .set('X-Requested-With', 'axora')
      .set('Cookie', getCookie(reCb, 'axora_signup').pair)
      .send({ ageConfirmed: true, termsVersion: '1.0', privacyVersion: '1.0' });
    expect(reComplete.status).toBe(201);
  });
});

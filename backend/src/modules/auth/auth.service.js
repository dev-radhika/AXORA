import crypto from 'node:crypto';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import {
  decryptOAuthCookie,
  encryptOAuthCookie,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
} from '../../lib/tokens.js';
import { withTransaction } from '../../lib/transaction.js';
import { Profile } from '../profiles/profile.model.js';
import {
  recomputeMatchEligibility,
  resetProfileAfterUnverifiedTakeover,
} from '../profiles/profile.service.js';
import { User } from '../users/user.model.js';
import { AuthToken } from './authToken.model.js';
import { Consent } from './consent.model.js';
import { generatePkceVerifier, validateOidcClaims } from './googleOAuth.js';
import { Session } from './session.model.js';

export const REFRESH_COOKIE_NAME = 'axora_rt';
export const OAUTH_COOKIE_NAME = 'axora_oauth';
export const SIGNUP_COOKIE_NAME = 'axora_signup';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const ACCOUNT_LOCK_DURATION_MS = 15 * 60 * 1000;
const MAX_CONSECUTIVE_LOGIN_FAILURES = 5;
const OAUTH_COOKIE_TTL_SECONDS = 10 * 60;

// Constant-time fallback hash used when an email does not exist or has no password
let dummyHashPromise = null;
function getDummyPasswordHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('axora-dummy-timing-guard-passphrase');
  }
  return dummyHashPromise;
}

function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getRefreshCookieOptions(config) {
  const days = Number(config.REFRESH_TOKEN_TTL_DAYS) || 14;
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: Boolean(config.COOKIE_SECURE),
    path: '/api/v1/auth',
    maxAge: days * 24 * 60 * 60 * 1000,
  };
}

export function getClearRefreshCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: Boolean(config.COOKIE_SECURE),
    path: '/api/v1/auth',
  };
}

export function getOAuthCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(config.COOKIE_SECURE),
    path: '/api/v1/auth/google',
    maxAge: OAUTH_COOKIE_TTL_SECONDS * 1000,
  };
}

export function getClearOAuthCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(config.COOKIE_SECURE),
    path: '/api/v1/auth/google',
  };
}

function formatAuthUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    emailVerified: Boolean(user.emailVerifiedAt),
    role: user.role,
  };
}

function assertCurrentPolicyVersions({ termsVersion, privacyVersion }, config) {
  const details = [];
  if (termsVersion !== config.TERMS_VERSION) {
    details.push({ field: 'termsVersion', issue: 'Must match current Terms of Service version' });
  }
  if (privacyVersion !== config.PRIVACY_VERSION) {
    details.push({ field: 'privacyVersion', issue: 'Must match current Privacy Policy version' });
  }
  if (details.length > 0) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'You must accept the current Terms of Service and Privacy Policy.',
      details
    );
  }
}

function isGoogleAuthoritative(email, hd) {
  const normalized = String(email || '').trim().toLowerCase();
  return (
    normalized.endsWith('@gmail.com') ||
    normalized.endsWith('@googlemail.com') ||
    Boolean(hd && String(hd).trim().length > 0)
  );
}

async function createSessionForUser({ user, userAgent = '', config, session = null }) {
  const familyId = generateOpaqueToken(16);
  const rawRefreshToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawRefreshToken);
  const days = Number(config.REFRESH_TOKEN_TTL_DAYS) || 14;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const docs = await Session.create(
    [
      {
        userId: user._id,
        familyId,
        tokenHash,
        userAgent: String(userAgent || '').slice(0, 500),
        expiresAt,
      },
    ],
    session ? { session } : undefined
  );

  const { accessToken, expiresIn } = await signAccessToken(
    { userId: user._id, sid: familyId, role: user.role },
    config
  );

  return {
    sessionDoc: docs[0],
    rawRefreshToken,
    accessToken,
    expiresIn,
  };
}

export function createAuthService({ config, mailer, googleOAuth, getIo, logger }) {
  function disconnectUserSockets(userId) {
    try {
      const io = typeof getIo === 'function' ? getIo() : null;
      if (io) {
        io.in(`user:${String(userId)}`).disconnectSockets(true);
      }
    } catch (err) {
      logger?.warn({ err: { message: err?.message } }, 'Failed to disconnect user sockets');
    }
  }

  return {
    async register({ name, email, password, ageConfirmed, termsVersion, privacyVersion }) {
      assertCurrentPolicyVersions({ termsVersion, privacyVersion }, config);

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await User.exists({ email: normalizedEmail });
      if (existing) {
        throw new AppError(
          409,
          ERROR_CODES.EMAIL_IN_USE,
          'An account with this email already exists.'
        );
      }

      const passwordHash = await hashPassword(password);
      const rawVerifyToken = generateOpaqueToken(32);
      const verifyTokenHash = hashToken(rawVerifyToken);
      const verifyExpiresAt = new Date(Date.now() + VERIFY_TOKEN_TTL_MS);

      let createdUser;
      try {
        createdUser = await withTransaction(async (session) => {
          const [user] = await User.create(
            [
              {
                name,
                email: normalizedEmail,
                passwordHash,
                emailVerifiedAt: null,
                role: 'user',
                accountStatus: 'active',
              },
            ],
            { session }
          );

          await Profile.create([{ userId: user._id }], { session });

          await Consent.create(
            [
              {
                userId: user._id,
                termsVersion,
                privacyVersion,
                ageConfirmed: Boolean(ageConfirmed),
                acceptedAt: new Date(),
              },
            ],
            { session }
          );

          await AuthToken.create(
            [
              {
                userId: user._id,
                type: 'verify_email',
                tokenHash: verifyTokenHash,
                expiresAt: verifyExpiresAt,
              },
            ],
            { session }
          );

          return user;
        });
      } catch (err) {
        if (err?.code === 11000) {
          throw new AppError(
            409,
            ERROR_CODES.EMAIL_IN_USE,
            'An account with this email already exists.'
          );
        }
        throw err;
      }

      // Send email outside transaction so provider failure or 70% budget cap never rolls back account (AC-AUTH-2.5)
      let mailResult = { sent: false };
      try {
        mailResult = await mailer.sendVerificationEmail({
          to: createdUser.email,
          name: createdUser.name,
          rawToken: rawVerifyToken,
        });
      } catch (err) {
        logger?.error(
          { err: { name: err?.name, message: err?.message } },
          'Verification email send threw unexpectedly'
        );
      }

      const message = mailResult?.sent
        ? 'Check your email to verify.'
        : 'Account created, but we could not send the verification email right now. Please resend later.';

      return {
        userId: String(createdUser._id),
        message,
        emailSent: Boolean(mailResult?.sent),
      };
    },

    async verifyEmail({ token }) {
      const now = new Date();
      const tokenHash = hashToken(token);

      const authToken = await AuthToken.findOneAndUpdate(
        {
          tokenHash,
          type: 'verify_email',
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { returnDocument: 'after' }
      );

      if (!authToken) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_TOKEN,
          'This verification link is invalid or has expired.'
        );
      }

      const user = await User.findById(authToken.userId);
      if (!user || user.accountStatus === 'deleted') {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_TOKEN,
          'This verification link is invalid or has expired.'
        );
      }

      if (!user.emailVerifiedAt) {
        user.emailVerifiedAt = now;
        await user.save();
      }

      await recomputeMatchEligibility(user._id);

      return { message: 'Email verified.' };
    },

    async resendVerification({ email }) {
      const normalizedEmail = email.trim().toLowerCase();
      const user = await User.findOne({ email: normalizedEmail });

      if (user && user.accountStatus === 'active' && !user.emailVerifiedAt) {
        const rawVerifyToken = generateOpaqueToken(32);
        const verifyTokenHash = hashToken(rawVerifyToken);
        const now = new Date();

        await AuthToken.updateMany(
          { userId: user._id, type: 'verify_email', usedAt: null },
          { $set: { usedAt: now } }
        );

        await AuthToken.create({
          userId: user._id,
          type: 'verify_email',
          tokenHash: verifyTokenHash,
          expiresAt: new Date(now.getTime() + VERIFY_TOKEN_TTL_MS),
        });

        try {
          await mailer.sendVerificationEmail({
            to: user.email,
            name: user.name,
            rawToken: rawVerifyToken,
          });
        } catch (err) {
          logger?.error(
            { err: { name: err?.name, message: err?.message } },
            'Resend verification email failed'
          );
        }
      }

      return {
        message: 'If an unverified account exists for that email, a verification link has been sent.',
      };
    },

    async login({ email, password, userAgent = '' }) {
      const normalizedEmail = email.trim().toLowerCase();
      const now = new Date();

      const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash +googleId');

      if (!user || user.accountStatus === 'deleted' || !user.passwordHash) {
        await verifyPassword(await getDummyPasswordHash(), password);
        throw new AppError(
          401,
          ERROR_CODES.INVALID_CREDENTIALS,
          'Invalid email or password.'
        );
      }

      if (user.lockedUntil && user.lockedUntil > now) {
        await verifyPassword(await getDummyPasswordHash(), password);
        throw new AppError(
          401,
          ERROR_CODES.INVALID_CREDENTIALS,
          'Invalid email or password.'
        );
      }

      const validPassword = await verifyPassword(user.passwordHash, password);
      if (!validPassword) {
        const nextFailures = (user.failedLoginCount || 0) + 1;
        const updates = { failedLoginCount: nextFailures };
        if (nextFailures >= MAX_CONSECUTIVE_LOGIN_FAILURES) {
          updates.lockedUntil = new Date(now.getTime() + ACCOUNT_LOCK_DURATION_MS);
        }
        await User.updateOne({ _id: user._id }, { $set: updates });
        throw new AppError(
          401,
          ERROR_CODES.INVALID_CREDENTIALS,
          'Invalid email or password.'
        );
      }

      // Check suspension ONLY after confirming the correct password (AC-AUTH-3.5)
      if (user.accountStatus === 'suspended') {
        throw new AppError(
          403,
          ERROR_CODES.ACCOUNT_SUSPENDED,
          'Your account is suspended.'
        );
      }

      await Promise.all([
        User.updateOne(
          { _id: user._id },
          { $set: { failedLoginCount: 0, lockedUntil: null, lastActiveAt: now } }
        ),
        Profile.updateOne({ userId: user._id }, { $set: { lastActiveAt: now } }),
      ]);

      const { rawRefreshToken, accessToken, expiresIn } = await createSessionForUser({
        user,
        userAgent,
        config,
      });

      return {
        rawRefreshToken,
        accessToken,
        expiresIn,
        user: formatAuthUser(user),
      };
    },

    async refresh({ rawRefreshToken, userAgent = '' }) {
      if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      const now = new Date();
      const tokenHash = hashToken(rawRefreshToken);
      const existing = await Session.findOne({ tokenHash });

      if (!existing) {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      // Reuse detection (AC-AUTH-4.3): revoke the entire session family immediately
      if (existing.rotatedAt) {
        await Session.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: now } }
        );
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session revoked.');
      }

      if (existing.revokedAt || existing.expiresAt <= now) {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session expired.');
      }

      const user = await User.findById(existing.userId);
      if (!user || user.accountStatus === 'deleted') {
        await Session.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: now } }
        );
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      if (user.accountStatus === 'suspended') {
        await Session.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: now } }
        );
        throw new AppError(403, ERROR_CODES.ACCOUNT_SUSPENDED, 'Your account is suspended.');
      }

      // Conditional rotation to prevent concurrent duplicate rotation
      const rotated = await Session.findOneAndUpdate(
        {
          _id: existing._id,
          rotatedAt: null,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { rotatedAt: now } },
        { returnDocument: 'after' }
      );

      if (!rotated) {
        await Session.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: now } }
        );
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session revoked.');
      }

      const nextRawToken = generateOpaqueToken(32);
      const nextTokenHash = hashToken(nextRawToken);
      const days = Number(config.REFRESH_TOKEN_TTL_DAYS) || 14;
      const nextExpiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

      await Session.create({
        userId: user._id,
        familyId: existing.familyId,
        tokenHash: nextTokenHash,
        userAgent: String(userAgent || existing.userAgent || '').slice(0, 500),
        expiresAt: nextExpiresAt,
      });

      const { accessToken, expiresIn } = await signAccessToken(
        { userId: user._id, sid: existing.familyId, role: user.role },
        config
      );

      return {
        rawRefreshToken: nextRawToken,
        accessToken,
        expiresIn,
        user: formatAuthUser(user),
      };
    },

    async logout({ rawRefreshToken }) {
      if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
        return;
      }
      const tokenHash = hashToken(rawRefreshToken);
      const session = await Session.findOne({ tokenHash }).select('familyId').lean();
      if (session) {
        await Session.updateMany(
          { familyId: session.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );
      }
    },

    async logoutAll({ userId }) {
      const now = new Date();
      await Session.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: now } }
      );
      disconnectUserSockets(userId);
    },

    async forgotPassword({ email }) {
      const normalizedEmail = email.trim().toLowerCase();
      const user = await User.findOne({ email: normalizedEmail });

      if (user && user.accountStatus === 'active') {
        const rawResetToken = generateOpaqueToken(32);
        const tokenHash = hashToken(rawResetToken);
        const now = new Date();

        await AuthToken.updateMany(
          { userId: user._id, type: 'reset_password', usedAt: null },
          { $set: { usedAt: now } }
        );

        await AuthToken.create({
          userId: user._id,
          type: 'reset_password',
          tokenHash,
          expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
        });

        try {
          await mailer.sendPasswordResetEmail({
            to: user.email,
            name: user.name,
            rawToken: rawResetToken,
          });
        } catch (err) {
          logger?.error(
            { err: { name: err?.name, message: err?.message } },
            'Password reset email failed'
          );
        }
      }

      return {
        message: 'If an account exists for that email, a password reset link has been sent.',
      };
    },

    async resetPassword({ token, password }) {
      const now = new Date();
      const tokenHash = hashToken(token);

      const authToken = await AuthToken.findOneAndUpdate(
        {
          tokenHash,
          type: 'reset_password',
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { new: true }
      );

      if (!authToken) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_TOKEN,
          'This reset link is invalid or has expired.'
        );
      }

      const newPasswordHash = await hashPassword(password);

      await withTransaction(async (session) => {
        const user = await User.findById(authToken.userId).session(session);
        if (!user || user.accountStatus !== 'active') {
          throw new AppError(
            400,
            ERROR_CODES.INVALID_TOKEN,
            'This reset link is invalid or has expired.'
          );
        }

        const wasUnverified = !user.emailVerifiedAt;
        user.passwordHash = newPasswordHash;
        user.failedLoginCount = 0;
        user.lockedUntil = null;
        if (wasUnverified) {
          user.emailVerifiedAt = now;
        }
        await user.save({ session });

        if (wasUnverified) {
          await resetProfileAfterUnverifiedTakeover(user._id, session);
        }

        await Session.updateMany(
          { userId: user._id, revokedAt: null },
          { $set: { revokedAt: now } },
          { session }
        );

        await recomputeMatchEligibility(user._id, session);
      });

      disconnectUserSockets(authToken.userId);
      return { message: 'Password updated. You can now log in.' };
    },

    async changePassword({ userId, currentSid, currentPassword, newPassword }) {
      const user = await User.findById(userId).select('+passwordHash');
      if (!user || user.accountStatus !== 'active') {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      if (!user.passwordHash) {
        throw new AppError(
          409,
          ERROR_CODES.PASSWORD_NOT_SET,
          'Set a password through Forgot password before changing your password.'
        );
      }

      const matches = await verifyPassword(user.passwordHash, currentPassword);
      if (!matches) {
        throw new AppError(
          401,
          ERROR_CODES.INVALID_CREDENTIALS,
          'Current password is incorrect.'
        );
      }

      user.passwordHash = await hashPassword(newPassword);
      await user.save();

      // Revoke all other session families while keeping the current session active (AC-AUTH-6.2)
      await Session.updateMany(
        { userId: user._id, familyId: { $ne: currentSid }, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );

      return { message: 'Password changed.' };
    },

    async startGoogleLogin() {
      if (!googleOAuth.isConfigured()) {
        return {
          redirectUrl: `${config.APP_ORIGIN}/login?error=google_unavailable`,
          oauthCookie: null,
        };
      }

      const state = generateOpaqueToken(24);
      const nonce = generateOpaqueToken(24);
      const codeVerifier = generatePkceVerifier();

      const oauthCookie = await encryptOAuthCookie(
        { mode: 'login', state, nonce, codeVerifier },
        config,
        OAUTH_COOKIE_TTL_SECONDS
      );

      const redirectUrl = googleOAuth.buildAuthorizationUrl({
        state,
        nonce,
        codeVerifier,
      });

      return { redirectUrl, oauthCookie };
    },

    async startGoogleLink({ userId, currentSid, password }) {
      if (!googleOAuth.isConfigured()) {
        throw new AppError(
          503,
          ERROR_CODES.SERVICE_UNAVAILABLE,
          'Google sign-in is not configured on this server.'
        );
      }

      const user = await User.findById(userId).select('+passwordHash +googleId');
      if (!user || user.accountStatus !== 'active') {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      if (!user.passwordHash) {
        throw new AppError(
          409,
          ERROR_CODES.PASSWORD_NOT_SET,
          'Set a password through Forgot password first.'
        );
      }

      if (user.googleId) {
        throw new AppError(
          409,
          ERROR_CODES.ALREADY_EXISTS,
          'A Google account is already connected.'
        );
      }

      const validPassword = await verifyPassword(user.passwordHash, password);
      if (!validPassword) {
        throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Password is incorrect.');
      }

      const state = generateOpaqueToken(24);
      const nonce = generateOpaqueToken(24);
      const codeVerifier = generatePkceVerifier();

      const oauthCookie = await encryptOAuthCookie(
        { mode: 'link', userId: String(user._id), sid: currentSid, state, nonce, codeVerifier },
        config,
        OAUTH_COOKIE_TTL_SECONDS
      );

      const url = googleOAuth.buildAuthorizationUrl({
        state,
        nonce,
        codeVerifier,
      });

      return { url, oauthCookie };
    },

    async unlinkGoogle({ userId, password }) {
      const user = await User.findById(userId).select('+passwordHash +googleId');
      if (!user || user.accountStatus !== 'active') {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }

      if (!user.passwordHash) {
        throw new AppError(
          409,
          ERROR_CODES.PASSWORD_NOT_SET,
          'Set a password through Forgot password before disconnecting Google.'
        );
      }

      const validPassword = await verifyPassword(user.passwordHash, password);
      if (!validPassword) {
        throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Password is incorrect.');
      }

      if (user.googleId) {
        await User.updateOne({ _id: user._id }, { $unset: { googleId: '' } });
      }
    },

    async handleGoogleCallback({ query, oauthCookieValue, userAgent = '' }) {
      const appOrigin = config.APP_ORIGIN;
      const oauthState = await decryptOAuthCookie(oauthCookieValue, config);
      const isLinkMode = oauthState?.mode === 'link';
      const failureBase = isLinkMode ? `${appOrigin}/settings` : `${appOrigin}/login`;

      if (query.error === 'access_denied') {
        return { redirectUrl: `${failureBase}?error=google_cancelled` };
      }

      if (
        !oauthState ||
        typeof query.code !== 'string' ||
        !query.code.trim() ||
        typeof query.state !== 'string' ||
        !timingSafeEqualString(query.state, oauthState.state)
      ) {
        return { redirectUrl: `${failureBase}?error=google_failed` };
      }

      let oidcUser;
      try {
        const rawVerified = await googleOAuth.exchangeAndVerify({
          code: query.code,
          codeVerifier: oauthState.codeVerifier,
          expectedNonce: oauthState.nonce,
        });

        // Support either already-normalized claims or raw ID token claims returned by adapters
        if (rawVerified && typeof rawVerified.iss === 'string') {
          oidcUser = validateOidcClaims(rawVerified, {
            expectedAudience: config.GOOGLE_CLIENT_ID,
            expectedNonce: oauthState.nonce,
          });
        } else {
          oidcUser = rawVerified;
        }
      } catch (err) {
        logger?.warn(
          { err: { name: err?.name, message: err?.message } },
          'Google OAuth callback token exchange or verification failed'
        );
        return { redirectUrl: `${failureBase}?error=google_failed` };
      }

      if (!oidcUser?.sub || !oidcUser?.email || oidcUser.emailVerified !== true) {
        return { redirectUrl: `${failureBase}?error=google_email_unverified` };
      }

      const googleSub = oidcUser.sub;
      const normalizedEmail = oidcUser.email.trim().toLowerCase();
      const displayName = (oidcUser.name || normalizedEmail.split('@')[0] || 'AXORA User')
        .trim()
        .slice(0, 80);

      // ---- LINKING FLOW ----
      if (isLinkMode) {
        const now = new Date();
        const sessionValid = await Session.exists({
          userId: oauthState.userId,
          familyId: oauthState.sid,
          revokedAt: null,
          expiresAt: { $gt: now },
        });

        const linkingUser = sessionValid
          ? await User.findById(oauthState.userId).select('+googleId')
          : null;

        if (!linkingUser || linkingUser.accountStatus !== 'active') {
          return { redirectUrl: `${appOrigin}/login?error=google_failed` };
        }

        const existingOwner = await User.findOne({ googleId: googleSub }).select('_id').lean();
        if (existingOwner && String(existingOwner._id) !== String(linkingUser._id)) {
          return { redirectUrl: `${appOrigin}/settings?error=google_in_use` };
        }

        try {
          await User.updateOne({ _id: linkingUser._id }, { $set: { googleId: googleSub } });
        } catch (err) {
          if (err?.code === 11000) {
            return { redirectUrl: `${appOrigin}/settings?error=google_in_use` };
          }
          throw err;
        }

        return { redirectUrl: `${appOrigin}/settings?google=linked` };
      }

      // ---- LOGIN / SIGN-UP FLOW ----
      const existingByGoogle = await User.findOne({ googleId: googleSub }).select('+googleId');
      if (existingByGoogle && existingByGoogle.accountStatus !== 'deleted') {
        if (existingByGoogle.accountStatus === 'suspended') {
          return { redirectUrl: `${appOrigin}/login?error=suspended` };
        }

        const now = new Date();
        await Promise.all([
          User.updateOne({ _id: existingByGoogle._id }, { $set: { lastActiveAt: now } }),
          Profile.updateOne({ userId: existingByGoogle._id }, { $set: { lastActiveAt: now } }),
        ]);

        const { rawRefreshToken } = await createSessionForUser({
          user: existingByGoogle,
          userAgent,
          config,
        });

        return {
          redirectUrl: `${appOrigin}/auth/callback`,
          rawRefreshToken,
        };
      }

      const existingByEmail = await User.findOne({ email: normalizedEmail });
      if (existingByEmail && existingByEmail.accountStatus !== 'deleted') {
        // Never silently link to an existing verified account (AC-AUTH-7.4)
        if (existingByEmail.emailVerifiedAt) {
          return { redirectUrl: `${appOrigin}/login?error=account_exists` };
        }

        // Unverified account exists: if Google is authoritative, delete it and proceed to signup (AC-AUTH-7.5)
        if (isGoogleAuthoritative(normalizedEmail, oidcUser.hd)) {
          await withTransaction(async (session) => {
            await Session.deleteMany({ userId: existingByEmail._id }, { session });
            await AuthToken.deleteMany({ userId: existingByEmail._id }, { session });
            await Consent.deleteMany({ userId: existingByEmail._id }, { session });
            await Profile.deleteOne({ userId: existingByEmail._id }, { session });
            await User.deleteOne({ _id: existingByEmail._id }, { session });
          });
          disconnectUserSockets(existingByEmail._id);
        } else {
          return { redirectUrl: `${appOrigin}/login?error=account_exists` };
        }
      }

      // New Google user -> store pending signup in encrypted cookie and redirect to 18+/terms step
      const signupCookie = await encryptOAuthCookie(
        {
          sub: googleSub,
          email: normalizedEmail,
          name: displayName.length >= 2 ? displayName : `${displayName} user`,
        },
        config,
        OAUTH_COOKIE_TTL_SECONDS
      );

      return {
        redirectUrl: `${appOrigin}/auth/google/complete`,
        signupCookie,
      };
    },

    async getGooglePending({ signupCookieValue }) {
      const pending = await decryptOAuthCookie(signupCookieValue, config);
      if (!pending?.sub || !pending?.email) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_TOKEN,
          'Your Google sign-up session has expired. Please start again.'
        );
      }

      return {
        name: pending.name,
        email: pending.email,
      };
    },

    async completeGoogleSignup({
      signupCookieValue,
      ageConfirmed,
      termsVersion,
      privacyVersion,
      userAgent = '',
    }) {
      assertCurrentPolicyVersions({ termsVersion, privacyVersion }, config);

      const pending = await decryptOAuthCookie(signupCookieValue, config);
      if (!pending?.sub || !pending?.email) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_TOKEN,
          'Your Google sign-up session has expired. Please start again.'
        );
      }

      const now = new Date();
      let result;
      try {
        result = await withTransaction(async (session) => {
          const duplicate = await User.exists({
            $or: [{ email: pending.email }, { googleId: pending.sub }],
          }).session(session);
          if (duplicate) {
            throw new AppError(
              409,
              ERROR_CODES.EMAIL_IN_USE,
              'An account with this email already exists.'
            );
          }

          const [user] = await User.create(
            [
              {
                name: pending.name,
                email: pending.email,
                googleId: pending.sub,
                emailVerifiedAt: now,
                role: 'user',
                accountStatus: 'active',
                lastActiveAt: now,
              },
            ],
            { session }
          );

          await Profile.create([{ userId: user._id, lastActiveAt: now }], { session });

          await Consent.create(
            [
              {
                userId: user._id,
                termsVersion,
                privacyVersion,
                ageConfirmed: Boolean(ageConfirmed),
                acceptedAt: now,
              },
            ],
            { session }
          );

          const sessionBundle = await createSessionForUser({
            user,
            userAgent,
            config,
            session,
          });

          return {
            user,
            ...sessionBundle,
          };
        });
      } catch (err) {
        if (err?.code === 11000) {
          throw new AppError(
            409,
            ERROR_CODES.EMAIL_IN_USE,
            'An account with this email already exists.'
          );
        }
        throw err;
      }

      return {
        rawRefreshToken: result.rawRefreshToken,
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: formatAuthUser(result.user),
      };
    },
  };
}

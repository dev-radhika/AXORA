import { AppError, ERROR_CODES } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/tokens.js';
import { Consent } from '../modules/auth/consent.model.js';
import { Session } from '../modules/auth/session.model.js';
import { Profile } from '../modules/profiles/profile.model.js';
import { User } from '../modules/users/user.model.js';

const LAST_ACTIVE_THROTTLE_MS = 15 * 60 * 1000;

export async function authenticateAccessToken(rawToken, config) {
  const claims = await verifyAccessToken(rawToken, config);
  const user = await User.findById(claims.userId).select('+passwordHash +googleId');

  if (!user || user.accountStatus === 'deleted') {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
  }

  if (user.accountStatus === 'suspended') {
    throw new AppError(403, ERROR_CODES.ACCOUNT_SUSPENDED, 'Your account is suspended.');
  }

  const now = new Date();
  const activeSession = await Session.exists({
    userId: user._id,
    familyId: claims.sid,
    revokedAt: null,
    expiresAt: { $gt: now },
  });

  if (!activeSession) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session is no longer active.');
  }

  return { user, sid: claims.sid };
}

export function createAuthMiddleware({ config }) {
  return async function authenticate(req, _res, next) {
    try {
      const authHeader = req.get('Authorization') || '';
      if (!authHeader.startsWith('Bearer ')) {
        return next(
          new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.')
        );
      }

      const rawToken = authHeader.slice(7).trim();
      if (!rawToken) {
        return next(
          new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.')
        );
      }

      const { user, sid } = await authenticateAccessToken(rawToken, config);

      const latestConsent = await Consent.findOne({ userId: user._id })
        .sort({ acceptedAt: -1 })
        .lean();

      const consentRequired =
        !latestConsent ||
        !latestConsent.ageConfirmed ||
        latestConsent.termsVersion !== config.TERMS_VERSION ||
        latestConsent.privacyVersion !== config.PRIVACY_VERSION;

      const now = new Date();
      if (
        !user.lastActiveAt ||
        now.getTime() - user.lastActiveAt.getTime() >= LAST_ACTIVE_THROTTLE_MS
      ) {
        User.updateOne({ _id: user._id }, { $set: { lastActiveAt: now } }).catch(() => {});
        Profile.updateOne({ userId: user._id }, { $set: { lastActiveAt: now } }).catch(() => {});
      }

      req.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: Boolean(user.emailVerifiedAt),
        accountStatus: user.accountStatus,
        hasPassword: Boolean(user.passwordHash),
        googleLinked: Boolean(user.googleId),
        sid,
      };
      req.consentRequired = consentRequired;

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

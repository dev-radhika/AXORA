import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { Consent } from '../auth/consent.model.js';
import { Profile } from '../profiles/profile.model.js';
import { computeCompleteness } from '../profiles/profile.service.js';
import { User } from './user.model.js';

export async function getCurrentAccount(reqUser, consentRequired) {
  const profile = await Profile.findOne({ userId: reqUser.id }).lean();
  const { isComplete, missingFields } = computeCompleteness(profile);

  return {
    id: reqUser.id,
    name: reqUser.name,
    email: reqUser.email,
    role: reqUser.role,
    emailVerified: reqUser.emailVerified,
    accountStatus: reqUser.accountStatus,
    hasPassword: reqUser.hasPassword,
    googleLinked: reqUser.googleLinked,
    consentRequired: Boolean(consentRequired),
    isComplete,
    matchEligible: Boolean(profile?.matchEligible),
    missingFields,
  };
}

export async function updateCurrentUserName(userId, name) {
  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: { name } },
    { returnDocument: 'after', runValidators: true }
  ).select('_id name email role emailVerifiedAt accountStatus');

  if (!updated || updated.accountStatus === 'deleted') {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
  }

  return {
    id: String(updated._id),
    name: updated.name,
    email: updated.email,
    role: updated.role,
    emailVerified: Boolean(updated.emailVerifiedAt),
    accountStatus: updated.accountStatus,
  };
}

export async function recordPolicyConsent(userId, { termsVersion, privacyVersion }, config) {
  if (termsVersion !== config.TERMS_VERSION || privacyVersion !== config.PRIVACY_VERSION) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'You must accept the current Terms of Service and Privacy Policy versions.',
      [
        {
          field: 'termsVersion',
          issue: `Expected ${config.TERMS_VERSION}`,
        },
        {
          field: 'privacyVersion',
          issue: `Expected ${config.PRIVACY_VERSION}`,
        },
      ]
    );
  }

  const consent = await Consent.create({
    userId,
    termsVersion,
    privacyVersion,
    ageConfirmed: true,
    acceptedAt: new Date(),
  });

  return {
    termsVersion: consent.termsVersion,
    privacyVersion: consent.privacyVersion,
    ageConfirmed: consent.ageConfirmed,
    acceptedAt: consent.acceptedAt,
    consentRequired: false,
  };
}

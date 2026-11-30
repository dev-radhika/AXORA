import { AppError, ERROR_CODES } from '../lib/errors.js';

export function requireCurrentConsent(req, _res, next) {
  if (req.consentRequired) {
    return next(
      new AppError(
        403,
        ERROR_CODES.CONSENT_REQUIRED,
        'Accept the updated terms and privacy policy to continue.'
      )
    );
  }
  return next();
}

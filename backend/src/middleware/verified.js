import { AppError, ERROR_CODES } from '../lib/errors.js';

export function requireVerified(req, _res, next) {
  if (!req.user?.emailVerified) {
    return next(
      new AppError(
        403,
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        'Verify your email address to use this feature.'
      )
    );
  }
  return next();
}

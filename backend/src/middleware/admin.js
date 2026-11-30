import { AppError, ERROR_CODES } from '../lib/errors.js';

export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(
      new AppError(403, ERROR_CODES.FORBIDDEN, 'Administrator access is required.')
    );
  }
  return next();
}

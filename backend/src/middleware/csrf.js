import { AppError, ERROR_CODES } from '../lib/errors.js';
import { buildAllowedOrigins } from './security.js';

/**
 * Enforces allowed Origin and `X-Requested-With: axora` on cookie-authenticated write routes
 * (refresh, logout, Google complete/link/unlink) per docs/api_documentation.md §2 & AC-AUTH-4.5.
 */
export function createCsrfMiddleware(config) {
  const allowedOrigins = buildAllowedOrigins(config);

  return function requireCsrf(req, _res, next) {
    const requestedWith = req.get('X-Requested-With');
    if (requestedWith !== 'axora') {
      return next(
        new AppError(403, ERROR_CODES.FORBIDDEN, 'Missing or invalid CSRF header.')
      );
    }

    const origin = req.get('Origin');
    if (!origin || !allowedOrigins.has(origin)) {
      return next(
        new AppError(403, ERROR_CODES.FORBIDDEN, 'Origin is not allowed for this action.')
      );
    }

    return next();
  };
}

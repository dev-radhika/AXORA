export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_TOKEN: 'INVALID_TOKEN',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  FORBIDDEN: 'FORBIDDEN',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  REQUEST_COOLDOWN: 'REQUEST_COOLDOWN',
  INVITE_REQUIRED: 'INVITE_REQUIRED',
  EMAIL_IN_USE: 'EMAIL_IN_USE',
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  PROJECT_FULL: 'PROJECT_FULL',
  PROJECT_CLOSED: 'PROJECT_CLOSED',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  STALE_VERSION: 'STALE_VERSION',
  OWNS_ACTIVE_PROJECT: 'OWNS_ACTIVE_PROJECT',
  PASSWORD_NOT_SET: 'PASSWORD_NOT_SET',
  PROFILE_INCOMPLETE: 'PROFILE_INCOMPLETE',
  NOT_ELIGIBLE: 'NOT_ELIGIBLE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
});

export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export function formatErrorResponse(code, message, requestId, details = undefined) {
  const error = { code, message, requestId };
  if (details !== undefined) {
    error.details = details;
  }
  return { error };
}

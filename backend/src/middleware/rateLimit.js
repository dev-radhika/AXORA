import * as expressRateLimit from 'express-rate-limit';
import { ERROR_CODES, formatErrorResponse } from '../lib/errors.js';

const rateLimit = expressRateLimit.default || expressRateLimit.rateLimit;
const ipKeyGenerator = expressRateLimit.ipKeyGenerator;

function getIpKey(req) {
  const ip = req.ip || '127.0.0.1';
  return typeof ipKeyGenerator === 'function' ? ipKeyGenerator(ip) : ip;
}

export function createRateLimiter({
  windowMs,
  limit,
  keyGenerator,
  skipSuccessfulRequests = false,
  message = 'Too many requests. Try again later.',
}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator:
      keyGenerator ||
      ((req) => (req.user?.id ? `user:${req.user.id}` : `ip:${getIpKey(req)}`)),
    handler(req, res) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((req.rateLimit?.resetTime ? req.rateLimit.resetTime.getTime() - Date.now() : windowMs) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res
        .status(429)
        .json(
          formatErrorResponse(
            ERROR_CODES.RATE_LIMITED,
            message,
            req.requestId
          )
        );
    },
  });
}

// Starting rate limits from docs/api_documentation.md §1
export const globalRateLimiter = () =>
  createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
    message: 'Too many requests. Please wait a minute and try again.',
  });

export const registerRateLimiter = () =>
  createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 100,
    keyGenerator: (req) => `ip:${getIpKey(req)}`,
    message: 'Too many registration attempts from this address. Try again later.',
  });

export const loginIpRateLimiter = () =>
  createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `ip:${getIpKey(req)}`,
    message: 'Too many failed login attempts. Try again in 15 minutes.',
  });

export const loginAccountRateLimiter = () =>
  createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `ip:${getIpKey(req)}:email:${email}`;
    },
    message: 'Too many failed login attempts. Try again in 15 minutes.',
  });

export const authEmailRateLimiter = () =>
  createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : getIpKey(req);
      return `email:${email}`;
    },
    message: 'Too many email requests. Try again in an hour.',
  });

export const oauthRateLimiter = () =>
  createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    keyGenerator: (req) => `ip:${getIpKey(req)}`,
    message: 'Too many sign-in attempts. Try again in 15 minutes.',
  });

export const recommendationsRateLimiter = () =>
  createRateLimiter({
    windowMs: 60 * 1000,
    limit: 20,
    message: 'Too many recommendation requests. Try again in a minute.',
  });

export const teamActionRateLimiter = () =>
  createRateLimiter({
    windowMs: 24 * 60 * 60 * 1000,
    limit: 30,
    message: 'Daily limit reached for join requests and invitations.',
  });

export const chatRateLimiter = () =>
  createRateLimiter({
    windowMs: 10 * 1000,
    limit: 20,
    message: 'You are sending messages too quickly. Wait a few seconds.',
  });

export const reportRateLimiter = () =>
  createRateLimiter({
    windowMs: 24 * 60 * 60 * 1000,
    limit: 10,
    message: 'Daily report limit reached.',
  });

export const exportRateLimiter = () =>
  createRateLimiter({
    windowMs: 24 * 60 * 60 * 1000,
    limit: 3,
    keyGenerator: (req) => `export:${req.user?.id || getIpKey(req)}`,
    message: 'Daily data export limit reached. You can export your data up to 3 times per day.',
  });


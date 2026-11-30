import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import {
  authEmailRateLimiter,
  loginAccountRateLimiter,
  loginIpRateLimiter,
  oauthRateLimiter,
  registerRateLimiter,
} from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleCompleteSchema,
  loginSchema,
  passwordConfirmSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.schema.js';

export function createAuthRouter({ config, authService, authenticate, limiters = {} }) {
  const router = Router();
  const controller = createAuthController({ authService, config });
  const requireCsrf = createCsrfMiddleware(config);

  const registerLimit = limiters.register || registerRateLimiter();
  const loginIpLimit = limiters.loginIp || loginIpRateLimiter();
  const loginAccountLimit = limiters.loginAccount || loginAccountRateLimiter();
  const resendLimit = limiters.resend || authEmailRateLimiter();
  const forgotLimit = limiters.forgot || authEmailRateLimiter();
  const oauthLimit = limiters.oauth || oauthRateLimiter();

  router.post(
    '/auth/register',
    registerLimit,
    validate({ body: registerSchema }),
    controller.register
  );

  router.post(
    '/auth/verify-email',
    validate({ body: verifyEmailSchema }),
    controller.verifyEmail
  );

  router.post(
    '/auth/resend-verification',
    resendLimit,
    validate({ body: resendVerificationSchema }),
    controller.resendVerification
  );

  router.post(
    '/auth/login',
    loginIpLimit,
    loginAccountLimit,
    validate({ body: loginSchema }),
    controller.login
  );

  router.post('/auth/refresh', requireCsrf, controller.refresh);

  router.post('/auth/logout', requireCsrf, controller.logout);

  // Exempt from requireCurrentConsent per AC-PRV-1.2
  router.post('/auth/logout-all', authenticate, controller.logoutAll);

  router.post(
    '/auth/forgot-password',
    forgotLimit,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword
  );

  router.post(
    '/auth/reset-password',
    validate({ body: resetPasswordSchema }),
    controller.resetPassword
  );

  router.post(
    '/auth/change-password',
    authenticate,
    requireCurrentConsent,
    validate({ body: changePasswordSchema }),
    controller.changePassword
  );

  // Continue with Google (server-side OAuth 2.0 + PKCE + OIDC)
  router.get('/auth/google/start', oauthLimit, controller.googleStart);
  router.get('/auth/google/callback', oauthLimit, controller.googleCallback);
  router.get('/auth/google/pending', controller.googlePending);
  router.post(
    '/auth/google/complete',
    requireCsrf,
    validate({ body: googleCompleteSchema }),
    controller.googleComplete
  );
  router.post(
    '/auth/google/link/start',
    authenticate,
    requireCurrentConsent,
    requireCsrf,
    validate({ body: passwordConfirmSchema }),
    controller.googleLinkStart
  );
  router.delete(
    '/auth/google/link',
    authenticate,
    requireCurrentConsent,
    requireCsrf,
    validate({ body: passwordConfirmSchema }),
    controller.googleUnlink
  );

  return router;
}

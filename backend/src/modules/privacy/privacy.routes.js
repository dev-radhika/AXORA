import { Router } from 'express';
import { exportRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { createPrivacyController } from './privacy.controller.js';
import { deleteAccountSchema } from './privacy.schema.js';

export function createPrivacyRouter({
  config,
  authenticate,
  getIo,
  logger,
  exportLimiter,
  ledgerAdapter,
}) {
  const router = Router();
  const controller = createPrivacyController({
    config,
    getIo,
    logger,
    ledgerAdapter,
  });

  // Exempt from requireCurrentConsent per AC-PRV-1.2
  router.get(
    '/me/export',
    authenticate,
    exportLimiter || exportRateLimiter(),
    controller.exportData
  );

  router.delete(
    '/me',
    authenticate,
    validate({ body: deleteAccountSchema }),
    controller.deleteAccount
  );

  return router;
}

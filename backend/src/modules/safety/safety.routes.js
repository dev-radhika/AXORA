import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { reportRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createSafetyController } from './safety.controller.js';
import { createReportSchema, userIdParamSchema } from './safety.schema.js';

export function createSafetyRouter({ authenticate, reportLimiter }) {
  const router = Router();
  const controller = createSafetyController();

  router.get(
    '/me/blocks',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    controller.listBlocks
  );

  router.put(
    '/users/:userId/block',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: userIdParamSchema }),
    controller.block
  );

  router.delete(
    '/users/:userId/block',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: userIdParamSchema }),
    controller.unblock
  );

  // skill_request allowed for unverified Auth users per AC-PRO-2.5; other types checked in controller
  router.post(
    '/reports',
    authenticate,
    requireCurrentConsent,
    reportLimiter || reportRateLimiter(),
    validate({ body: createReportSchema }),
    controller.createReport
  );

  return router;
}

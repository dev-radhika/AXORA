import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createReviewController } from './review.controller.js';
import { createReviewSchema, projectIdParamSchema } from './review.schema.js';

export function createReviewRouter({ authenticate, getIo }) {
  const router = Router();
  const controller = createReviewController({ getIo });

  router.get(
    '/projects/:projectId/reviews/eligible',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema }),
    controller.listEligible
  );

  router.post(
    '/projects/:projectId/reviews',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, body: createReviewSchema }),
    controller.create
  );

  return router;
}

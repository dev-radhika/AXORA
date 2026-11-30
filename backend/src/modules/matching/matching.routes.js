import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { recommendationsRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createMatchingController } from './matching.controller.js';
import {
  recommendationsParamSchema,
  recommendationsQuerySchema,
} from './matching.schema.js';

/**
 * Mount BEFORE createProjectRouter so GET /projects/recommended matches before GET /projects/:projectId.
 */
export function createMatchingRouter({
  authenticate,
  matchingService,
  recommendationsLimiter,
}) {
  const router = Router();
  const controller = createMatchingController({ matchingService });
  const limiter = recommendationsLimiter || recommendationsRateLimiter();

  router.get(
    '/projects/recommended',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    limiter,
    validate({ query: recommendationsQuerySchema }),
    controller.getRecommendedProjects
  );

  router.get(
    '/projects/:projectId/recommendations',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    limiter,
    validate({ params: recommendationsParamSchema, query: recommendationsQuerySchema }),
    controller.getProjectRecommendations
  );

  return router;
}

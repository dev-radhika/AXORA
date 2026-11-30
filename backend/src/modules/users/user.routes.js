import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { updateProfileSchema } from '../profiles/profile.schema.js';
import { createUserController } from './user.controller.js';
import {
  acceptConsentSchema,
  paginationQuerySchema,
  patchMeSchema,
  userIdParamSchema,
} from './user.schema.js';

export function createUserRouter({ config, authenticate }) {
  const router = Router();
  const controller = createUserController({ config });

  // Exempt from requireCurrentConsent per AC-PRV-1.2 (viewing account & accepting consent always work)
  router.get('/me', authenticate, controller.getMe);

  router.post(
    '/me/consents',
    authenticate,
    validate({ body: acceptConsentSchema }),
    controller.acceptConsent
  );

  router.patch(
    '/me',
    authenticate,
    requireCurrentConsent,
    validate({ body: patchMeSchema }),
    controller.patchMe
  );

  // Auth access (unverified users can view & edit their profile per AC-AUTH-2.4)
  router.get('/me/profile', authenticate, requireCurrentConsent, controller.getMyProfile);

  router.put(
    '/me/profile',
    authenticate,
    requireCurrentConsent,
    validate({ body: updateProfileSchema }),
    controller.putMyProfile
  );

  // Public profile & reviews require verified User access
  router.get(
    '/users/:userId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: userIdParamSchema }),
    controller.getPublicProfile
  );

  router.get(
    '/users/:userId/reviews',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: userIdParamSchema, query: paginationQuerySchema }),
    controller.getPublicReviews
  );

  return router;
}

import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { createSkillController } from './skill.controller.js';
import { searchSkillsQuerySchema } from './skill.schema.js';

export function createSkillRouter({ authenticate }) {
  const router = Router();
  const controller = createSkillController();

  // Auth access (verified or unverified) so users can build profiles before verifying email
  router.get(
    '/skills',
    authenticate,
    requireCurrentConsent,
    validate({ query: searchSkillsQuerySchema }),
    controller.search
  );

  return router;
}

import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createProjectController } from './project.controller.js';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  myProjectsQuerySchema,
  projectIdParamSchema,
  projectStatusSchema,
  updateProjectSchema,
} from './project.schema.js';

export function createProjectRouter({ authenticate, getIo }) {
  const router = Router();
  const controller = createProjectController({ getIo });

  router.get(
    '/me/projects',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ query: myProjectsQuerySchema }),
    controller.listMine
  );

  router.post(
    '/projects',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ body: createProjectSchema }),
    controller.create
  );

  router.get(
    '/projects',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ query: listProjectsQuerySchema }),
    controller.list
  );

  router.get(
    '/projects/:projectId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema }),
    controller.getById
  );

  router.patch(
    '/projects/:projectId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, body: updateProjectSchema }),
    controller.update
  );

  router.post(
    '/projects/:projectId/status',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, body: projectStatusSchema }),
    controller.changeStatus
  );

  return router;
}

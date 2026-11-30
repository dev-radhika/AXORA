import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createTaskController } from './task.controller.js';
import {
  createTaskSchema,
  deleteTaskQuerySchema,
  moveTaskSchema,
  projectIdParamSchema,
  taskIdParamSchema,
  updateTaskSchema,
} from './task.schema.js';

export function createTaskRouter({ authenticate, getIo }) {
  const router = Router();
  const controller = createTaskController({ getIo });

  router.get(
    '/projects/:projectId/tasks',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema }),
    controller.list
  );

  router.post(
    '/projects/:projectId/tasks',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, body: createTaskSchema }),
    controller.create
  );

  router.patch(
    '/tasks/:taskId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: taskIdParamSchema, body: updateTaskSchema }),
    controller.update
  );

  router.post(
    '/tasks/:taskId/move',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: taskIdParamSchema, body: moveTaskSchema }),
    controller.move
  );

  router.delete(
    '/tasks/:taskId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: taskIdParamSchema, query: deleteTaskQuerySchema }),
    controller.remove
  );

  return router;
}

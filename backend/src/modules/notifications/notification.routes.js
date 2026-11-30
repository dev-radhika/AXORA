import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { createNotificationController } from './notification.controller.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from './notification.schema.js';

export function createNotificationRouter({ authenticate }) {
  const router = Router();
  const controller = createNotificationController();

  router.get(
    '/notifications',
    authenticate,
    requireCurrentConsent,
    validate({ query: listNotificationsQuerySchema }),
    controller.list
  );

  router.post(
    '/notifications/read-all',
    authenticate,
    requireCurrentConsent,
    controller.markAllRead
  );

  router.post(
    '/notifications/:id/read',
    authenticate,
    requireCurrentConsent,
    validate({ params: notificationIdParamSchema }),
    controller.markRead
  );

  return router;
}

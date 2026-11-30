import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { chatRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createChatController } from './chat.controller.js';
import {
  listMessagesQuerySchema,
  messageIdParamSchema,
  projectIdParamSchema,
  sendMessageSchema,
} from './chat.schema.js';

export function createChatRouter({ authenticate, getIo, chatLimiter }) {
  const router = Router();
  const controller = createChatController({ getIo });

  router.get(
    '/projects/:projectId/messages',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, query: listMessagesQuerySchema }),
    controller.list
  );

  router.post(
    '/projects/:projectId/messages',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    chatLimiter || chatRateLimiter(),
    validate({ params: projectIdParamSchema, body: sendMessageSchema }),
    controller.send
  );

  router.delete(
    '/messages/:messageId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: messageIdParamSchema }),
    controller.remove
  );

  return router;
}

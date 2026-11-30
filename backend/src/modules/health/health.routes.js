import { Router } from 'express';
import { createHealthController } from './health.controller.js';

export function createHealthRouter({ checkDb } = {}) {
  const router = Router();
  const controller = createHealthController({ checkDb });

  router.get('/health', controller.health);
  router.get('/ready', controller.ready);

  return router;
}

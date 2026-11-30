import { Router } from 'express';
import { createMetaController } from './meta.controller.js';

export function createMetaRouter({ config }) {
  const router = Router();
  const controller = createMetaController({ config });

  router.get('/meta', controller.getMeta);

  return router;
}

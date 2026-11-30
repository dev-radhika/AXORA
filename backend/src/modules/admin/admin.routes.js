import { Router } from 'express';
import { requireAdmin } from '../../middleware/admin.js';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createAdminController } from './admin.controller.js';
import {
  contentParamsSchema,
  createSkillSchema,
  listAdminSkillsQuerySchema,
  listAuditLogsQuerySchema,
  listReportsQuerySchema,
  listUsersQuerySchema,
  moderationNoteSchema,
  reportIdParamSchema,
  resolveReportSchema,
  skillIdParamSchema,
  suspendUserSchema,
  updateSkillSchema,
  userIdParamSchema,
} from './admin.schema.js';

export function createAdminRouter({ authenticate, getIo }) {
  const router = Router();
  const controller = createAdminController({ getIo });

  router.use('/admin', authenticate, requireCurrentConsent, requireVerified, requireAdmin);

  router.get(
    '/admin/reports',
    validate({ query: listReportsQuerySchema }),
    controller.listReports
  );

  router.get(
    '/admin/reports/:reportId',
    validate({ params: reportIdParamSchema }),
    controller.getReport
  );

  router.post(
    '/admin/reports/:reportId/resolve',
    validate({ params: reportIdParamSchema, body: resolveReportSchema }),
    controller.resolveReport
  );

  router.get(
    '/admin/users',
    validate({ query: listUsersQuerySchema }),
    controller.listUsers
  );

  router.post(
    '/admin/users/:userId/suspend',
    validate({ params: userIdParamSchema, body: suspendUserSchema }),
    controller.suspendUser
  );

  router.post(
    '/admin/users/:userId/unsuspend',
    validate({ params: userIdParamSchema, body: moderationNoteSchema }),
    controller.unsuspendUser
  );

  router.post(
    '/admin/content/:type/:id/hide',
    validate({ params: contentParamsSchema, body: moderationNoteSchema }),
    controller.hideContent
  );

  router.post(
    '/admin/content/:type/:id/unhide',
    validate({ params: contentParamsSchema, body: moderationNoteSchema }),
    controller.unhideContent
  );

  router.get(
    '/admin/skills',
    validate({ query: listAdminSkillsQuerySchema }),
    controller.listSkills
  );

  router.post(
    '/admin/skills',
    validate({ body: createSkillSchema }),
    controller.createSkill
  );

  router.patch(
    '/admin/skills/:skillId',
    validate({ params: skillIdParamSchema, body: updateSkillSchema }),
    controller.updateSkill
  );

  router.get(
    '/admin/audit-logs',
    validate({ query: listAuditLogsQuerySchema }),
    controller.listAuditLogs
  );

  return router;
}

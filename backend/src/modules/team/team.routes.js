import { Router } from 'express';
import { requireCurrentConsent } from '../../middleware/consent.js';
import { teamActionRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { requireVerified } from '../../middleware/verified.js';
import { createTeamController } from './team.controller.js';
import {
  invitationBodySchema,
  joinRequestBodySchema,
  membershipIdParamSchema,
  myRequestsQuerySchema,
  projectIdParamSchema,
  projectRequestsQuerySchema,
  removeMemberParamSchema,
} from './team.schema.js';

export function createTeamRouter({ authenticate, getIo, teamLimiter }) {
  const router = Router();
  const controller = createTeamController({ getIo });
  const actionLimiter = teamLimiter || teamActionRateLimiter();

  router.get(
    '/me/requests',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ query: myRequestsQuerySchema }),
    controller.listMyRequests
  );

  router.post(
    '/projects/:projectId/join-requests',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    actionLimiter,
    validate({ params: projectIdParamSchema, body: joinRequestBodySchema }),
    controller.sendJoinRequest
  );

  router.post(
    '/projects/:projectId/invitations',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    actionLimiter,
    validate({ params: projectIdParamSchema, body: invitationBodySchema }),
    controller.sendInvitation
  );

  router.get(
    '/projects/:projectId/requests',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema, query: projectRequestsQuerySchema }),
    controller.listProjectRequests
  );

  router.get(
    '/projects/:projectId/members',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema }),
    controller.listMembers
  );

  router.post(
    '/projects/:projectId/leave',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: projectIdParamSchema }),
    controller.leave
  );

  router.delete(
    '/projects/:projectId/members/:userId',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: removeMemberParamSchema }),
    controller.remove
  );

  router.post(
    '/memberships/:membershipId/accept',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: membershipIdParamSchema }),
    controller.accept
  );

  router.post(
    '/memberships/:membershipId/reject',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: membershipIdParamSchema }),
    controller.reject
  );

  router.post(
    '/memberships/:membershipId/decline',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: membershipIdParamSchema }),
    controller.decline
  );

  router.post(
    '/memberships/:membershipId/withdraw',
    authenticate,
    requireCurrentConsent,
    requireVerified,
    validate({ params: membershipIdParamSchema }),
    controller.withdraw
  );

  return router;
}

import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { blockUser, listBlockedUsers, unblockUser } from './block.service.js';
import { createContentReport, createSkillRequestReport } from './report.service.js';

export function createSafetyController() {
  return {
    async block(req, res, next) {
      try {
        await blockUser(req.user.id, req.params.userId);
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },

    async unblock(req, res, next) {
      try {
        await unblockUser(req.user.id, req.params.userId);
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },

    async listBlocks(req, res, next) {
      try {
        const blocks = await listBlockedUsers(req.user.id);
        return res.status(200).json({ data: blocks });
      } catch (err) {
        return next(err);
      }
    },

    async createReport(req, res, next) {
      try {
        const { targetType, targetId, reason, details } = req.body;

        if (targetType === 'skill_request') {
          if (targetId !== undefined) {
            return next(
              new AppError(
                400,
                ERROR_CODES.VALIDATION_ERROR,
                'targetId must be omitted for skill requests.',
                [{ field: 'targetId', issue: 'Must be omitted for skill_request' }]
              )
            );
          }
          const created = await createSkillRequestReport({
            reporterId: req.user.id,
            reason,
            details,
          });
          return res.status(201).json({ data: created });
        }

        if (!req.user.emailVerified) {
          return next(
            new AppError(
              403,
              ERROR_CODES.EMAIL_NOT_VERIFIED,
              'Verify your email address to submit a moderation report.'
            )
          );
        }

        const { report, created } = await createContentReport({
          reporterId: req.user.id,
          targetType,
          targetId,
          reason,
          details,
        });
        return res.status(created ? 201 : 200).json({ data: report });
      } catch (err) {
        return next(err);
      }
    },
  };
}

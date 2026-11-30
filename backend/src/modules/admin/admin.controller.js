import {
  createAdminSkill,
  getReportDetail,
  listAdminSkills,
  listAuditLogs,
  listReports,
  listUsers,
  resolveReport,
  setContentVisibility,
  suspendUser,
  unsuspendUser,
  updateAdminSkill,
} from './admin.service.js';

export function createAdminController({ getIo }) {
  return {
    async listReports(req, res, next) {
      try {
        const result = await listReports(req.validatedQuery);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getReport(req, res, next) {
      try {
        const data = await getReportDetail(req.params.reportId);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async resolveReport(req, res, next) {
      try {
        const data = await resolveReport({
          adminId: req.user.id,
          reportId: req.params.reportId,
          status: req.body.status,
          note: req.body.note,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async listUsers(req, res, next) {
      try {
        const result = await listUsers(req.validatedQuery);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async suspendUser(req, res, next) {
      try {
        const data = await suspendUser({
          adminId: req.user.id,
          userId: req.params.userId,
          reason: req.body.reason,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async unsuspendUser(req, res, next) {
      try {
        const data = await unsuspendUser({
          adminId: req.user.id,
          userId: req.params.userId,
          reason: req.body?.reason,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async hideContent(req, res, next) {
      try {
        const data = await setContentVisibility({
          adminId: req.user.id,
          type: req.params.type,
          id: req.params.id,
          hide: true,
          reason: req.body?.reason,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async unhideContent(req, res, next) {
      try {
        const data = await setContentVisibility({
          adminId: req.user.id,
          type: req.params.type,
          id: req.params.id,
          hide: false,
          reason: req.body?.reason,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async listSkills(req, res, next) {
      try {
        const result = await listAdminSkills(req.validatedQuery);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async createSkill(req, res, next) {
      try {
        const data = await createAdminSkill({
          adminId: req.user.id,
          ...req.body,
        });
        return res.status(201).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async updateSkill(req, res, next) {
      try {
        const data = await updateAdminSkill({
          adminId: req.user.id,
          skillId: req.params.skillId,
          ...req.body,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async listAuditLogs(req, res, next) {
      try {
        const result = await listAuditLogs(req.validatedQuery);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}

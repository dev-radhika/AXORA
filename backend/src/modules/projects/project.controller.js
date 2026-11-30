import {
  changeProjectStatus,
  createProject,
  getProjectDetail,
  listMyProjects,
  listProjects,
  updateProject,
} from './project.service.js';

export function createProjectController({ getIo } = {}) {
  return {
    async create(req, res, next) {
      try {
        const project = await createProject(req.user.id, req.body);
        res.status(201).json({ data: project });
      } catch (err) {
        next(err);
      }
    },

    async list(req, res, next) {
      try {
        const result = await listProjects(req.user.id, req.validatedQuery || {});
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        const project = await getProjectDetail(req.user.id, req.params.projectId);
        res.status(200).json({ data: project });
      } catch (err) {
        next(err);
      }
    },

    async update(req, res, next) {
      try {
        const project = await updateProject(req.user.id, req.params.projectId, req.body);
        res.status(200).json({ data: project });
      } catch (err) {
        next(err);
      }
    },

    async changeStatus(req, res, next) {
      try {
        const io = typeof getIo === 'function' ? getIo() : null;
        const project = await changeProjectStatus(
          req.user.id,
          req.params.projectId,
          req.body.status,
          { io }
        );
        res.status(200).json({ data: project });
      } catch (err) {
        next(err);
      }
    },

    async listMine(req, res, next) {
      try {
        const result = await listMyProjects(req.user.id, req.validatedQuery || {});
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}

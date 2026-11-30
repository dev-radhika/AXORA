import {
  createTask,
  deleteTask,
  listProjectTasks,
  moveTask,
  updateTask,
} from './task.service.js';

export function createTaskController({ getIo } = {}) {
  const resolveIo = () => (typeof getIo === 'function' ? getIo() : null);

  return {
    async list(req, res, next) {
      try {
        const tasks = await listProjectTasks(req.user.id, req.params.projectId);
        res.status(200).json({ data: tasks });
      } catch (err) {
        next(err);
      }
    },

    async create(req, res, next) {
      try {
        const task = await createTask(req.user.id, req.params.projectId, req.body, {
          io: resolveIo(),
        });
        res.status(201).json({ data: task });
      } catch (err) {
        next(err);
      }
    },

    async update(req, res, next) {
      try {
        const task = await updateTask(req.user.id, req.params.taskId, req.body, {
          io: resolveIo(),
        });
        res.status(200).json({ data: task });
      } catch (err) {
        next(err);
      }
    },

    async move(req, res, next) {
      try {
        const task = await moveTask(req.user.id, req.params.taskId, req.body, {
          io: resolveIo(),
        });
        res.status(200).json({ data: task });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        await deleteTask(
          req.user.id,
          req.params.taskId,
          req.validatedQuery || {},
          { io: resolveIo() }
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}

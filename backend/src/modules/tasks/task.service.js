import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { withTransaction } from '../../lib/transaction.js';
import { createNotifications, emitNotifications } from '../notifications/notification.service.js';
import { Project } from '../projects/project.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { Task } from './task.model.js';

const MAX_TASKS_PER_PROJECT = 500;
const POSITION_GAP = 1000;
const MIN_POSITION_GAP = 0.001;

function parseDeadline(val) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid deadline date.', [
      { field: 'deadline', issue: 'Must be a valid date' },
    ]);
  }
  return parsed;
}

async function serializeTasks(rawTasks) {
  if (!rawTasks || rawTasks.length === 0) return [];
  const userIds = new Set();
  for (const t of rawTasks) {
    if (t.assigneeId) userIds.add(String(t.assigneeId));
    if (t.createdBy) userIds.add(String(t.createdBy));
  }
  const users =
    userIds.size > 0
      ? await User.find({ _id: { $in: Array.from(userIds) } })
          .select('_id name accountStatus')
          .lean()
      : [];
  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
      },
    ])
  );

  return rawTasks.map((t) => ({
    id: String(t._id),
    projectId: String(t.projectId),
    title: t.title,
    description: t.description || '',
    status: t.status,
    position: t.position,
    assigneeId: t.assigneeId ? String(t.assigneeId) : null,
    assignee: t.assigneeId
      ? userMap.get(String(t.assigneeId)) || { id: String(t.assigneeId), name: 'Deleted user' }
      : null,
    createdBy: String(t.createdBy),
    creator: userMap.get(String(t.createdBy)) || {
      id: String(t.createdBy),
      name: 'Deleted user',
    },
    deadline: t.deadline || null,
    completedAt: t.completedAt || null,
    version: t.version,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));
}

async function assertProjectMemberAccess(userId, projectId, { notFoundIfNotMember = false, session } = {}) {
  const projectQuery = Project.findById(projectId).lean();
  if (session) projectQuery.session(session);
  const project = await projectQuery;
  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }

  const memberQuery = ProjectMember.findOne({
    projectId: project._id,
    userId: new mongoose.Types.ObjectId(userId),
    joinStatus: 'active',
  }).lean();
  if (session) memberQuery.session(session);
  const membership = await memberQuery;

  if (!membership) {
    if (notFoundIfNotMember) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
    }
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      'Only active project members can access project tasks.'
    );
  }

  return { project, membership };
}

function assertProjectWritable(project) {
  if (project.status !== 'open' && project.status !== 'in_progress') {
    throw new AppError(
      409,
      ERROR_CODES.PROJECT_CLOSED,
      'Tasks cannot be changed once a project is completed or cancelled.'
    );
  }
}

/**
 * Concurrency-safe assignee guard (architecture.md §8 & AC-TSK-1.2):
 * writes assignmentVersion on the assignee's active membership so a simultaneous removal conflicts.
 */
async function lockActiveAssignee(projectId, assigneeId, session) {
  if (!assigneeId) return null;
  const member = await ProjectMember.findOneAndUpdate(
    {
      projectId: new mongoose.Types.ObjectId(projectId),
      userId: new mongoose.Types.ObjectId(assigneeId),
      joinStatus: 'active',
    },
    { $inc: { assignmentVersion: 1 } },
    { session, returnDocument: 'after' }
  ).lean();

  if (!member) {
    throw new AppError(
      422,
      ERROR_CODES.NOT_ELIGIBLE,
      'Tasks can only be assigned to active project members.'
    );
  }
  return new mongoose.Types.ObjectId(assigneeId);
}

async function renumberColumn(projectId, status, orderedTasks, session) {
  const ops = orderedTasks.map((doc, idx) => ({
    updateOne: {
      filter: { _id: doc._id, projectId },
      update: { $set: { position: (idx + 1) * POSITION_GAP } },
    },
  }));
  if (ops.length > 0) {
    await Task.bulkWrite(ops, { session });
  }
  return orderedTasks.map((doc, idx) => ({
    ...doc,
    position: (idx + 1) * POSITION_GAP,
  }));
}

export async function listProjectTasks(userId, projectId) {
  await assertProjectMemberAccess(userId, projectId);

  const tasks = await Task.find({ projectId: new mongoose.Types.ObjectId(projectId) })
    .sort({ status: 1, position: 1, _id: 1 })
    .limit(MAX_TASKS_PER_PROJECT)
    .lean();

  return serializeTasks(tasks);
}

export async function createTask(userId, projectId, input, { io } = {}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);
  const deadline = parseDeadline(input.deadline);

  const { createdTask, notifications } = await withTransaction(async (session) => {
    const { project } = await assertProjectMemberAccess(userId, projectId, { session });
    assertProjectWritable(project);

    const existingCount = await Task.countDocuments({ projectId: projectObjId }).session(session);
    if (existingCount >= MAX_TASKS_PER_PROJECT) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        `Projects can contain at most ${MAX_TASKS_PER_PROJECT} tasks.`
      );
    }

    const assigneeObjId = await lockActiveAssignee(projectObjId, input.assigneeId, session);
    const status = input.status || 'todo';

    const lastInColumn = await Task.findOne({ projectId: projectObjId, status })
      .sort({ position: -1, _id: -1 })
      .select('position')
      .session(session)
      .lean();
    const position = (lastInColumn?.position || 0) + POSITION_GAP;

    const now = new Date();
    const [created] = await Task.create(
      [
        {
          projectId: projectObjId,
          title: input.title,
          description: input.description ?? '',
          status,
          position,
          assigneeId: assigneeObjId,
          createdBy: userObjId,
          deadline: deadline ?? null,
          completedAt: status === 'done' ? now : null,
          version: 1,
        },
      ],
      { session }
    );

    const notifEntries = [];
    if (assigneeObjId && String(assigneeObjId) !== String(userId)) {
      notifEntries.push({
        userId: assigneeObjId,
        type: 'task_assigned',
        data: {
          projectId: projectObjId,
          actorId: userObjId,
          entityId: created._id,
        },
      });
    }

    const createdNotifs = await createNotifications(notifEntries, { session });
    return { createdTask: created.toObject(), notifications: createdNotifs };
  });

  const [serialized] = await serializeTasks([createdTask]);
  await emitNotifications(io, notifications);
  io?.to(`project:${String(projectId)}`).emit('task:changed', {
    projectId: String(projectId),
    action: 'created',
    taskId: serialized.id,
    task: serialized,
  });

  return serialized;
}

export async function updateTask(userId, taskId, input, { io } = {}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const taskObjId = new mongoose.Types.ObjectId(taskId);
  const deadline = parseDeadline(input.deadline);

  const { updatedTask, projectId, notifications } = await withTransaction(async (session) => {
    const existing = await Task.findById(taskObjId).session(session).lean();
    if (!existing) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
    }

    const { project } = await assertProjectMemberAccess(userId, existing.projectId, {
      notFoundIfNotMember: true,
      session,
    });
    assertProjectWritable(project);

    const setFields = {};
    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (deadline !== undefined) setFields.deadline = deadline;

    let newAssigneeObjId;
    if (input.assigneeId !== undefined) {
      newAssigneeObjId = await lockActiveAssignee(project._id, input.assigneeId, session);
      setFields.assigneeId = newAssigneeObjId;
    }

    const updated = await Task.findOneAndUpdate(
      { _id: taskObjId, version: input.version },
      {
        $set: setFields,
        $inc: { version: 1 },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      const latest = await Task.findById(taskObjId).session(session).lean();
      if (!latest) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
      }
      const [serializedLatest] = await serializeTasks([latest]);
      throw new AppError(
        409,
        ERROR_CODES.STALE_VERSION,
        'This task changed. We loaded the latest version.',
        { currentTask: serializedLatest }
      );
    }

    const notifEntries = [];
    const prevAssignee = existing.assigneeId ? String(existing.assigneeId) : null;
    const nextAssignee = updated.assigneeId ? String(updated.assigneeId) : null;
    if (nextAssignee && nextAssignee !== prevAssignee && nextAssignee !== String(userId)) {
      notifEntries.push({
        userId: updated.assigneeId,
        type: 'task_assigned',
        data: {
          projectId: project._id,
          actorId: userObjId,
          entityId: updated._id,
        },
      });
    }

    const createdNotifs = await createNotifications(notifEntries, { session });
    return {
      updatedTask: updated,
      projectId: String(project._id),
      notifications: createdNotifs,
    };
  });

  const [serialized] = await serializeTasks([updatedTask]);
  await emitNotifications(io, notifications);
  io?.to(`project:${projectId}`).emit('task:changed', {
    projectId,
    action: 'updated',
    taskId: serialized.id,
    task: serialized,
  });

  return serialized;
}

export async function moveTask(
  userId,
  taskId,
  { version, status: targetStatus, beforeTaskId, afterTaskId },
  { io } = {}
) {
  const taskObjId = new mongoose.Types.ObjectId(taskId);

  const { updatedTask, projectId } = await withTransaction(async (session) => {
    const existing = await Task.findById(taskObjId).session(session).lean();
    if (!existing) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
    }

    const { project } = await assertProjectMemberAccess(userId, existing.projectId, {
      notFoundIfNotMember: true,
      session,
    });
    assertProjectWritable(project);

    if (existing.version !== version) {
      const [serializedLatest] = await serializeTasks([existing]);
      throw new AppError(
        409,
        ERROR_CODES.STALE_VERSION,
        'This task changed. We loaded the latest version.',
        { currentTask: serializedLatest }
      );
    }

    let columnTasks = await Task.find({
      projectId: project._id,
      status: targetStatus,
      _id: { $ne: taskObjId },
    })
      .sort({ position: 1, _id: 1 })
      .session(session)
      .lean();

    let beforeIdx = -1;
    let afterIdx = -1;
    if (beforeTaskId) {
      beforeIdx = columnTasks.findIndex((t) => String(t._id) === String(beforeTaskId));
      if (beforeIdx === -1) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Target beforeTaskId is not in this column.', [
          { field: 'beforeTaskId', issue: 'Task not found in target column' },
        ]);
      }
    }
    if (afterTaskId) {
      afterIdx = columnTasks.findIndex((t) => String(t._id) === String(afterTaskId));
      if (afterIdx === -1) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Target afterTaskId is not in this column.', [
          { field: 'afterTaskId', issue: 'Task not found in target column' },
        ]);
      }
    }
    if (beforeIdx !== -1 && afterIdx !== -1 && beforeIdx >= afterIdx) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid card order reference.');
    }

    const computePositionFromColumn = (list) => {
      if (list.length === 0) return { position: POSITION_GAP, needsRenumber: false };
      if (beforeIdx === -1 && afterIdx === -1) {
        return { position: list[list.length - 1].position + POSITION_GAP, needsRenumber: false };
      }
      if (beforeIdx !== -1 && afterIdx !== -1) {
        const beforePos = list[beforeIdx].position;
        const afterPos = list[afterIdx].position;
        if (afterPos - beforePos < MIN_POSITION_GAP) {
          return { position: 0, needsRenumber: true };
        }
        return { position: (beforePos + afterPos) / 2, needsRenumber: false };
      }
      if (beforeIdx !== -1) {
        const beforePos = list[beforeIdx].position;
        const nextTask = list[beforeIdx + 1];
        if (!nextTask) {
          return { position: beforePos + POSITION_GAP, needsRenumber: false };
        }
        if (nextTask.position - beforePos < MIN_POSITION_GAP) {
          return { position: 0, needsRenumber: true };
        }
        return { position: (beforePos + nextTask.position) / 2, needsRenumber: false };
      }
      // Only afterTaskId specified
      const afterPos = list[afterIdx].position;
      const prevTask = afterIdx > 0 ? list[afterIdx - 1] : null;
      if (!prevTask) {
        const candidate = afterPos / 2;
        if (candidate < MIN_POSITION_GAP) {
          return { position: 0, needsRenumber: true };
        }
        return { position: candidate, needsRenumber: false };
      }
      if (afterPos - prevTask.position < MIN_POSITION_GAP) {
        return { position: 0, needsRenumber: true };
      }
      return { position: (prevTask.position + afterPos) / 2, needsRenumber: false };
    };

    let { position, needsRenumber } = computePositionFromColumn(columnTasks);
    if (needsRenumber) {
      columnTasks = await renumberColumn(project._id, targetStatus, columnTasks, session);
      position = computePositionFromColumn(columnTasks).position;
    }

    const completedAt =
      targetStatus === 'done'
        ? existing.completedAt || new Date()
        : null;

    const updated = await Task.findOneAndUpdate(
      { _id: taskObjId, version },
      {
        $set: {
          status: targetStatus,
          position,
          completedAt,
        },
        $inc: { version: 1 },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      const latest = await Task.findById(taskObjId).session(session).lean();
      if (!latest) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
      }
      const [serializedLatest] = await serializeTasks([latest]);
      throw new AppError(
        409,
        ERROR_CODES.STALE_VERSION,
        'This task changed. We loaded the latest version.',
        { currentTask: serializedLatest }
      );
    }

    return { updatedTask: updated, projectId: String(project._id) };
  });

  const [serialized] = await serializeTasks([updatedTask]);
  io?.to(`project:${projectId}`).emit('task:changed', {
    projectId,
    action: 'moved',
    taskId: serialized.id,
    task: serialized,
  });

  return serialized;
}

export async function deleteTask(userId, taskId, { version } = {}, { io } = {}) {
  const taskObjId = new mongoose.Types.ObjectId(taskId);
  const existing = await Task.findById(taskObjId).lean();
  if (!existing) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
  }

  const { project } = await assertProjectMemberAccess(userId, existing.projectId, {
    notFoundIfNotMember: true,
  });
  assertProjectWritable(project);

  const isOwner = String(project.ownerId) === String(userId);
  const isCreator = String(existing.createdBy) === String(userId);
  if (!isOwner && !isCreator) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      'Only the project owner or the task creator can delete this task.'
    );
  }

  const deleteFilter = { _id: taskObjId };
  if (version !== undefined) {
    deleteFilter.version = version;
  }

  const deleted = await Task.findOneAndDelete(deleteFilter).lean();
  if (!deleted) {
    const latest = await Task.findById(taskObjId).lean();
    if (!latest) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Task not found.');
    }
    const [serializedLatest] = await serializeTasks([latest]);
    throw new AppError(
      409,
      ERROR_CODES.STALE_VERSION,
      'This task changed. We loaded the latest version.',
      { currentTask: serializedLatest }
    );
  }

  const projectId = String(project._id);
  io?.to(`project:${projectId}`).emit('task:changed', {
    projectId,
    action: 'deleted',
    taskId: String(taskId),
  });
}

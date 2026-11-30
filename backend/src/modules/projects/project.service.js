import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { withTransaction } from '../../lib/transaction.js';
import { createNotifications, emitNotifications } from '../notifications/notification.service.js';
import { Skill } from '../skills/skill.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { Project } from './project.model.js';

const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

const ALLOWED_TRANSITIONS = Object.freeze({
  open: new Set(['in_progress', 'cancelled']),
  in_progress: new Set(['completed', 'cancelled']),
  completed: new Set(),
  cancelled: new Set(),
});

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function assertValidActiveSkills(skillIds) {
  const uniqueIds = [...new Set(skillIds.map(String))];
  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  const found = await Skill.find({
    _id: { $in: objectIds },
    isActive: true,
  })
    .select('_id')
    .lean();

  if (found.length !== uniqueIds.length) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields.', [
      {
        field: 'requiredSkillIds',
        issue: 'One or more selected skills are invalid or inactive',
      },
    ]);
  }
}

export async function serializeProjects(rawProjects) {
  if (!rawProjects || rawProjects.length === 0) return [];

  const ownerIds = new Set();
  const skillIds = new Set();
  for (const p of rawProjects) {
    ownerIds.add(String(p.ownerId));
    for (const sid of p.requiredSkillIds || []) {
      skillIds.add(String(sid));
    }
  }

  const [owners, skills] = await Promise.all([
    User.find({ _id: { $in: Array.from(ownerIds) } })
      .select('_id name accountStatus')
      .lean(),
    Skill.find({ _id: { $in: Array.from(skillIds) } })
      .select('_id name slug')
      .lean(),
  ]);

  const ownerMap = new Map(
    owners.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
      },
    ])
  );
  const skillMap = new Map(
    skills.map((s) => [
      String(s._id),
      {
        id: String(s._id),
        name: s.name,
        slug: s.slug,
      },
    ])
  );

  return rawProjects.map((p) => ({
    id: String(p._id),
    ownerId: String(p.ownerId),
    owner: ownerMap.get(String(p.ownerId)) || { id: String(p.ownerId), name: 'Deleted user' },
    title: p.title,
    description: p.description,
    domain: p.domain,
    requiredSkillIds: (p.requiredSkillIds || []).map(String),
    requiredSkills: (p.requiredSkillIds || [])
      .map((sid) => skillMap.get(String(sid)))
      .filter(Boolean),
    preferredExperience: p.preferredExperience,
    hoursPerWeek: p.hoursPerWeek,
    teamSize: p.teamSize,
    memberCount: p.memberCount,
    isRecruiting: Boolean(p.isRecruiting),
    status: p.status,
    membersAtCompletion: (p.membersAtCompletion || []).map(String),
    completedAt: p.completedAt || null,
    cancelledAt: p.cancelledAt || null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }));
}

export async function createProject(ownerId, input, { afterProjectCreateHook } = {}) {
  await assertValidActiveSkills(input.requiredSkillIds);

  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const skillObjIds = input.requiredSkillIds.map((id) => new mongoose.Types.ObjectId(id));

  const created = await withTransaction(async (session) => {
    const now = new Date();
    const [project] = await Project.create(
      [
        {
          ownerId: ownerObjId,
          title: input.title,
          description: input.description,
          domain: input.domain,
          requiredSkillIds: skillObjIds,
          preferredExperience: input.preferredExperience ?? 'any',
          hoursPerWeek: input.hoursPerWeek,
          teamSize: input.teamSize,
          memberCount: 1,
          isRecruiting: true,
          status: 'open',
          isHidden: false,
        },
      ],
      { session }
    );

    if (typeof afterProjectCreateHook === 'function') {
      await afterProjectCreateHook(project, session);
    }

    await ProjectMember.create(
      [
        {
          projectId: project._id,
          userId: ownerObjId,
          role: 'owner',
          joinStatus: 'active',
          source: 'owner',
          joinedAt: now,
          history: [{ status: 'active', at: now, byUserId: ownerObjId }],
        },
      ],
      { session }
    );

    return project.toObject();
  });

  const [serialized] = await serializeProjects([created]);
  return serialized;
}

export async function listProjects(_viewerId, query) {
  const {
    q,
    domain,
    skillId,
    status,
    recruiting,
    sort = 'newest',
    page = 1,
    limit = 20,
  } = query;

  const filter = {
    isHidden: false,
    status: {
      $in: status && status.length > 0 ? status : ['open', 'in_progress'],
    },
  };

  if (domain) {
    filter.domain = domain;
  }

  if (skillId && skillId.length > 0) {
    filter.requiredSkillIds = {
      $all: skillId.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  if (recruiting === 'true') {
    filter.isRecruiting = true;
  } else if (recruiting === 'false') {
    filter.isRecruiting = false;
  }

  if (q && q.length > 0) {
    const safePattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: safePattern }, { description: safePattern }];
  }

  const sortSpec = sort === 'oldest' ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    Project.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
    Project.countDocuments(filter),
  ]);

  const data = await serializeProjects(rows);
  return {
    data,
    meta: {
      page,
      limit,
      total,
    },
  };
}

export async function getProjectDetail(viewerId, projectId) {
  const project = await Project.findById(projectId).lean();
  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }

  const membership = await ProjectMember.findOne({
    projectId: project._id,
    userId: new mongoose.Types.ObjectId(viewerId),
  }).lean();

  const isOwner = String(project.ownerId) === String(viewerId);
  let relation = 'none';
  if (isOwner) {
    relation = 'owner';
  } else if (membership) {
    relation = membership.joinStatus;
  }

  let canRequestAt = null;
  if (membership?.rejectedAt) {
    const expiresAt = new Date(membership.rejectedAt.getTime() + COOLDOWN_MS);
    if (expiresAt.getTime() > Date.now()) {
      canRequestAt = expiresAt.toISOString();
    }
  }

  const [serialized] = await serializeProjects([project]);
  return {
    ...serialized,
    viewer: {
      relation,
      membershipId: membership ? String(membership._id) : null,
      canRequestAt,
      inviteRequired: Boolean(membership?.removedAt),
    },
  };
}

export async function updateProject(ownerId, projectId, input) {
  if (input.requiredSkillIds) {
    await assertValidActiveSkills(input.requiredSkillIds);
  }

  const existing = await Project.findById(projectId).lean();
  if (!existing || existing.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }
  if (String(existing.ownerId) !== String(ownerId)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Only the project owner can edit this project.');
  }
  if (existing.status !== 'open' && existing.status !== 'in_progress') {
    throw new AppError(
      409,
      ERROR_CODES.PROJECT_CLOSED,
      'Completed or cancelled projects cannot be edited.'
    );
  }

  const updateFields = {};
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.domain !== undefined) updateFields.domain = input.domain;
  if (input.requiredSkillIds !== undefined) {
    updateFields.requiredSkillIds = input.requiredSkillIds.map(
      (id) => new mongoose.Types.ObjectId(id)
    );
  }
  if (input.preferredExperience !== undefined) {
    updateFields.preferredExperience = input.preferredExperience;
  }
  if (input.hoursPerWeek !== undefined) updateFields.hoursPerWeek = input.hoursPerWeek;
  if (input.teamSize !== undefined) updateFields.teamSize = input.teamSize;
  if (input.isRecruiting !== undefined) updateFields.isRecruiting = input.isRecruiting;

  // Atomic conditional update ensures teamSize can never drop below current memberCount (AC-PRJ-3.2)
  const filter = {
    _id: existing._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    status: { $in: ['open', 'in_progress'] },
    isHidden: false,
  };
  if (input.teamSize !== undefined) {
    filter.memberCount = { $lte: input.teamSize };
  }

  const updated = await Project.findOneAndUpdate(
    filter,
    { $set: updateFields },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!updated) {
    const latest = await Project.findById(projectId).lean();
    if (!latest || latest.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (latest.status !== 'open' && latest.status !== 'in_progress') {
      throw new AppError(
        409,
        ERROR_CODES.PROJECT_CLOSED,
        'Completed or cancelled projects cannot be edited.'
      );
    }
    if (input.teamSize !== undefined && latest.memberCount > input.teamSize) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        `Team size cannot be smaller than the current member count (${latest.memberCount}).`
      );
    }
    throw new AppError(409, ERROR_CODES.CONFLICT, 'Could not update project right now.');
  }

  const [serialized] = await serializeProjects([updated]);
  return serialized;
}

export async function changeProjectStatus(ownerId, projectId, nextStatus, { io } = {}) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);

  const { updatedProject, notifications } = await withTransaction(async (session) => {
    const project = await Project.findById(projectObjId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(project.ownerId) !== String(ownerId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Only the project owner can change the project status.'
      );
    }

    const allowedNext = ALLOWED_TRANSITIONS[project.status];
    if (!allowedNext || !allowedNext.has(nextStatus)) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_TRANSITION,
        `Cannot change project status from ${project.status} to ${nextStatus}.`
      );
    }

    const now = new Date();
    const updatePayload = { status: nextStatus };
    const notificationEntries = [];

    if (nextStatus === 'completed' || nextStatus === 'cancelled') {
      updatePayload.isRecruiting = false;

      const [activeMembers, pendingMembers] = await Promise.all([
        ProjectMember.find({
          projectId: projectObjId,
          joinStatus: 'active',
        })
          .select('userId')
          .session(session)
          .lean(),
        ProjectMember.find({
          projectId: projectObjId,
          joinStatus: { $in: ['requested', 'invited'] },
        })
          .select('userId')
          .session(session)
          .lean(),
      ]);

      if (nextStatus === 'completed') {
        updatePayload.completedAt = now;
        updatePayload.membersAtCompletion = activeMembers.map((m) => m.userId);
      } else {
        updatePayload.cancelledAt = now;
      }

      if (pendingMembers.length > 0) {
        await ProjectMember.updateMany(
          {
            projectId: projectObjId,
            joinStatus: { $in: ['requested', 'invited'] },
          },
          {
            $set: {
              joinStatus: 'cancelled',
              respondedAt: now,
              endedAt: now,
            },
            $push: {
              history: {
                $each: [{ status: 'cancelled', at: now, byUserId: ownerObjId }],
                $slice: -20,
              },
            },
          },
          { session }
        );
      }

      const notifType =
        nextStatus === 'completed' ? 'project_completed' : 'project_cancelled';

      const notifiedUserIds = new Set();
      for (const m of activeMembers) {
        const uid = String(m.userId);
        if (uid !== String(ownerId) && !notifiedUserIds.has(uid)) {
          notifiedUserIds.add(uid);
          notificationEntries.push({
            userId: m.userId,
            type: notifType,
            data: { projectId: projectObjId, actorId: ownerObjId, entityId: projectObjId },
          });
        }
      }
      if (nextStatus === 'cancelled') {
        for (const m of pendingMembers) {
          const uid = String(m.userId);
          if (uid !== String(ownerId) && !notifiedUserIds.has(uid)) {
            notifiedUserIds.add(uid);
            notificationEntries.push({
              userId: m.userId,
              type: 'project_cancelled',
              data: { projectId: projectObjId, actorId: ownerObjId, entityId: projectObjId },
            });
          }
        }
      }
    }

    const updated = await Project.findOneAndUpdate(
      {
        _id: projectObjId,
        ownerId: ownerObjId,
        status: project.status,
        isHidden: false,
      },
      { $set: updatePayload },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_TRANSITION,
        'Project status changed concurrently. Refresh and try again.'
      );
    }

    const createdNotifs = await createNotifications(notificationEntries, { session });
    return { updatedProject: updated, notifications: createdNotifs };
  });

  await emitNotifications(io, notifications);

  const [serialized] = await serializeProjects([updatedProject]);
  return serialized;
}

export async function listMyProjects(userId, { relation, page = 1, limit = 20 }) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const skip = (page - 1) * limit;

  if (relation === 'owned') {
    const filter = { ownerId: userObjId, isHidden: false };
    const [rows, total] = await Promise.all([
      Project.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Project.countDocuments(filter),
    ]);
    const data = await serializeProjects(rows);
    return { data, meta: { page, limit, total } };
  }

  const membershipFilter = {
    userId: userObjId,
    joinStatus: 'active',
  };
  if (relation === 'member') {
    membershipFilter.role = 'member';
  }

  const memberships = await ProjectMember.find(membershipFilter)
    .select('projectId')
    .lean();
  const projectIds = memberships.map((m) => m.projectId);

  if (projectIds.length === 0) {
    return { data: [], meta: { page, limit, total: 0 } };
  }

  const filter = { _id: { $in: projectIds }, isHidden: false };
  const [rows, total] = await Promise.all([
    Project.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Project.countDocuments(filter),
  ]);
  const data = await serializeProjects(rows);
  return { data, meta: { page, limit, total } };
}

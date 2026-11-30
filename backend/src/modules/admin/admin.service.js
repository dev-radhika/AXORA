import mongoose from 'mongoose';
import { runInTransaction } from '../../lib/transaction.js';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { disconnectUserSockets } from '../../realtime/socket.js';
import { Session } from '../auth/session.model.js';
import { serializeMessages } from '../chat/chat.service.js';
import { Message } from '../chat/message.model.js';
import { Profile } from '../profiles/profile.model.js';
import { recomputeMatchEligibility } from '../profiles/profile.service.js';
import { Project } from '../projects/project.model.js';
import { Review } from '../reviews/review.model.js';
import { Report } from '../safety/report.model.js';
import { Skill } from '../skills/skill.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { AuditLog } from './auditLog.model.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function slugifySkillName(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9.+#-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function writeAudit(session, { actorId, action, targetType, targetId, meta = {} }) {
  await AuditLog.create(
    [
      {
        actorId: new mongoose.Types.ObjectId(actorId),
        action,
        targetType,
        ...(targetId ? { targetId: new mongoose.Types.ObjectId(targetId) } : {}),
        meta,
        createdAt: new Date(),
      },
    ],
    { session }
  );
}

export async function listReports({ status = 'open', page = 1, limit = 20 }) {
  const filter = status === 'all' ? {} : { status };
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: 1 }).skip(skip).limit(limit).lean(),
    Report.countDocuments(filter),
  ]);

  const userIds = new Set();
  for (const r of rows) {
    if (r.reporterId) userIds.add(String(r.reporterId));
    if (r.handledBy) userIds.add(String(r.handledBy));
  }

  const users =
    userIds.size > 0
      ? await User.find({ _id: { $in: Array.from(userIds) } })
          .select('_id name email accountStatus')
          .lean()
      : [];
  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
        email: u.accountStatus === 'deleted' ? null : u.email,
      },
    ])
  );

  const data = rows.map((r) => ({
    id: String(r._id),
    reporterId: String(r.reporterId),
    reporter: userMap.get(String(r.reporterId)) || { id: String(r.reporterId), name: 'Deleted user' },
    targetType: r.targetType,
    targetId: r.targetId ? String(r.targetId) : null,
    reason: r.reason,
    details: r.details || '',
    snapshot: r.snapshot || null,
    status: r.status,
    resolutionNote: r.resolutionNote || '',
    handledBy: r.handledBy ? userMap.get(String(r.handledBy)) || { id: String(r.handledBy), name: 'Admin' } : null,
    handledAt: r.handledAt || null,
    createdAt: r.createdAt,
  }));

  return {
    data,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getReportDetail(reportId) {
  const r = await Report.findById(reportId).lean();
  if (!r) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Report not found.');
  }

  const userIds = [String(r.reporterId)];
  if (r.handledBy) userIds.push(String(r.handledBy));
  const users = await User.find({ _id: { $in: userIds } })
    .select('_id name email accountStatus')
    .lean();
  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
        email: u.accountStatus === 'deleted' ? null : u.email,
      },
    ])
  );

  let currentTargetState = null;
  if (r.targetId) {
    if (r.targetType === 'project') {
      const p = await Project.findById(r.targetId).select('_id title status isHidden').lean();
      if (p) currentTargetState = { id: String(p._id), title: p.title, status: p.status, isHidden: Boolean(p.isHidden) };
    } else if (r.targetType === 'message') {
      const m = await Message.findById(r.targetId).select('_id isHidden deletedAt').lean();
      if (m) currentTargetState = { id: String(m._id), isHidden: Boolean(m.isHidden), deleted: m.deletedAt != null };
    } else if (r.targetType === 'review') {
      const rev = await Review.findById(r.targetId).select('_id rating isHidden').lean();
      if (rev) currentTargetState = { id: String(rev._id), rating: rev.rating, isHidden: Boolean(rev.isHidden) };
    } else if (r.targetType === 'user') {
      const u = await User.findById(r.targetId).select('_id name accountStatus').lean();
      if (u) currentTargetState = { id: String(u._id), name: u.name, accountStatus: u.accountStatus };
    }
  }

  return {
    id: String(r._id),
    reporterId: String(r.reporterId),
    reporter: userMap.get(String(r.reporterId)) || { id: String(r.reporterId), name: 'Deleted user' },
    targetType: r.targetType,
    targetId: r.targetId ? String(r.targetId) : null,
    reason: r.reason,
    details: r.details || '',
    snapshot: r.snapshot || null,
    currentTargetState,
    status: r.status,
    resolutionNote: r.resolutionNote || '',
    handledBy: r.handledBy ? userMap.get(String(r.handledBy)) || { id: String(r.handledBy), name: 'Admin' } : null,
    handledAt: r.handledAt || null,
    createdAt: r.createdAt,
  };
}

export async function resolveReport({ adminId, reportId, status, note }) {
  return runInTransaction(async (session) => {
    const report = await Report.findById(reportId).session(session);
    if (!report) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Report not found.');
    }

    report.status = status;
    report.resolutionNote = note || '';
    report.handledBy = new mongoose.Types.ObjectId(adminId);
    report.handledAt = new Date();
    await report.save({ session });

    await writeAudit(session, {
      actorId: adminId,
      action: status === 'resolved' ? 'report_resolved' : 'report_dismissed',
      targetType: 'report',
      targetId: report._id,
      meta: {
        reportTargetType: report.targetType,
        reportTargetId: report.targetId ? String(report.targetId) : null,
        note: note || '',
      },
    });

    return {
      id: String(report._id),
      status: report.status,
      resolutionNote: report.resolutionNote,
      handledAt: report.handledAt,
    };
  });
}

export async function listUsers({ q = '', status = 'all', page = 1, limit = 20 }) {
  const filter = {};
  if (status !== 'all') {
    filter.accountStatus = status;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const skip = (page - 1) * limit;
  const [rows, total] = await Promise.all([
    User.find(filter)
      .select('_id name email role accountStatus emailVerifiedAt createdAt lastActiveAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    data: rows.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
      accountStatus: u.accountStatus,
      emailVerified: Boolean(u.emailVerifiedAt),
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt || null,
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function suspendUser({ adminId, userId, reason, io }) {
  if (String(adminId) === String(userId)) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'You cannot suspend your own account.');
  }

  const result = await runInTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
    }
    if (user.accountStatus === 'deleted') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Deleted accounts cannot be suspended.');
    }

    user.accountStatus = 'suspended';
    user.accessVersion = (user.accessVersion || 0) + 1;
    await user.save({ session });

    const now = new Date();
    await Session.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: now } },
      { session }
    );

    await Profile.updateOne(
      { userId: user._id },
      { $set: { matchEligible: false } },
      { session }
    );

    await ProjectMember.updateMany(
      { userId: user._id, joinStatus: { $in: ['requested', 'invited'] } },
      { $set: { joinStatus: 'cancelled' } },
      { session }
    );

    await writeAudit(session, {
      actorId: adminId,
      action: 'user_suspended',
      targetType: 'user',
      targetId: user._id,
      meta: { reason },
    });

    return {
      id: String(user._id),
      name: user.name,
      accountStatus: user.accountStatus,
    };
  });

  await disconnectUserSockets(io, userId);
  return result;
}

export async function unsuspendUser({ adminId, userId, reason }) {
  return runInTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
    }
    if (user.accountStatus === 'deleted') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Deleted accounts cannot be unsuspended.');
    }

    user.accountStatus = 'active';
    user.accessVersion = (user.accessVersion || 0) + 1;
    await user.save({ session });

    await recomputeMatchEligibility(user._id, session);

    await writeAudit(session, {
      actorId: adminId,
      action: 'user_unsuspended',
      targetType: 'user',
      targetId: user._id,
      meta: { reason: reason || '' },
    });

    return {
      id: String(user._id),
      name: user.name,
      accountStatus: user.accountStatus,
    };
  });
}

export async function setContentVisibility({ adminId, type, id, hide, reason, io }) {
  let updatedMessageForBroadcast = null;

  const result = await runInTransaction(async (session) => {
    const targetObjId = new mongoose.Types.ObjectId(id);

    if (type === 'project') {
      const existing = await Project.findById(targetObjId).session(session);
      if (!existing) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
      }
      if (Boolean(existing.isHidden) !== hide) {
        existing.isHidden = hide;
        await existing.save({ session });
        await writeAudit(session, {
          actorId: adminId,
          action: hide ? 'project_hidden' : 'project_unhidden',
          targetType: 'project',
          targetId: existing._id,
          meta: { reason: reason || '' },
        });
      }
      return { type: 'project', id: String(existing._id), isHidden: Boolean(existing.isHidden) };
    }

    if (type === 'message') {
      const existing = await Message.findById(targetObjId).session(session);
      if (!existing) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Message not found.');
      }
      if (Boolean(existing.isHidden) !== hide) {
        existing.isHidden = hide;
        await existing.save({ session });
        await writeAudit(session, {
          actorId: adminId,
          action: hide ? 'message_hidden' : 'message_unhidden',
          targetType: 'message',
          targetId: existing._id,
          meta: { projectId: String(existing.projectId), reason: reason || '' },
        });
        updatedMessageForBroadcast = existing.toObject();
      }
      return { type: 'message', id: String(existing._id), isHidden: Boolean(existing.isHidden) };
    }

    if (type === 'review') {
      const existing = await Review.findById(targetObjId).session(session).lean();
      if (!existing) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Review not found.');
      }

      // Atomic state-guard prevents double-subtract or double-add under retries/concurrency (AC-REP-3.3)
      const updateRes = await Review.updateOne(
        { _id: targetObjId, isHidden: !hide },
        { $set: { isHidden: hide } },
        { session }
      );

      if (updateRes.modifiedCount === 1) {
        const deltaSum = hide ? -existing.rating : existing.rating;
        const deltaCount = hide ? -1 : 1;
        await Profile.updateOne(
          { userId: existing.revieweeId },
          { $inc: { ratingSum: deltaSum, ratingCount: deltaCount } },
          { session }
        );
        await writeAudit(session, {
          actorId: adminId,
          action: hide ? 'review_hidden' : 'review_unhidden',
          targetType: 'review',
          targetId: targetObjId,
          meta: { revieweeId: String(existing.revieweeId), rating: existing.rating, reason: reason || '' },
        });
      }

      return { type: 'review', id: String(existing._id), isHidden: hide };
    }

    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Unsupported content type.');
  });

  if (updatedMessageForBroadcast && io) {
    const [serialized] = await serializeMessages([updatedMessageForBroadcast]);
    io.to(`project:${String(updatedMessageForBroadcast.projectId)}`).emit('chat:updated', serialized);
  }

  return result;
}

export async function listAdminSkills({ q = '', includeInactive = 'true', page = 1, limit = 50 }) {
  const filter = {};
  if (includeInactive !== 'true') {
    filter.isActive = true;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { slug: rx }, { aliases: rx }, { category: rx }];
  }

  const skip = (page - 1) * limit;
  const [rows, total] = await Promise.all([
    Skill.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Skill.countDocuments(filter),
  ]);

  return {
    data: rows.map((s) => ({
      id: String(s._id),
      slug: s.slug,
      name: s.name,
      category: s.category,
      aliases: s.aliases || [],
      isActive: Boolean(s.isActive),
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

function normalizeAliases(aliases = []) {
  const seen = new Set();
  const out = [];
  for (const raw of aliases) {
    const cleaned = String(raw).trim().toLowerCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

async function assertNoSkillSlugOrAliasCollision({ slug, aliases, excludeSkillId = null, session }) {
  const terms = Array.from(new Set([slug, ...aliases].map((s) => s.toLowerCase())));
  if (terms.length === 0) return;

  const filter = {
    $or: [{ slug: { $in: terms } }, { aliases: { $in: terms } }],
  };
  if (excludeSkillId) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeSkillId) };
  }

  const collision = await Skill.findOne(filter).session(session).lean();
  if (collision) {
    throw new AppError(
      409,
      ERROR_CODES.ALREADY_EXISTS,
      `Slug or alias collides with existing skill "${collision.name}" (${collision.slug}).`
    );
  }
}

export async function createAdminSkill({ adminId, name, slug, category, aliases = [] }) {
  const resolvedSlug = (slug || slugifySkillName(name)).toLowerCase();
  if (!resolvedSlug) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Could not derive a valid slug from name.');
  }
  const normalizedAliases = normalizeAliases(aliases).filter((a) => a !== resolvedSlug);

  return runInTransaction(async (session) => {
    await assertNoSkillSlugOrAliasCollision({
      slug: resolvedSlug,
      aliases: normalizedAliases,
      session,
    });

    const [created] = await Skill.create(
      [
        {
          slug: resolvedSlug,
          name,
          category,
          aliases: normalizedAliases,
          isActive: true,
        },
      ],
      { session }
    );

    await writeAudit(session, {
      actorId: adminId,
      action: 'skill_created',
      targetType: 'skill',
      targetId: created._id,
      meta: { slug: created.slug, name: created.name, aliases: created.aliases },
    });

    return {
      id: String(created._id),
      slug: created.slug,
      name: created.name,
      category: created.category,
      aliases: created.aliases,
      isActive: created.isActive,
    };
  });
}

export async function updateAdminSkill({ adminId, skillId, name, category, aliases, isActive }) {
  return runInTransaction(async (session) => {
    const skill = await Skill.findById(skillId).session(session);
    if (!skill) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Skill not found.');
    }

    const nextAliases =
      aliases !== undefined
        ? normalizeAliases(aliases).filter((a) => a !== skill.slug)
        : skill.aliases;

    if (aliases !== undefined) {
      await assertNoSkillSlugOrAliasCollision({
        slug: skill.slug,
        aliases: nextAliases,
        excludeSkillId: skill._id,
        session,
      });
    }

    if (name !== undefined) skill.name = name;
    if (category !== undefined) skill.category = category;
    if (aliases !== undefined) skill.aliases = nextAliases;
    if (isActive !== undefined) skill.isActive = isActive;

    await skill.save({ session });

    await writeAudit(session, {
      actorId: adminId,
      action: 'skill_updated',
      targetType: 'skill',
      targetId: skill._id,
      meta: {
        slug: skill.slug,
        name: skill.name,
        category: skill.category,
        aliases: skill.aliases,
        isActive: skill.isActive,
      },
    });

    return {
      id: String(skill._id),
      slug: skill.slug,
      name: skill.name,
      category: skill.category,
      aliases: skill.aliases,
      isActive: skill.isActive,
    };
  });
}

export async function listAuditLogs({ page = 1, limit = 30 }) {
  const skip = (page - 1) * limit;
  const [rows, total] = await Promise.all([
    AuditLog.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments({}),
  ]);

  const actorIds = Array.from(new Set(rows.map((r) => String(r.actorId))));
  const actors =
    actorIds.length > 0
      ? await User.find({ _id: { $in: actorIds } })
          .select('_id name email accountStatus')
          .lean()
      : [];
  const actorMap = new Map(
    actors.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
      },
    ])
  );

  return {
    data: rows.map((r) => ({
      id: String(r._id),
      actorId: String(r.actorId),
      actor: actorMap.get(String(r.actorId)) || { id: String(r.actorId), name: 'Admin' },
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId ? String(r.targetId) : null,
      meta: r.meta || {},
      createdAt: r.createdAt,
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

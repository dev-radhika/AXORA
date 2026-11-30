import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { runInTransaction } from '../../lib/transaction.js';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { verifyPassword } from '../../lib/password.js';
import {
  disconnectUserSockets,
  evictUserFromProjectRoom,
} from '../../realtime/socket.js';
import { AuthToken } from '../auth/authToken.model.js';
import { Consent } from '../auth/consent.model.js';
import { Session } from '../auth/session.model.js';
import { Message } from '../chat/message.model.js';
import { Notification } from '../notifications/notification.model.js';
import { Profile } from '../profiles/profile.model.js';
import { Project } from '../projects/project.model.js';
import { Review } from '../reviews/review.model.js';
import { Block } from '../safety/block.model.js';
import { DeletionOutbox } from '../safety/deletionOutbox.model.js';
import { Task } from '../tasks/task.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';

async function verifyUserCurrentPassword(userId, suppliedPassword) {
  const user = await User.findById(userId).select('+passwordHash +googleId');
  if (!user || user.accountStatus === 'deleted') {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
  }

  if (!user.passwordHash) {
    throw new AppError(
      409,
      ERROR_CODES.PASSWORD_NOT_SET,
      'Set a password in Settings before completing this action.'
    );
  }

  if (!suppliedPassword || typeof suppliedPassword !== 'string') {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Current password is required.');
  }

  const valid = await verifyPassword(user.passwordHash, suppliedPassword);
  if (!valid) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Current password is incorrect.');
  }

  return user;
}

export function computeLedgerHmac(userId, keyBase64) {
  const key = Buffer.from(keyBase64, 'base64');
  return crypto.createHmac('sha256', key).update(String(userId)).digest('hex');
}

/**
 * Default external ledger adapter writing to a separate MongoDB connection (DELETION_LEDGER_URI).
 * Tests may inject a custom ledgerAdapter to test both delivery success and failure/retry.
 */
export function createMongoDeletionLedgerAdapter({ uri, keyBase64 }) {
  if (!uri || !keyBase64) {
    return null;
  }

  return {
    async recordDeletion({ userId, deletedAt }) {
      const conn = await mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: 5000,
      }).asPromise();
      try {
        const col = conn.collection('deleted_users');
        const hmac = computeLedgerHmac(userId, keyBase64);
        await col.updateOne(
          { userId: String(userId) },
          {
            $set: {
              userId: String(userId),
              userIdHmac: hmac,
              deletedAt: new Date(deletedAt),
              recordedAt: new Date(),
            },
          },
          { upsert: true }
        );
      } finally {
        await conn.close();
      }
    },
  };
}

/**
 * Sends all unsent DeletionOutbox entries to the external deletion ledger and sets sentAt
 * only after the external write succeeds (AC-PRV-2.5).
 */
export async function syncDeletionOutbox({ config, logger, ledgerAdapter } = {}) {
  const adapter =
    ledgerAdapter ||
    (config?.DELETION_LEDGER_URI && config?.DELETION_LEDGER_KEY
      ? createMongoDeletionLedgerAdapter({
          uri: config.DELETION_LEDGER_URI,
          keyBase64: config.DELETION_LEDGER_KEY,
        })
      : null);

  if (!adapter) {
    return { attempted: 0, sent: 0, failed: 0, skipped: true };
  }

  const pending = await DeletionOutbox.find({ sentAt: null }).sort({ createdAt: 1 }).lean();
  let sent = 0;
  let failed = 0;

  for (const entry of pending) {
    try {
      await adapter.recordDeletion({
        userId: String(entry.userId),
        deletedAt: entry.deletedAt,
      });
      await DeletionOutbox.updateOne(
        { _id: entry._id, sentAt: null },
        { $set: { sentAt: new Date() } }
      );
      sent += 1;
    } catch (err) {
      failed += 1;
      logger?.warn(
        { userId: String(entry.userId), err: err?.message },
        'Failed to deliver deletion outbox entry; will retry later'
      );
    }
  }

  return { attempted: pending.length, sent, failed, skipped: false };
}

/**
 * Core transactional anonymisation logic shared by DELETE /me and backup-restore replay (AC-PRV-2.6).
 */
export async function anonymiseUserInTransaction({
  userId,
  deletedAt = new Date(),
  enforceNoActiveOwnedProjects = true,
  recordOutbox = true,
  session,
}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const user = await User.findById(userObjId).session(session);
  if (!user) {
    return { alreadyDeleted: true, affectedActiveProjectIds: [] };
  }

  if (enforceNoActiveOwnedProjects) {
    const activeOwnedProjects = await Project.find({
      ownerId: userObjId,
      status: { $in: ['open', 'in_progress'] },
    })
      .select('_id title status')
      .session(session)
      .lean();

    if (activeOwnedProjects.length > 0) {
      throw new AppError(
        409,
        ERROR_CODES.OWNS_ACTIVE_PROJECT,
        'Complete or cancel your active projects before deleting your account.',
        {
          activeProjects: activeOwnedProjects.map((p) => ({
            id: String(p._id),
            title: p.title,
            status: p.status,
          })),
        }
      );
    }
  }

  // 1. Anonymise User document
  await User.updateOne(
    { _id: userObjId },
    {
      $set: {
        name: 'Deleted user',
        email: `deleted+${String(userObjId)}@deleted.invalid`,
        accountStatus: 'deleted',
        deletedAt,
      },
      $unset: {
        passwordHash: 1,
        googleId: 1,
      },
      $inc: {
        accessVersion: 1,
      },
    },
    { session }
  );

  // 2. Delete Profile, Session, AuthToken, Notification, and Block documents for this user
  await Promise.all([
    Profile.deleteMany({ userId: userObjId }, { session }),
    Session.deleteMany({ userId: userObjId }, { session }),
    AuthToken.deleteMany({ userId: userObjId }, { session }),
    Notification.deleteMany({ userId: userObjId }, { session }),
    Block.deleteMany(
      { $or: [{ blockerId: userObjId }, { blockedId: userObjId }] },
      { session }
    ),
  ]);

  // 3. Handle memberships on active projects (keep completed/cancelled team history)
  const activeMemberships = await ProjectMember.find({
    userId: userObjId,
    joinStatus: 'active',
  })
    .select('_id projectId')
    .session(session)
    .lean();

  const affectedActiveProjectIds = [];
  if (activeMemberships.length > 0) {
    const memberProjectIds = activeMemberships.map((m) => m.projectId);
    const activeProjects = await Project.find({
      _id: { $in: memberProjectIds },
      status: { $in: ['open', 'in_progress'] },
    })
      .select('_id')
      .session(session)
      .lean();

    const activeProjectIdSet = new Set(activeProjects.map((p) => String(p._id)));

    for (const p of activeProjects) {
      affectedActiveProjectIds.push(String(p._id));
      await ProjectMember.updateOne(
        { projectId: p._id, userId: userObjId, joinStatus: 'active' },
        { $set: { joinStatus: 'left', message: '' } },
        { session }
      );
      await Project.updateOne(
        { _id: p._id, memberCount: { $gt: 0 } },
        { $inc: { memberCount: -1 } },
        { session }
      );
      await Task.updateMany(
        { projectId: p._id, assigneeId: userObjId, status: { $ne: 'done' } },
        { $set: { assigneeId: null }, $inc: { version: 1 } },
        { session }
      );
    }

    // Clear request message text on non-active projects too without losing historical active membership
    const historicalIds = activeMemberships
      .filter((m) => !activeProjectIdSet.has(String(m.projectId)))
      .map((m) => m._id);
    if (historicalIds.length > 0) {
      await ProjectMember.updateMany(
        { _id: { $in: historicalIds } },
        { $set: { message: '' } },
        { session }
      );
    }
  }

  // 4. Cancel all pending join requests & invitations and clear personal request notes
  await ProjectMember.updateMany(
    { userId: userObjId, joinStatus: { $in: ['requested', 'invited'] } },
    { $set: { joinStatus: 'cancelled', message: '' } },
    { session }
  );

  // 5. Record DeletionOutbox entry inside the same transaction
  if (recordOutbox) {
    await DeletionOutbox.updateOne(
      { userId: userObjId },
      {
        $setOnInsert: {
          userId: userObjId,
          deletedAt,
          sentAt: null,
        },
      },
      { upsert: true, session }
    );
  }

  return { alreadyDeleted: false, affectedActiveProjectIds };
}

/**
 * Replays deletion ledger entries after a backup restore so deleted accounts
 * are idempotently re-anonymised (AC-PRV-2.6).
 */
export async function replayDeletionLedger({ entries = [], logger } = {}) {
  let replayed = 0;
  for (const entry of entries) {
    if (!entry?.userId) continue;
    await runInTransaction(async (session) => {
      await anonymiseUserInTransaction({
        userId: entry.userId,
        deletedAt: entry.deletedAt ? new Date(entry.deletedAt) : new Date(),
        enforceNoActiveOwnedProjects: false,
        recordOutbox: false,
        session,
      });
    });
    replayed += 1;
  }
  logger?.info({ replayed }, 'Deletion ledger replay completed');
  return { replayed };
}

export async function deleteUserAccount({
  userId,
  password,
  config,
  io,
  logger,
  ledgerAdapter,
}) {
  await verifyUserCurrentPassword(userId, password);

  const deletedAt = new Date();
  const { affectedActiveProjectIds } = await runInTransaction(async (session) =>
    anonymiseUserInTransaction({
      userId,
      deletedAt,
      enforceNoActiveOwnedProjects: true,
      recordOutbox: true,
      session,
    })
  );

  for (const projectId of affectedActiveProjectIds) {
    await evictUserFromProjectRoom(io, userId, projectId);
  }
  await disconnectUserSockets(io, userId);

  // Best-effort immediate outbox delivery; failures stay unsent for daily cleanup retry
  await syncDeletionOutbox({ config, logger, ledgerAdapter }).catch(() => {});
}

export async function exportUserData({ userId, currentPassword }) {
  const user = await verifyUserCurrentPassword(userId, currentPassword);
  const userObjId = user._id;

  const [
    profile,
    consents,
    projectsOwned,
    memberships,
    tasks,
    messages,
    reviewsWritten,
    notifications,
    blocks,
  ] = await Promise.all([
    Profile.findOne({ userId: userObjId }).lean(),
    Consent.find({ userId: userObjId }).sort({ acceptedAt: -1 }).lean(),
    Project.find({ ownerId: userObjId }).sort({ createdAt: -1 }).lean(),
    ProjectMember.find({ userId: userObjId }).sort({ createdAt: -1 }).lean(),
    Task.find({
      $or: [{ createdBy: userObjId }, { assigneeId: userObjId }],
    })
      .sort({ createdAt: -1 })
      .lean(),
    Message.find({ senderId: userObjId }).sort({ createdAt: -1 }).lean(),
    Review.find({ reviewerId: userObjId }).sort({ createdAt: -1 }).lean(),
    Notification.find({ userId: userObjId }).sort({ createdAt: -1 }).lean(),
    Block.find({ blockerId: userObjId }).sort({ createdAt: -1 }).lean(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    account: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      emailVerifiedAt: user.emailVerifiedAt || null,
      googleLinked: Boolean(user.googleId),
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveAt || null,
    },
    profile: profile
      ? {
          headline: profile.headline || '',
          bio: profile.bio || '',
          userType: profile.userType || null,
          skillIds: (profile.skillIds || []).map((id) => String(id)),
          interests: profile.interests || [],
          goals: profile.goals || [],
          experienceLevel: profile.experienceLevel || null,
          hoursPerWeek: profile.hoursPerWeek ?? null,
          availability: profile.availability || null,
          isDiscoverable: Boolean(profile.isDiscoverable),
          links: profile.links || {},
          ratingSum: profile.ratingSum || 0,
          ratingCount: profile.ratingCount || 0,
          updatedAt: profile.updatedAt,
        }
      : null,
    consents: consents.map((c) => ({
      termsVersion: c.termsVersion,
      privacyVersion: c.privacyVersion,
      ageConfirmed: Boolean(c.ageConfirmed),
      acceptedAt: c.acceptedAt,
    })),
    projectsOwned: projectsOwned.map((p) => ({
      id: String(p._id),
      title: p.title,
      description: p.description,
      domain: p.domain,
      status: p.status,
      requiredSkillIds: (p.requiredSkillIds || []).map((id) => String(id)),
      hoursPerWeek: p.hoursPerWeek,
      teamSize: p.teamSize,
      memberCount: p.memberCount,
      createdAt: p.createdAt,
      completedAt: p.completedAt || null,
    })),
    memberships: memberships.map((m) => ({
      id: String(m._id),
      projectId: String(m.projectId),
      role: m.role,
      joinStatus: m.joinStatus,
      message: m.message || '',
      createdAt: m.createdAt,
      joinedAt: m.joinedAt || null,
    })),
    tasks: tasks.map((t) => ({
      id: String(t._id),
      projectId: String(t.projectId),
      title: t.title,
      description: t.description || '',
      status: t.status,
      deadline: t.deadline || null,
      createdByMe: String(t.createdBy) === String(userObjId),
      assignedToMe: t.assigneeId ? String(t.assigneeId) === String(userObjId) : false,
      createdAt: t.createdAt,
    })),
    messages: messages.map((m) => ({
      id: String(m._id),
      projectId: String(m.projectId),
      seq: m.seq,
      text: m.deletedAt ? null : m.text,
      deletedAt: m.deletedAt || null,
      createdAt: m.createdAt,
    })),
    reviewsWritten: reviewsWritten.map((r) => ({
      id: String(r._id),
      projectId: String(r.projectId),
      revieweeId: String(r.revieweeId),
      rating: r.rating,
      comment: r.comment || '',
      createdAt: r.createdAt,
    })),
    notifications: notifications.map((n) => ({
      id: String(n._id),
      type: n.type,
      readAt: n.readAt || null,
      createdAt: n.createdAt,
    })),
    blocks: blocks.map((b) => ({
      blockedUserId: String(b.blockedId),
      createdAt: b.createdAt,
    })),
  };
}

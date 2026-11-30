import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { withTransaction } from '../../lib/transaction.js';
import { Project } from '../projects/project.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { Block } from './block.model.js';

/**
 * Shared bidirectional block check used by profiles, projects, matching, and team services.
 */
export async function isBlocked(userAId, userBId, session = undefined) {
  if (!userAId || !userBId) return false;
  const a = String(userAId);
  const b = String(userBId);
  if (a === b) return false;

  const query = Block.exists({
    $or: [
      { blockerId: a, blockedId: b },
      { blockerId: b, blockedId: a },
    ],
  });
  if (session) query.session(session);
  const found = await query;
  return Boolean(found);
}

/**
 * Returns the set of user IDs blocked in either direction relative to userId.
 */
export async function getBlockedUserIds(userId) {
  const rows = await Block.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  })
    .select('blockerId blockedId')
    .lean();

  const ids = new Set();
  const me = String(userId);
  for (const row of rows) {
    const other = String(row.blockerId) === me ? String(row.blockedId) : String(row.blockerId);
    ids.add(other);
  }
  return Array.from(ids);
}

export async function blockUser(blockerId, blockedId) {
  if (String(blockerId) === String(blockedId)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'You cannot block yourself.');
  }

  const target = await User.findById(blockedId).select('accountStatus').lean();
  if (!target || target.accountStatus === 'deleted') {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
  }

  const blockerObjId = new mongoose.Types.ObjectId(blockerId);
  const blockedObjId = new mongoose.Types.ObjectId(blockedId);

  await withTransaction(async (session) => {
    await Block.updateOne(
      { blockerId: blockerObjId, blockedId: blockedObjId },
      { $setOnInsert: { blockerId: blockerObjId, blockedId: blockedObjId } },
      { upsert: true, session }
    );

    // Concurrency guard for simultaneous accept transactions per database_schema.md §3.5
    await User.updateMany(
      { _id: { $in: [blockerObjId, blockedObjId] } },
      { $inc: { accessVersion: 1 } },
      { session }
    );

    // Cancel pending requests/invites between projects owned by blocker and blocked user (and vice versa)
    const [blockerProjects, blockedProjects] = await Promise.all([
      Project.find({ ownerId: blockerObjId }).select('_id').session(session).lean(),
      Project.find({ ownerId: blockedObjId }).select('_id').session(session).lean(),
    ]);

    const now = new Date();
    const cancelConditions = [];
    if (blockerProjects.length > 0) {
      cancelConditions.push({
        projectId: { $in: blockerProjects.map((p) => p._id) },
        userId: blockedObjId,
        joinStatus: { $in: ['requested', 'invited'] },
      });
    }
    if (blockedProjects.length > 0) {
      cancelConditions.push({
        projectId: { $in: blockedProjects.map((p) => p._id) },
        userId: blockerObjId,
        joinStatus: { $in: ['requested', 'invited'] },
      });
    }

    if (cancelConditions.length > 0) {
      await ProjectMember.updateMany(
        { $or: cancelConditions },
        {
          $set: { joinStatus: 'cancelled', endedAt: now, respondedAt: now },
          $push: {
            history: {
              $each: [{ status: 'cancelled', at: now, byUserId: blockerObjId }],
              $slice: -20,
            },
          },
        },
        { session }
      );
    }
  });
}

export async function unblockUser(blockerId, blockedId) {
  await Block.deleteOne({ blockerId, blockedId });
}

export async function listBlockedUsers(blockerId) {
  const rows = await Block.find({ blockerId })
    .sort({ createdAt: -1 })
    .populate('blockedId', 'name accountStatus')
    .lean();

  return rows
    .filter((row) => row.blockedId && row.blockedId.accountStatus !== 'deleted')
    .map((row) => ({
      id: String(row.blockedId._id),
      name: row.blockedId.name,
      blockedAt: row.createdAt,
    }));
}

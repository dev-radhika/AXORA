import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { Project } from '../projects/project.model.js';
import { User } from '../users/user.model.js';
import { Notification } from './notification.model.js';

/**
 * Inserts one or more notifications inside an optional MongoDB transaction session.
 * Call emitNotifications(io, docs) AFTER the transaction commits per architecture.md §8.
 */
export async function createNotifications(entries, { session } = {}) {
  const validEntries = (entries || []).filter((e) => e && e.userId && e.type);
  if (validEntries.length === 0) return [];

  const docs = validEntries.map((entry) => ({
    userId: new mongoose.Types.ObjectId(entry.userId),
    type: entry.type,
    data: {
      ...(entry.data?.projectId
        ? { projectId: new mongoose.Types.ObjectId(entry.data.projectId) }
        : {}),
      ...(entry.data?.actorId
        ? { actorId: new mongoose.Types.ObjectId(entry.data.actorId) }
        : {}),
      ...(entry.data?.entityId
        ? { entityId: new mongoose.Types.ObjectId(entry.data.entityId) }
        : {}),
    },
    readAt: null,
  }));

  if (session) {
    return Notification.insertMany(docs, { session });
  }
  return Notification.insertMany(docs);
}

/**
 * Hydrates raw Notification documents with safe actor & project summary fields.
 */
export async function serializeNotifications(rawDocs) {
  if (!rawDocs || rawDocs.length === 0) return [];

  const actorIds = new Set();
  const projectIds = new Set();
  for (const doc of rawDocs) {
    if (doc.data?.actorId) actorIds.add(String(doc.data.actorId));
    if (doc.data?.projectId) projectIds.add(String(doc.data.projectId));
  }

  const [actors, projects] = await Promise.all([
    actorIds.size > 0
      ? User.find({ _id: { $in: Array.from(actorIds) } })
          .select('_id name accountStatus')
          .lean()
      : [],
    projectIds.size > 0
      ? Project.find({ _id: { $in: Array.from(projectIds) } })
          .select('_id title isHidden')
          .lean()
      : [],
  ]);

  const actorMap = new Map(
    actors.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
      },
    ])
  );
  const projectMap = new Map(
    projects.map((p) => [
      String(p._id),
      {
        id: String(p._id),
        title: p.isHidden ? 'Unavailable project' : p.title,
      },
    ])
  );

  return rawDocs.map((doc) => {
    const actorId = doc.data?.actorId ? String(doc.data.actorId) : null;
    const projectId = doc.data?.projectId ? String(doc.data.projectId) : null;
    const entityId = doc.data?.entityId ? String(doc.data.entityId) : null;
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      type: doc.type,
      data: {
        projectId,
        actorId,
        entityId,
      },
      actor: actorId ? actorMap.get(actorId) || { id: actorId, name: 'Deleted user' } : null,
      project: projectId ? projectMap.get(projectId) || null : null,
      readAt: doc.readAt || null,
      createdAt: doc.createdAt,
    };
  });
}

/**
 * Pushes newly committed notifications to connected Socket.IO user rooms.
 */
export async function emitNotifications(io, docs) {
  if (!io || !docs || docs.length === 0) return;
  try {
    const serialized = await serializeNotifications(docs);
    for (const item of serialized) {
      io.to(`user:${item.userId}`).emit('notification:new', item);
    }
  } catch {
    // Non-fatal: notifications are already persisted and will load on next fetch (AC-NTF-1.5)
  }
}

export async function listNotifications(userId, { cursor, limit = 20 }) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const filter = { userId: userObjId };
  if (cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const [rows, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean(),
    Notification.countDocuments({ userId: userObjId, readAt: null }),
  ]);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && pageRows.length > 0 ? String(pageRows[pageRows.length - 1]._id) : null;

  const data = await serializeNotifications(pageRows);
  return {
    data,
    meta: {
      nextCursor,
      unreadCount,
    },
  };
}

export async function markNotificationRead(userId, notificationId) {
  const updated = await Notification.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(notificationId),
      userId: new mongoose.Types.ObjectId(userId),
    },
    { $set: { readAt: new Date() } },
    { returnDocument: 'after' }
  ).lean();

  if (!updated) {
    // Own only per AC-NTF-1.4 — return 404 so other users' notification IDs are never disclosed
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Notification not found.');
  }
}

export async function markAllNotificationsRead(userId) {
  await Notification.updateMany(
    { userId: new mongoose.Types.ObjectId(userId), readAt: null },
    { $set: { readAt: new Date() } }
  );
}

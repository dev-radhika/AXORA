import mongoose from 'mongoose';
import { runInTransaction } from '../../lib/transaction.js';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { Project } from '../projects/project.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { ChatCounter } from './chatCounter.model.js';
import { Message } from './message.model.js';

export async function serializeMessages(docs) {
  if (!docs || docs.length === 0) return [];

  const senderIds = Array.from(new Set(docs.map((d) => String(d.senderId))));
  const users = await User.find({ _id: { $in: senderIds } })
    .select('_id name accountStatus')
    .lean();

  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: u.accountStatus === 'deleted' ? 'Deleted user' : u.name,
      },
    ])
  );

  return docs.map((doc) => {
    const senderId = String(doc.senderId);
    const deleted = doc.deletedAt != null;
    const hidden = !deleted && Boolean(doc.isHidden);
    return {
      id: String(doc._id),
      projectId: String(doc.projectId),
      senderId,
      sender: userMap.get(senderId) || { id: senderId, name: 'Deleted user' },
      seq: doc.seq,
      text: deleted || hidden ? null : doc.text,
      deleted,
      hidden,
      deletedAt: doc.deletedAt || null,
      clientMessageId: doc.clientMessageId,
      createdAt: doc.createdAt,
    };
  });
}

async function assertActiveProjectMember(projectId, userId, { session } = {}) {
  const project = await Project.findById(projectId)
    .select('_id status isHidden title')
    .session(session || null)
    .lean();

  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }

  const membership = await ProjectMember.findOne({
    projectId: project._id,
    userId: new mongoose.Types.ObjectId(userId),
    joinStatus: 'active',
  })
    .session(session || null)
    .lean();

  if (!membership) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Only active team members can access project chat.');
  }

  return { project, membership };
}

export async function listProjectMessages({ projectId, userId, limit = 50, beforeSeq, afterSeq }) {
  await assertActiveProjectMember(projectId, userId);

  const projectObjId = new mongoose.Types.ObjectId(projectId);
  const counter = await ChatCounter.findById(projectObjId).lean();
  const lastSeq = counter?.lastSeq || 0;

  if (afterSeq !== undefined) {
    const rows = await Message.find({
      projectId: projectObjId,
      seq: { $gt: afterSeq },
    })
      .sort({ seq: 1 })
      .limit(limit + 1)
      .lean();

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const data = await serializeMessages(pageRows);

    return {
      data,
      meta: {
        hasMore,
        lastSeq,
      },
    };
  }

  const filter = { projectId: projectObjId };
  if (beforeSeq !== undefined) {
    filter.seq = { $lt: beforeSeq };
  }

  const rows = await Message.find(filter)
    .sort({ seq: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  pageRows.reverse();
  const data = await serializeMessages(pageRows);

  return {
    data,
    meta: {
      hasMore,
      lastSeq,
    },
  };
}

export async function sendProjectMessage({ projectId, userId, text, clientMessageId, io }) {
  const projectObjId = new mongoose.Types.ObjectId(projectId);
  const userObjId = new mongoose.Types.ObjectId(userId);

  let created = false;
  let savedDoc = null;

  try {
    const result = await runInTransaction(async (session) => {
      const { project } = await assertActiveProjectMember(projectId, userId, { session });

      if (project.status !== 'open' && project.status !== 'in_progress') {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'This project is closed. New messages cannot be sent.'
        );
      }

      const existing = await Message.findOne({
        projectId: projectObjId,
        senderId: userObjId,
        clientMessageId,
      })
        .session(session)
        .lean();

      if (existing) {
        return { doc: existing, created: false };
      }

      const counter = await ChatCounter.findOneAndUpdate(
        { _id: projectObjId },
        { $inc: { lastSeq: 1 } },
        { upsert: true, returnDocument: 'after', session }
      );

      const [createdDoc] = await Message.create(
        [
          {
            projectId: projectObjId,
            senderId: userObjId,
            seq: counter.lastSeq,
            text,
            clientMessageId,
            deletedAt: null,
            isHidden: false,
            createdAt: new Date(),
          },
        ],
        { session }
      );

      return { doc: createdDoc.toObject(), created: true };
    });

    savedDoc = result.doc;
    created = result.created;
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await Message.findOne({
        projectId: projectObjId,
        senderId: userObjId,
        clientMessageId,
      }).lean();
      if (existing) {
        savedDoc = existing;
        created = false;
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }

  const [serialized] = await serializeMessages([savedDoc]);

  if (created && io) {
    io.to(`project:${String(projectId)}`).emit('chat:message', serialized);
  }

  return { message: serialized, created };
}

export async function deleteProjectMessage({ messageId, userId, io }) {
  const existing = await Message.findById(messageId).lean();
  if (!existing) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Message not found.');
  }

  const membership = await ProjectMember.findOne({
    projectId: existing.projectId,
    userId: new mongoose.Types.ObjectId(userId),
    joinStatus: 'active',
  }).lean();

  if (!membership) {
    // Non-member receives 404 on direct message ID per security rules / AC-CHT-2.2
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Message not found.');
  }

  if (String(existing.senderId) !== String(userId)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You can only delete your own messages.');
  }

  const now = new Date();
  const updated = await Message.findByIdAndUpdate(
    messageId,
    {
      $set: { deletedAt: now },
      $unset: { text: 1 },
    },
    { returnDocument: 'after' }
  ).lean();

  const [serialized] = await serializeMessages([updated]);

  if (io) {
    io.to(`project:${String(existing.projectId)}`).emit('chat:updated', serialized);
  }

  return serialized;
}

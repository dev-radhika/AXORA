import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { Message } from '../chat/message.model.js';
import { Profile } from '../profiles/profile.model.js';
import { Project } from '../projects/project.model.js';
import { Review } from '../reviews/review.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';
import { isBlocked } from './block.service.js';
import { Report } from './report.model.js';

export async function createSkillRequestReport({ reporterId, reason, details }) {
  const trimmed = String(details || '').trim();
  if (!trimmed) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Provide the name of the missing skill.',
      [{ field: 'details', issue: 'Skill name is required' }]
    );
  }

  const report = await Report.create({
    reporterId,
    targetType: 'skill_request',
    reason: reason || 'other',
    details: trimmed,
    snapshot: { requestedSkill: trimmed },
    status: 'open',
  });

  return {
    id: String(report._id),
    targetType: report.targetType,
    status: report.status,
    createdAt: report.createdAt,
  };
}

async function buildVisibleTargetSnapshot({ reporterId, targetType, targetId }) {
  if (!targetId) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'targetId is required for this report type.',
      [{ field: 'targetId', issue: 'Required' }]
    );
  }

  if (targetType === 'user') {
    if (String(reporterId) === String(targetId)) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'You cannot report your own account.');
    }
    const [targetUser, blocked] = await Promise.all([
      User.findById(targetId).select('_id name accountStatus createdAt').lean(),
      isBlocked(reporterId, targetId),
    ]);
    if (!targetUser || targetUser.accountStatus === 'deleted' || blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
    }
    const profile = await Profile.findOne({ userId: targetUser._id })
      .select('headline bio skillIds interests links')
      .lean();
    return {
      userId: String(targetUser._id),
      name: targetUser.name,
      accountStatus: targetUser.accountStatus,
      headline: profile?.headline || '',
      bio: profile?.bio || '',
      skillIds: (profile?.skillIds || []).map((id) => String(id)),
      links: profile?.links || {},
      capturedAt: new Date().toISOString(),
    };
  }

  if (targetType === 'project') {
    const project = await Project.findById(targetId)
      .select('_id ownerId title description domain requiredSkillIds status isHidden createdAt')
      .lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    const blocked = await isBlocked(reporterId, project.ownerId);
    if (blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    return {
      projectId: String(project._id),
      ownerId: String(project.ownerId),
      title: project.title,
      description: project.description,
      domain: project.domain,
      status: project.status,
      requiredSkillIds: (project.requiredSkillIds || []).map((id) => String(id)),
      capturedAt: new Date().toISOString(),
    };
  }

  if (targetType === 'message') {
    const message = await Message.findById(targetId).lean();
    if (!message || message.deletedAt != null || message.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Message not found.');
    }
    const isMember = await ProjectMember.exists({
      projectId: message.projectId,
      userId: new mongoose.Types.ObjectId(reporterId),
      joinStatus: 'active',
    });
    if (!isMember) {
      // Visibility check per AC-SAF-1.2: non-member cannot report project chat messages
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Message not found.');
    }
    const sender = await User.findById(message.senderId).select('_id name accountStatus').lean();
    return {
      messageId: String(message._id),
      projectId: String(message.projectId),
      senderId: String(message.senderId),
      senderName: sender && sender.accountStatus !== 'deleted' ? sender.name : 'Deleted user',
      seq: message.seq,
      text: message.text,
      createdAt: message.createdAt,
      capturedAt: new Date().toISOString(),
    };
  }

  if (targetType === 'review') {
    const review = await Review.findById(targetId).lean();
    if (!review || review.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Review not found.');
    }
    const [reviewee, blocked] = await Promise.all([
      User.findById(review.revieweeId).select('_id name accountStatus').lean(),
      isBlocked(reporterId, review.revieweeId),
    ]);
    if (!reviewee || reviewee.accountStatus === 'deleted' || blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Review not found.');
    }
    return {
      reviewId: String(review._id),
      projectId: String(review.projectId),
      reviewerId: String(review.reviewerId),
      revieweeId: String(review.revieweeId),
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      capturedAt: new Date().toISOString(),
    };
  }

  throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Unsupported report target type.');
}

export async function createContentReport({ reporterId, targetType, targetId, reason, details }) {
  const snapshot = await buildVisibleTargetSnapshot({ reporterId, targetType, targetId });

  const reporterObjId = new mongoose.Types.ObjectId(reporterId);
  const targetObjId = new mongoose.Types.ObjectId(targetId);

  const existingOpen = await Report.findOne({
    reporterId: reporterObjId,
    targetType,
    targetId: targetObjId,
    status: 'open',
  }).lean();

  if (existingOpen) {
    return {
      report: {
        id: String(existingOpen._id),
        targetType: existingOpen.targetType,
        targetId: String(existingOpen.targetId),
        status: existingOpen.status,
        createdAt: existingOpen.createdAt,
      },
      created: false,
    };
  }

  try {
    const created = await Report.create({
      reporterId: reporterObjId,
      targetType,
      targetId: targetObjId,
      reason,
      details: String(details || '').trim(),
      snapshot,
      status: 'open',
    });

    return {
      report: {
        id: String(created._id),
        targetType: created.targetType,
        targetId: String(created.targetId),
        status: created.status,
        createdAt: created.createdAt,
      },
      created: true,
    };
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await Report.findOne({
        reporterId: reporterObjId,
        targetType,
        targetId: targetObjId,
        status: 'open',
      }).lean();
      if (existing) {
        return {
          report: {
            id: String(existing._id),
            targetType: existing.targetType,
            targetId: String(existing.targetId),
            status: existing.status,
            createdAt: existing.createdAt,
          },
          created: false,
        };
      }
    }
    throw err;
  }
}

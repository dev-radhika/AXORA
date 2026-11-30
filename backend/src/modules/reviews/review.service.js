import mongoose from 'mongoose';
import { runInTransaction } from '../../lib/transaction.js';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import {
  createNotifications,
  emitNotifications,
} from '../notifications/notification.service.js';
import { Profile } from '../profiles/profile.model.js';
import { Project } from '../projects/project.model.js';
import { User } from '../users/user.model.js';
import { Review } from './review.model.js';

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export async function getEligibleReviews({ projectId, reviewerId }) {
  const project = await Project.findById(projectId)
    .select('_id title status completedAt membersAtCompletion isHidden')
    .lean();

  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }

  const memberIds = (project.membersAtCompletion || []).map((id) => String(id));
  const viewerInCompletion = memberIds.includes(String(reviewerId));

  if (project.status !== 'completed') {
    throw new AppError(
      409,
      ERROR_CODES.NOT_ELIGIBLE,
      'Reviews are only available after a project is completed.'
    );
  }

  if (!viewerInCompletion) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      'Only members who were on the team at completion can access project reviews.'
    );
  }

  const completedAt = project.completedAt ? new Date(project.completedAt) : null;
  const deadline = completedAt ? new Date(completedAt.getTime() + REVIEW_WINDOW_MS) : null;
  const windowOpen = Boolean(deadline && Date.now() <= deadline.getTime());

  if (memberIds.length < 2) {
    return {
      project: {
        id: String(project._id),
        title: project.title,
        status: project.status,
        completedAt,
      },
      deadline,
      windowOpen,
      singleMemberProject: true,
      teammates: [],
    };
  }

  const otherIds = memberIds.filter((id) => id !== String(reviewerId));
  const [users, existingReviews] = await Promise.all([
    User.find({ _id: { $in: otherIds } })
      .select('_id name accountStatus')
      .lean(),
    Review.find({
      projectId: project._id,
      reviewerId: new mongoose.Types.ObjectId(reviewerId),
    })
      .select('revieweeId rating comment createdAt')
      .lean(),
  ]);

  const reviewByReviewee = new Map(
    existingReviews.map((r) => [
      String(r.revieweeId),
      {
        id: String(r._id),
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      },
    ])
  );

  const teammates = users
    .filter((u) => u.accountStatus !== 'deleted')
    .map((u) => {
      const id = String(u._id);
      const existing = reviewByReviewee.get(id) || null;
      return {
        id,
        name: u.name,
        reviewed: Boolean(existing),
        review: existing,
        canReview: windowOpen && !existing,
      };
    });

  return {
    project: {
      id: String(project._id),
      title: project.title,
      status: project.status,
      completedAt,
    },
    deadline,
    windowOpen,
    singleMemberProject: false,
    teammates,
  };
}

export async function createProjectReview({ projectId, reviewerId, revieweeId, rating, comment, io }) {
  if (String(reviewerId) === String(revieweeId)) {
    throw new AppError(409, ERROR_CODES.NOT_ELIGIBLE, 'You cannot review yourself.');
  }

  let createdReview = null;
  let committedNotifications = [];

  try {
    await runInTransaction(async (session) => {
      const project = await Project.findById(projectId)
        .select('_id title status completedAt membersAtCompletion isHidden')
        .session(session)
        .lean();

      if (!project || project.isHidden) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
      }

      if (project.status !== 'completed' || !project.completedAt) {
        throw new AppError(
          409,
          ERROR_CODES.NOT_ELIGIBLE,
          'Reviews are only available after a project is completed.'
        );
      }

      const memberIds = (project.membersAtCompletion || []).map((id) => String(id));
      if (memberIds.length < 2) {
        throw new AppError(
          409,
          ERROR_CODES.NOT_ELIGIBLE,
          'Projects with only one member at completion cannot be reviewed.'
        );
      }

      if (!memberIds.includes(String(reviewerId))) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only members who were on the team at completion can submit reviews.'
        );
      }

      if (!memberIds.includes(String(revieweeId))) {
        throw new AppError(
          409,
          ERROR_CODES.NOT_ELIGIBLE,
          'That person was not a member of the project when it was completed.'
        );
      }

      const deadlineMs = new Date(project.completedAt).getTime() + REVIEW_WINDOW_MS;
      if (Date.now() > deadlineMs) {
        throw new AppError(
          409,
          ERROR_CODES.NOT_ELIGIBLE,
          'The 30-day review window for this project has closed.'
        );
      }

      const reviewee = await User.findById(revieweeId)
        .select('_id name accountStatus')
        .session(session)
        .lean();

      if (!reviewee || reviewee.accountStatus === 'deleted') {
        throw new AppError(
          409,
          ERROR_CODES.NOT_ELIGIBLE,
          'This account has been deleted and cannot be reviewed.'
        );
      }

      const [reviewDoc] = await Review.create(
        [
          {
            projectId: project._id,
            reviewerId: new mongoose.Types.ObjectId(reviewerId),
            revieweeId: new mongoose.Types.ObjectId(revieweeId),
            rating,
            comment: comment || '',
            isHidden: false,
          },
        ],
        { session }
      );

      await Profile.updateOne(
        { userId: new mongoose.Types.ObjectId(revieweeId) },
        { $inc: { ratingSum: rating, ratingCount: 1 } },
        { session }
      );

      committedNotifications = await createNotifications(
        [
          {
            userId: revieweeId,
            type: 'review_received',
            data: {
              projectId: project._id,
              actorId: reviewerId,
              entityId: reviewDoc._id,
            },
          },
        ],
        { session }
      );

      createdReview = {
        id: String(reviewDoc._id),
        projectId: String(reviewDoc.projectId),
        reviewerId: String(reviewDoc.reviewerId),
        revieweeId: String(reviewDoc.revieweeId),
        rating: reviewDoc.rating,
        comment: reviewDoc.comment,
        createdAt: reviewDoc.createdAt,
      };
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        409,
        ERROR_CODES.ALREADY_EXISTS,
        'You have already reviewed this teammate for this project.'
      );
    }
    throw err;
  }

  await emitNotifications(io, committedNotifications);
  return createdReview;
}

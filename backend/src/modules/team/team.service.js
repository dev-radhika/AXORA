import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { withTransaction } from '../../lib/transaction.js';
import { evictUserFromProjectRoom } from '../../realtime/socket.js';
import { computeInviteMatchSnapshot } from '../matching/matching.service.js';
import { createNotifications, emitNotifications } from '../notifications/notification.service.js';
import { computeReputationScore, Profile } from '../profiles/profile.model.js';
import { Project } from '../projects/project.model.js';
import { isBlocked } from '../safety/block.service.js';
import { Task } from '../tasks/task.model.js';
import { User } from '../users/user.model.js';
import { ProjectMember } from './projectMember.model.js';

const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const RE_REQUESTABLE_STATUSES = ['withdrawn', 'left', 'declined', 'cancelled', 'rejected'];
const RE_INVITABLE_STATUSES = ['withdrawn', 'left', 'declined', 'cancelled', 'rejected', 'removed'];
const LIVE_STATUSES = new Set(['active', 'requested', 'invited']);

function serializeMembershipRow(row, { userMap, profileMap, projectMap, ownerMap } = {}) {
  const uid = String(row.userId);
  const pid = String(row.projectId);
  const userDoc = userMap?.get(uid);
  const profileDoc = profileMap?.get(uid);
  const projDoc = projectMap?.get(pid);
  const ownerDoc = projDoc ? ownerMap?.get(String(projDoc.ownerId)) : null;

  return {
    id: String(row._id),
    projectId: pid,
    userId: uid,
    role: row.role,
    joinStatus: row.joinStatus,
    source: row.source,
    message: row.message || '',
    matchSnapshot: row.matchSnapshot || null,
    requestedAt: row.requestedAt || null,
    respondedAt: row.respondedAt || null,
    joinedAt: row.joinedAt || null,
    endedAt: row.endedAt || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(userDoc
      ? {
          user: {
            id: uid,
            name: userDoc.accountStatus === 'deleted' ? 'Deleted user' : userDoc.name,
            headline: profileDoc?.headline || '',
            reputation: {
              score: computeReputationScore(
                profileDoc?.ratingSum || 0,
                profileDoc?.ratingCount || 0
              ),
              count: profileDoc?.ratingCount || 0,
            },
          },
        }
      : {}),
    ...(projDoc
      ? {
          project: {
            id: pid,
            title: projDoc.isHidden ? 'Unavailable project' : projDoc.title,
            domain: projDoc.domain,
            status: projDoc.status,
            memberCount: projDoc.memberCount,
            teamSize: projDoc.teamSize,
            isRecruiting: Boolean(projDoc.isRecruiting),
            owner: ownerDoc
              ? {
                  id: String(ownerDoc._id),
                  name: ownerDoc.accountStatus === 'deleted' ? 'Deleted user' : ownerDoc.name,
                }
              : { id: String(projDoc.ownerId), name: 'Deleted user' },
          },
        }
      : {}),
  };
}

export async function sendJoinRequest(userId, projectId, { message } = {}, { io } = {}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);

  const profile = await Profile.findOne({ userId: userObjId }).lean();
  if (!profile || !profile.isComplete) {
    throw new AppError(
      422,
      ERROR_CODES.PROFILE_INCOMPLETE,
      'Complete your profile before requesting to join a project.'
    );
  }

  let membershipDoc;
  let notifications = [];

  try {
    const result = await withTransaction(async (session) => {
      const project = await Project.findById(projectObjId).session(session).lean();
      if (!project || project.isHidden) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
      }

      if (String(project.ownerId) === String(userId)) {
        throw new AppError(409, ERROR_CODES.ALREADY_EXISTS, 'You already own this project.');
      }

      if (await isBlocked(userId, project.ownerId, session)) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
      }

      const existing = await ProjectMember.findOne({
        projectId: projectObjId,
        userId: userObjId,
      })
        .session(session)
        .lean();

      if (existing && LIVE_STATUSES.has(existing.joinStatus)) {
        throw new AppError(
          409,
          ERROR_CODES.ALREADY_EXISTS,
          'You already have an active request, invitation, or membership on this project.'
        );
      }

      if (project.status !== 'open' && project.status !== 'in_progress') {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'This project is closed and no longer accepts join requests.'
        );
      }
      if (!project.isRecruiting) {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'This project is not currently recruiting new members.'
        );
      }
      if (project.memberCount >= project.teamSize) {
        throw new AppError(409, ERROR_CODES.PROJECT_FULL, 'This project team is full.');
      }

      // Enforce persistent restrictions regardless of current terminal status (AC-TEAM-1.5, 1.6, 1.7)
      if (existing?.removedAt) {
        throw new AppError(
          409,
          ERROR_CODES.INVITE_REQUIRED,
          'Joining this project requires an invitation from the project owner.'
        );
      }
      if (existing?.rejectedAt) {
        const canRequestAt = new Date(existing.rejectedAt.getTime() + COOLDOWN_MS);
        if (canRequestAt.getTime() > Date.now()) {
          throw new AppError(
            409,
            ERROR_CODES.REQUEST_COOLDOWN,
            'You can send another request after the 7-day cooldown period.',
            { canRequestAt: canRequestAt.toISOString() }
          );
        }
      }

      const now = new Date();
      let saved;
      if (!existing) {
        const [created] = await ProjectMember.create(
          [
            {
              projectId: projectObjId,
              userId: userObjId,
              role: 'member',
              joinStatus: 'requested',
              source: 'request',
              message: message || undefined,
              requestedAt: now,
              history: [{ status: 'requested', at: now, byUserId: userObjId }],
            },
          ],
          { session }
        );
        saved = created.toObject();
      } else {
        saved = await ProjectMember.findOneAndUpdate(
          {
            _id: existing._id,
            joinStatus: { $in: RE_REQUESTABLE_STATUSES },
          },
          {
            $set: {
              joinStatus: 'requested',
              source: 'request',
              message: message || undefined,
              requestedAt: now,
              respondedAt: null,
              endedAt: null,
            },
            $push: {
              history: {
                $each: [{ status: 'requested', at: now, byUserId: userObjId }],
                $slice: -20,
              },
            },
          },
          { session, returnDocument: 'after', runValidators: true }
        ).lean();

        if (!saved) {
          throw new AppError(
            409,
            ERROR_CODES.ALREADY_EXISTS,
            'A join request for this project is already in progress.'
          );
        }
      }

      const createdNotifs = await createNotifications(
        [
          {
            userId: project.ownerId,
            type: 'join_requested',
            data: {
              projectId: projectObjId,
              actorId: userObjId,
              entityId: saved._id,
            },
          },
        ],
        { session }
      );

      return { saved, createdNotifs };
    });

    membershipDoc = result.saved;
    notifications = result.createdNotifs;
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        409,
        ERROR_CODES.ALREADY_EXISTS,
        'You already have an active request, invitation, or membership on this project.'
      );
    }
    throw err;
  }

  await emitNotifications(io, notifications);
  return serializeMembershipRow(membershipDoc);
}

export async function sendInvitation(ownerId, projectId, { userId: targetUserId, message }, { io } = {}) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);
  const targetObjId = new mongoose.Types.ObjectId(targetUserId);

  let membershipDoc;
  let notifications = [];

  try {
    const result = await withTransaction(async (session) => {
      const project = await Project.findById(projectObjId).session(session).lean();
      if (!project || project.isHidden) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
      }
      if (String(project.ownerId) !== String(ownerId)) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only the project owner can invite teammates.'
        );
      }
      if (String(targetUserId) === String(ownerId)) {
        throw new AppError(422, ERROR_CODES.NOT_ELIGIBLE, 'You cannot invite yourself.');
      }

      const [targetUser, targetProfile] = await Promise.all([
        User.findById(targetObjId).select('_id accountStatus emailVerifiedAt').session(session).lean(),
        Profile.findOne({ userId: targetObjId }).session(session).lean(),
      ]);

      if (!targetUser || targetUser.accountStatus === 'deleted') {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
      }

      if (await isBlocked(ownerId, targetUserId, session)) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
      }

      // Invitee must pass match eligibility (AC-TEAM-3.3)
      if (
        targetUser.accountStatus !== 'active' ||
        !targetUser.emailVerifiedAt ||
        !targetProfile?.matchEligible
      ) {
        throw new AppError(
          422,
          ERROR_CODES.NOT_ELIGIBLE,
          'This user is not currently eligible to receive project invitations.'
        );
      }

      if (project.status !== 'open' && project.status !== 'in_progress') {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'Closed projects cannot send invitations.'
        );
      }
      if (!project.isRecruiting) {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'Turn recruiting on to send new invitations.'
        );
      }
      if (project.memberCount >= project.teamSize) {
        throw new AppError(409, ERROR_CODES.PROJECT_FULL, 'This project team is full.');
      }

      const existing = await ProjectMember.findOne({
        projectId: projectObjId,
        userId: targetObjId,
      })
        .session(session)
        .lean();

      if (existing && LIVE_STATUSES.has(existing.joinStatus)) {
        throw new AppError(
          409,
          ERROR_CODES.ALREADY_EXISTS,
          'This user already has a pending request, invitation, or active membership.'
        );
      }

      const now = new Date();
      const matchSnapshot = computeInviteMatchSnapshot(project, targetProfile);
      let saved;

      if (!existing) {
        const [created] = await ProjectMember.create(
          [
            {
              projectId: projectObjId,
              userId: targetObjId,
              role: 'member',
              joinStatus: 'invited',
              source: 'invite',
              message: message || undefined,
              matchSnapshot,
              requestedAt: now,
              history: [{ status: 'invited', at: now, byUserId: ownerObjId }],
            },
          ],
          { session }
        );
        saved = created.toObject();
      } else {
        saved = await ProjectMember.findOneAndUpdate(
          {
            _id: existing._id,
            joinStatus: { $in: RE_INVITABLE_STATUSES },
          },
          {
            $set: {
              joinStatus: 'invited',
              source: 'invite',
              message: message || undefined,
              matchSnapshot,
              requestedAt: now,
              respondedAt: null,
              endedAt: null,
            },
            $push: {
              history: {
                $each: [{ status: 'invited', at: now, byUserId: ownerObjId }],
                $slice: -20,
              },
            },
          },
          { session, returnDocument: 'after', runValidators: true }
        ).lean();

        if (!saved) {
          throw new AppError(
            409,
            ERROR_CODES.ALREADY_EXISTS,
            'This user already has a pending request, invitation, or active membership.'
          );
        }
      }

      const createdNotifs = await createNotifications(
        [
          {
            userId: targetObjId,
            type: 'invite_received',
            data: {
              projectId: projectObjId,
              actorId: ownerObjId,
              entityId: saved._id,
            },
          },
        ],
        { session }
      );

      return { saved, createdNotifs };
    });

    membershipDoc = result.saved;
    notifications = result.createdNotifs;
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        409,
        ERROR_CODES.ALREADY_EXISTS,
        'This user already has a pending request, invitation, or active membership.'
      );
    }
    throw err;
  }

  await emitNotifications(io, notifications);
  return serializeMembershipRow(membershipDoc);
}

export async function acceptMembership(actorId, membershipId, { io } = {}) {
  const actorObjId = new mongoose.Types.ObjectId(actorId);
  const membershipObjId = new mongoose.Types.ObjectId(membershipId);

  const { updatedMembership, notifications } = await withTransaction(async (session) => {
    const membership = await ProjectMember.findById(membershipObjId).session(session).lean();
    if (!membership) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Membership request not found.');
    }

    const project = await Project.findById(membership.projectId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }

    const isOwner = String(project.ownerId) === String(actorId);
    const isTargetUser = String(membership.userId) === String(actorId);

    if (membership.joinStatus === 'requested') {
      if (!isOwner) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only the project owner can accept a join request.'
        );
      }
    } else if (membership.joinStatus === 'invited') {
      if (!isTargetUser) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only the invited user can accept this invitation.'
        );
      }
    } else {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'This request or invitation is no longer pending.'
      );
    }

    // Recheck both user accounts & bidirectional block inside transaction (AC-TEAM-2.4, AC-SAF-2.4)
    const [ownerDoc, joinerDoc, blocked] = await Promise.all([
      User.findById(project.ownerId).select('_id accountStatus emailVerifiedAt').session(session).lean(),
      User.findById(membership.userId).select('_id accountStatus emailVerifiedAt').session(session).lean(),
      isBlocked(project.ownerId, membership.userId, session),
    ]);

    if (blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'This request can no longer be accepted.');
    }

    if (
      !ownerDoc ||
      ownerDoc.accountStatus !== 'active' ||
      !ownerDoc.emailVerifiedAt ||
      !joinerDoc ||
      joinerDoc.accountStatus !== 'active' ||
      !joinerDoc.emailVerifiedAt
    ) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'Both accounts must be active to complete this membership.'
      );
    }

    // Concurrency write lock on both user documents so simultaneous block/suspend/delete conflicts (database_schema.md §3.5)
    await User.updateMany(
      { _id: { $in: [project.ownerId, membership.userId] } },
      { $inc: { accessVersion: 1 } },
      { session }
    );

    // Atomic capacity guard (AC-TEAM-2.2 & AC-PRJ-3.3: existing requests/invites still accepted when isRecruiting is false)
    const capacityResult = await Project.updateOne(
      {
        _id: project._id,
        status: { $in: ['open', 'in_progress'] },
        isHidden: false,
        $expr: { $lt: ['$memberCount', '$teamSize'] },
      },
      { $inc: { memberCount: 1 } },
      { session }
    );

    if (capacityResult.modifiedCount === 0) {
      const latestProject = await Project.findById(project._id).session(session).lean();
      if (!latestProject || latestProject.isHidden || (latestProject.status !== 'open' && latestProject.status !== 'in_progress')) {
        throw new AppError(
          409,
          ERROR_CODES.PROJECT_CLOSED,
          'This project is closed and cannot add members.'
        );
      }
      throw new AppError(409, ERROR_CODES.PROJECT_FULL, 'Team is full.');
    }

    const now = new Date();
    const expectedStatus = membership.joinStatus;
    const updated = await ProjectMember.findOneAndUpdate(
      { _id: membership._id, joinStatus: expectedStatus },
      {
        $set: {
          joinStatus: 'active',
          respondedAt: now,
          joinedAt: now,
          endedAt: null,
          rejectedAt: null,
          removedAt: null,
        },
        $push: {
          history: {
            $each: [{ status: 'active', at: now, byUserId: actorObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'This request or invitation was already handled.'
      );
    }

    const recipientId = expectedStatus === 'requested' ? membership.userId : project.ownerId;
    const notifType = expectedStatus === 'requested' ? 'request_accepted' : 'invite_accepted';

    const createdNotifs = await createNotifications(
      [
        {
          userId: recipientId,
          type: notifType,
          data: {
            projectId: project._id,
            actorId: actorObjId,
            entityId: updated._id,
          },
        },
      ],
      { session }
    );

    return { updatedMembership: updated, notifications: createdNotifs };
  });

  await emitNotifications(io, notifications);
  return serializeMembershipRow(updatedMembership);
}

export async function rejectMembership(ownerId, membershipId, { io } = {}) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const membershipObjId = new mongoose.Types.ObjectId(membershipId);

  const { updatedMembership, notifications } = await withTransaction(async (session) => {
    const membership = await ProjectMember.findById(membershipObjId).session(session).lean();
    if (!membership) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Join request not found.');
    }
    const project = await Project.findById(membership.projectId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(project.ownerId) !== String(ownerId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Only the project owner can reject join requests.'
      );
    }
    if (membership.joinStatus !== 'requested') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Only pending join requests can be rejected.');
    }

    const now = new Date();
    const updated = await ProjectMember.findOneAndUpdate(
      { _id: membership._id, joinStatus: 'requested' },
      {
        $set: {
          joinStatus: 'rejected',
          respondedAt: now,
          endedAt: now,
          rejectedAt: now,
        },
        $push: {
          history: {
            $each: [{ status: 'rejected', at: now, byUserId: ownerObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This request was already handled.');
    }

    const createdNotifs = await createNotifications(
      [
        {
          userId: membership.userId,
          type: 'request_rejected',
          data: {
            projectId: project._id,
            actorId: ownerObjId,
            entityId: updated._id,
          },
        },
      ],
      { session }
    );

    return { updatedMembership: updated, notifications: createdNotifs };
  });

  await emitNotifications(io, notifications);
  return serializeMembershipRow(updatedMembership);
}

export async function declineMembership(userId, membershipId, { io } = {}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const membershipObjId = new mongoose.Types.ObjectId(membershipId);

  const { updatedMembership, notifications } = await withTransaction(async (session) => {
    const membership = await ProjectMember.findById(membershipObjId).session(session).lean();
    if (!membership) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Invitation not found.');
    }
    const project = await Project.findById(membership.projectId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(membership.userId) !== String(userId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Only the invited user can decline this invitation.'
      );
    }
    if (membership.joinStatus !== 'invited') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Only pending invitations can be declined.');
    }

    const now = new Date();
    // Do NOT clear rejectedAt or removedAt (AC-TEAM-1.7)
    const updated = await ProjectMember.findOneAndUpdate(
      { _id: membership._id, joinStatus: 'invited' },
      {
        $set: {
          joinStatus: 'declined',
          respondedAt: now,
          endedAt: now,
        },
        $push: {
          history: {
            $each: [{ status: 'declined', at: now, byUserId: userObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This invitation was already handled.');
    }

    const createdNotifs = await createNotifications(
      [
        {
          userId: project.ownerId,
          type: 'invite_declined',
          data: {
            projectId: project._id,
            actorId: userObjId,
            entityId: updated._id,
          },
        },
      ],
      { session }
    );

    return { updatedMembership: updated, notifications: createdNotifs };
  });

  await emitNotifications(io, notifications);
  return serializeMembershipRow(updatedMembership);
}

export async function withdrawMembership(actorId, membershipId) {
  const actorObjId = new mongoose.Types.ObjectId(actorId);
  const membershipObjId = new mongoose.Types.ObjectId(membershipId);

  const updated = await withTransaction(async (session) => {
    const membership = await ProjectMember.findById(membershipObjId).session(session).lean();
    if (!membership) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Request or invitation not found.');
    }
    const project = await Project.findById(membership.projectId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }

    if (membership.joinStatus === 'requested') {
      if (String(membership.userId) !== String(actorId)) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only the requester can withdraw a join request.'
        );
      }
    } else if (membership.joinStatus === 'invited') {
      if (String(project.ownerId) !== String(actorId)) {
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          'Only the project owner can withdraw an invitation.'
        );
      }
    } else {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'This request or invitation is no longer pending.'
      );
    }

    const now = new Date();
    // Do NOT clear rejectedAt or removedAt (AC-TEAM-1.7)
    const saved = await ProjectMember.findOneAndUpdate(
      { _id: membership._id, joinStatus: membership.joinStatus },
      {
        $set: {
          joinStatus: 'withdrawn',
          respondedAt: now,
          endedAt: now,
        },
        $push: {
          history: {
            $each: [{ status: 'withdrawn', at: now, byUserId: actorObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!saved) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This request was already handled.');
    }
    return saved;
  });

  return serializeMembershipRow(updated);
}

export async function leaveProject(userId, projectId, { io } = {}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);

  const { notifications } = await withTransaction(async (session) => {
    const project = await Project.findById(projectObjId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(project.ownerId) === String(userId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Project owners cannot leave their own project. Complete or cancel it instead.'
      );
    }

    const now = new Date();
    const updated = await ProjectMember.findOneAndUpdate(
      {
        projectId: projectObjId,
        userId: userObjId,
        role: 'member',
        joinStatus: 'active',
      },
      {
        $set: {
          joinStatus: 'left',
          endedAt: now,
        },
        $inc: { assignmentVersion: 1 },
        $push: {
          history: {
            $each: [{ status: 'left', at: now, byUserId: userObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You are not an active member of this project.');
    }

    await Project.updateOne(
      { _id: projectObjId, memberCount: { $gt: 1 } },
      { $inc: { memberCount: -1 } },
      { session }
    );

    // Unassign open tasks (AC-TEAM-4.2)
    await Task.updateMany(
      {
        projectId: projectObjId,
        assigneeId: userObjId,
        status: { $in: ['todo', 'in_progress', 'review'] },
      },
      {
        $set: { assigneeId: null },
        $inc: { version: 1 },
      },
      { session }
    );

    const createdNotifs = await createNotifications(
      [
        {
          userId: project.ownerId,
          type: 'member_left',
          data: {
            projectId: projectObjId,
            actorId: userObjId,
            entityId: updated._id,
          },
        },
      ],
      { session }
    );

    return { notifications: createdNotifs };
  });

  await Promise.all([
    emitNotifications(io, notifications),
    evictUserFromProjectRoom(io, userId, projectId),
  ]);
}

export async function removeMember(ownerId, projectId, targetUserId, { io } = {}) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const projectObjId = new mongoose.Types.ObjectId(projectId);
  const targetObjId = new mongoose.Types.ObjectId(targetUserId);

  const { notifications } = await withTransaction(async (session) => {
    const project = await Project.findById(projectObjId).session(session).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(project.ownerId) !== String(ownerId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Only the project owner can remove members.'
      );
    }
    if (String(targetUserId) === String(ownerId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'The project owner cannot be removed.'
      );
    }

    const now = new Date();
    const updated = await ProjectMember.findOneAndUpdate(
      {
        projectId: projectObjId,
        userId: targetObjId,
        role: 'member',
        joinStatus: 'active',
      },
      {
        $set: {
          joinStatus: 'removed',
          removedAt: now,
          endedAt: now,
        },
        $inc: { assignmentVersion: 1 },
        $push: {
          history: {
            $each: [{ status: 'removed', at: now, byUserId: ownerObjId }],
            $slice: -20,
          },
        },
      },
      { session, returnDocument: 'after', runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Active member not found in this project.');
    }

    await Project.updateOne(
      { _id: projectObjId, memberCount: { $gt: 1 } },
      { $inc: { memberCount: -1 } },
      { session }
    );

    // Unassign open tasks (AC-TEAM-4.2)
    await Task.updateMany(
      {
        projectId: projectObjId,
        assigneeId: targetObjId,
        status: { $in: ['todo', 'in_progress', 'review'] },
      },
      {
        $set: { assigneeId: null },
        $inc: { version: 1 },
      },
      { session }
    );

    const createdNotifs = await createNotifications(
      [
        {
          userId: targetObjId,
          type: 'member_removed',
          data: {
            projectId: projectObjId,
            actorId: ownerObjId,
            entityId: updated._id,
          },
        },
      ],
      { session }
    );

    return { notifications: createdNotifs };
  });

  await Promise.all([
    emitNotifications(io, notifications),
    evictUserFromProjectRoom(io, targetUserId, projectId),
  ]);
}

export async function listProjectMembers(_viewerId, projectId) {
  const project = await Project.findById(projectId).lean();
  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }

  const rows = await ProjectMember.find({
    projectId: project._id,
    joinStatus: 'active',
  })
    .sort({ joinedAt: 1, createdAt: 1 })
    .lean();

  const userIds = rows.map((r) => r.userId);
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select('_id name accountStatus').lean(),
    Profile.find({ userId: { $in: userIds } })
      .select('userId headline ratingSum ratingCount')
      .lean(),
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

  const serialized = rows.map((row) =>
    serializeMembershipRow(row, { userMap, profileMap })
  );

  // Owner always listed first
  serialized.sort((a, b) => {
    if (a.role === 'owner' && b.role !== 'owner') return -1;
    if (b.role === 'owner' && a.role !== 'owner') return 1;
    return 0;
  });

  return serialized;
}

export async function listProjectRequests(ownerId, projectId, { status, page = 1, limit = 20 }) {
  const project = await Project.findById(projectId).lean();
  if (!project || project.isHidden) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
  }
  if (String(project.ownerId) !== String(ownerId)) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      'Only the project owner can view requests and invitations.'
    );
  }

  const statuses = status && status.length > 0 ? status : ['requested', 'invited'];
  const filter = {
    projectId: project._id,
    role: 'member',
    joinStatus: { $in: statuses },
  };
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    ProjectMember.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ProjectMember.countDocuments(filter),
  ]);

  const userIds = rows.map((r) => r.userId);
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select('_id name accountStatus').lean(),
    Profile.find({ userId: { $in: userIds } })
      .select('userId headline ratingSum ratingCount')
      .lean(),
  ]);
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

  return {
    data: rows.map((row) => serializeMembershipRow(row, { userMap, profileMap })),
    meta: { page, limit, total },
  };
}

export async function listMyRequests(userId, { type, status, page = 1, limit = 20 }) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const filter = {
    userId: userObjId,
    role: 'member',
  };

  if (type === 'request') {
    filter.source = 'request';
    if (status && status.length > 0) {
      filter.joinStatus = { $in: status };
    } else {
      filter.joinStatus = { $in: ['requested', 'rejected', 'withdrawn', 'cancelled'] };
    }
  } else if (type === 'invite') {
    filter.source = 'invite';
    if (status && status.length > 0) {
      filter.joinStatus = { $in: status };
    } else {
      filter.joinStatus = { $in: ['invited', 'declined', 'withdrawn', 'cancelled'] };
    }
  } else {
    filter.joinStatus = { $in: status && status.length > 0 ? status : ['requested', 'invited'] };
  }

  const skip = (page - 1) * limit;
  const [rows, total] = await Promise.all([
    ProjectMember.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ProjectMember.countDocuments(filter),
  ]);

  const projectIds = rows.map((r) => r.projectId);
  const projects =
    projectIds.length > 0
      ? await Project.find({ _id: { $in: projectIds } })
          .select('_id ownerId title domain status memberCount teamSize isRecruiting isHidden')
          .lean()
      : [];
  const projectMap = new Map(projects.map((p) => [String(p._id), p]));

  const ownerIds = [...new Set(projects.map((p) => String(p.ownerId)))];
  const owners =
    ownerIds.length > 0
      ? await User.find({ _id: { $in: ownerIds } }).select('_id name accountStatus').lean()
      : [];
  const ownerMap = new Map(owners.map((o) => [String(o._id), o]));

  return {
    data: rows.map((row) => serializeMembershipRow(row, { projectMap, ownerMap })),
    meta: { page, limit, total },
  };
}

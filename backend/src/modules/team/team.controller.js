import {
  acceptMembership,
  declineMembership,
  leaveProject,
  listMyRequests,
  listProjectMembers,
  listProjectRequests,
  rejectMembership,
  removeMember,
  sendInvitation,
  sendJoinRequest,
  withdrawMembership,
} from './team.service.js';

export function createTeamController({ getIo } = {}) {
  const resolveIo = () => (typeof getIo === 'function' ? getIo() : null);

  return {
    async sendJoinRequest(req, res, next) {
      try {
        const membership = await sendJoinRequest(
          req.user.id,
          req.params.projectId,
          req.body,
          { io: resolveIo() }
        );
        res.status(201).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async sendInvitation(req, res, next) {
      try {
        const membership = await sendInvitation(
          req.user.id,
          req.params.projectId,
          req.body,
          { io: resolveIo() }
        );
        res.status(201).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async listProjectRequests(req, res, next) {
      try {
        const result = await listProjectRequests(
          req.user.id,
          req.params.projectId,
          req.validatedQuery || {}
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async listMyRequests(req, res, next) {
      try {
        const result = await listMyRequests(req.user.id, req.validatedQuery || {});
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async accept(req, res, next) {
      try {
        const membership = await acceptMembership(
          req.user.id,
          req.params.membershipId,
          { io: resolveIo() }
        );
        res.status(200).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async reject(req, res, next) {
      try {
        const membership = await rejectMembership(
          req.user.id,
          req.params.membershipId,
          { io: resolveIo() }
        );
        res.status(200).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async decline(req, res, next) {
      try {
        const membership = await declineMembership(
          req.user.id,
          req.params.membershipId,
          { io: resolveIo() }
        );
        res.status(200).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async withdraw(req, res, next) {
      try {
        const membership = await withdrawMembership(
          req.user.id,
          req.params.membershipId
        );
        res.status(200).json({ data: membership });
      } catch (err) {
        next(err);
      }
    },

    async listMembers(req, res, next) {
      try {
        const members = await listProjectMembers(req.user.id, req.params.projectId);
        res.status(200).json({ data: members });
      } catch (err) {
        next(err);
      }
    },

    async leave(req, res, next) {
      try {
        await leaveProject(req.user.id, req.params.projectId, { io: resolveIo() });
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        await removeMember(
          req.user.id,
          req.params.projectId,
          req.params.userId,
          { io: resolveIo() }
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}

import {
  getOwnProfile,
  getPublicProfile,
  getPublicReviews,
  updateOwnProfile,
} from '../profiles/profile.service.js';
import {
  getCurrentAccount,
  recordPolicyConsent,
  updateCurrentUserName,
} from './user.service.js';

export function createUserController({ config }) {
  return {
    async getMe(req, res, next) {
      try {
        const data = await getCurrentAccount(req.user, req.consentRequired);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async patchMe(req, res, next) {
      try {
        const data = await updateCurrentUserName(req.user.id, req.body.name);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async getMyProfile(req, res, next) {
      try {
        const data = await getOwnProfile(req.user.id);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async putMyProfile(req, res, next) {
      try {
        const data = await updateOwnProfile(req.user.id, req.body);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async acceptConsent(req, res, next) {
      try {
        const data = await recordPolicyConsent(req.user.id, req.body, config);
        return res.status(201).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async getPublicProfile(req, res, next) {
      try {
        const data = await getPublicProfile(req.user.id, req.params.userId);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async getPublicReviews(req, res, next) {
      try {
        const result = await getPublicReviews(
          req.user.id,
          req.params.userId,
          req.validatedQuery || { page: 1, limit: 20 }
        );
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}

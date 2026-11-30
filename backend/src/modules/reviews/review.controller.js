import { createProjectReview, getEligibleReviews } from './review.service.js';

export function createReviewController({ getIo }) {
  return {
    async listEligible(req, res, next) {
      try {
        const data = await getEligibleReviews({
          projectId: req.params.projectId,
          reviewerId: req.user.id,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async create(req, res, next) {
      try {
        const data = await createProjectReview({
          projectId: req.params.projectId,
          reviewerId: req.user.id,
          revieweeId: req.body.revieweeId,
          rating: req.body.rating,
          comment: req.body.comment,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(201).json({ data });
      } catch (err) {
        return next(err);
      }
    },
  };
}

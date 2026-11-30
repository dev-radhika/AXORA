export function createMatchingController({ matchingService }) {
  return {
    async getProjectRecommendations(req, res, next) {
      try {
        const result = await matchingService.getProjectRecommendations(
          req.user.id,
          req.params.projectId,
          req.validatedQuery || {}
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async getRecommendedProjects(req, res, next) {
      try {
        const result = await matchingService.getRecommendedProjects(
          req.user.id,
          req.validatedQuery || {}
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}

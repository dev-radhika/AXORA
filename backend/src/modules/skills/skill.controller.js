import { searchSkills } from './skill.service.js';

export function createSkillController() {
  return {
    async search(req, res, next) {
      try {
        const { q, limit } = req.validatedQuery || { q: '', limit: 10 };
        const skills = await searchSkills({ q, limit });
        return res.status(200).json({ data: skills });
      } catch (err) {
        return next(err);
      }
    },
  };
}

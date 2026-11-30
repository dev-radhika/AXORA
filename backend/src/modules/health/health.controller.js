import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { getHealthStatus, getReadinessStatus } from './health.service.js';

export function createHealthController({ checkDb } = {}) {
  return {
    health(_req, res) {
      res.status(200).json({ data: getHealthStatus() });
    },

    async ready(_req, res, next) {
      try {
        const result = await getReadinessStatus(checkDb);
        if (!result.ready) {
          return next(
            new AppError(
              503,
              ERROR_CODES.SERVICE_UNAVAILABLE,
              'Database is not reachable.'
            )
          );
        }
        return res.status(200).json({ data: { status: 'ready', database: result.database } });
      } catch (err) {
        return next(err);
      }
    },
  };
}

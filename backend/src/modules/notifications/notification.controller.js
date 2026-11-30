import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notification.service.js';

export function createNotificationController() {
  return {
    async list(req, res, next) {
      try {
        const result = await listNotifications(req.user.id, req.validatedQuery || req.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async markRead(req, res, next) {
      try {
        await markNotificationRead(req.user.id, req.params.id);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async markAllRead(req, res, next) {
      try {
        await markAllNotificationsRead(req.user.id);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}

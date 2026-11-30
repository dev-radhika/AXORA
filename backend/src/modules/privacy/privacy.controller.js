import {
  REFRESH_COOKIE_NAME,
  getClearRefreshCookieOptions,
} from '../auth/auth.service.js';
import { deleteUserAccount, exportUserData } from './privacy.service.js';

export function createPrivacyController({ config, getIo, logger, ledgerAdapter }) {
  return {
    async exportData(req, res, next) {
      try {
        const currentPassword = req.get('X-Current-Password') || '';
        const payload = await exportUserData({
          userId: req.user.id,
          currentPassword,
        });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="axora-data-export.json"');
        return res.status(200).json({ data: payload });
      } catch (err) {
        return next(err);
      }
    },

    async deleteAccount(req, res, next) {
      try {
        await deleteUserAccount({
          userId: req.user.id,
          password: req.body.password,
          config,
          io: typeof getIo === 'function' ? getIo() : null,
          logger,
          ledgerAdapter,
        });
        res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions(config));
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },
  };
}

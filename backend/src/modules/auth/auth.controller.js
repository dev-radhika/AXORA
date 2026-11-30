import {
  OAUTH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  SIGNUP_COOKIE_NAME,
  getClearOAuthCookieOptions,
  getClearRefreshCookieOptions,
  getOAuthCookieOptions,
  getRefreshCookieOptions,
} from './auth.service.js';

export function createAuthController({ authService, config }) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register(req.body);
        return res.status(201).json({
          data: {
            userId: result.userId,
            message: result.message,
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async verifyEmail(req, res, next) {
      try {
        const data = await authService.verifyEmail(req.body);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async resendVerification(req, res, next) {
      try {
        const data = await authService.resendVerification(req.body);
        return res.status(202).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login({
          ...req.body,
          userAgent: req.get('User-Agent') || '',
        });
        res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(config));
        return res.status(200).json({
          data: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            user: result.user,
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const result = await authService.refresh({
          rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
          userAgent: req.get('User-Agent') || '',
        });
        res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(config));
        return res.status(200).json({
          data: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            user: result.user,
          },
        });
      } catch (err) {
        res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions(config));
        return next(err);
      }
    },

    async logout(req, res, next) {
      try {
        await authService.logout({
          rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
        });
        res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions(config));
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },

    async logoutAll(req, res, next) {
      try {
        await authService.logoutAll({ userId: req.user.id });
        res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions(config));
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },

    async forgotPassword(req, res, next) {
      try {
        const data = await authService.forgotPassword(req.body);
        return res.status(202).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const data = await authService.resetPassword(req.body);
        res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions(config));
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async changePassword(req, res, next) {
      try {
        const data = await authService.changePassword({
          userId: req.user.id,
          currentSid: req.user.sid,
          currentPassword: req.body.currentPassword,
          newPassword: req.body.newPassword,
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async googleStart(_req, res, next) {
      try {
        const { redirectUrl, oauthCookie } = await authService.startGoogleLogin();
        if (oauthCookie) {
          res.cookie(OAUTH_COOKIE_NAME, oauthCookie, getOAuthCookieOptions(config));
        }
        return res.redirect(302, redirectUrl);
      } catch (err) {
        return next(err);
      }
    },

    async googleCallback(req, res, next) {
      try {
        const result = await authService.handleGoogleCallback({
          query: req.query || {},
          oauthCookieValue: req.cookies?.[OAUTH_COOKIE_NAME],
          userAgent: req.get('User-Agent') || '',
        });

        res.clearCookie(OAUTH_COOKIE_NAME, getClearOAuthCookieOptions(config));

        if (result.rawRefreshToken) {
          res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(config));
        }

        if (result.signupCookie) {
          res.cookie(SIGNUP_COOKIE_NAME, result.signupCookie, getOAuthCookieOptions(config));
        }

        return res.redirect(302, result.redirectUrl);
      } catch (err) {
        return next(err);
      }
    },

    async googlePending(req, res, next) {
      try {
        const data = await authService.getGooglePending({
          signupCookieValue: req.cookies?.[SIGNUP_COOKIE_NAME],
        });
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    },

    async googleComplete(req, res, next) {
      try {
        const result = await authService.completeGoogleSignup({
          signupCookieValue: req.cookies?.[SIGNUP_COOKIE_NAME],
          ageConfirmed: req.body.ageConfirmed,
          termsVersion: req.body.termsVersion,
          privacyVersion: req.body.privacyVersion,
          userAgent: req.get('User-Agent') || '',
        });

        res.clearCookie(SIGNUP_COOKIE_NAME, getClearOAuthCookieOptions(config));
        res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions(config));

        return res.status(201).json({
          data: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            user: result.user,
          },
        });
      } catch (err) {
        res.clearCookie(SIGNUP_COOKIE_NAME, getClearOAuthCookieOptions(config));
        return next(err);
      }
    },

    async googleLinkStart(req, res, next) {
      try {
        const { url, oauthCookie } = await authService.startGoogleLink({
          userId: req.user.id,
          currentSid: req.user.sid,
          password: req.body.password,
        });
        res.cookie(OAUTH_COOKIE_NAME, oauthCookie, getOAuthCookieOptions(config));
        return res.status(200).json({ data: { url } });
      } catch (err) {
        return next(err);
      }
    },

    async googleUnlink(req, res, next) {
      try {
        await authService.unlinkGoogle({
          userId: req.user.id,
          password: req.body.password,
        });
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    },
  };
}

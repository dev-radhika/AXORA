import cookieParser from 'cookie-parser';
import express from 'express';
import { createLogger } from './lib/logger.js';
import { createMailer } from './lib/mailer.js';
import { createMatcherClient } from './lib/matcherClient.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler, notFoundHandler } from './middleware/errors.js';
import { createHttpLogger } from './middleware/httpLogger.js';
import { globalRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createCorsMiddleware, createSecurityMiddleware } from './middleware/security.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createGoogleOAuthClient } from './modules/auth/googleOAuth.js';
import { createChatRouter } from './modules/chat/chat.routes.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createMatchingRouter } from './modules/matching/matching.routes.js';
import { createMatchingService } from './modules/matching/matching.service.js';
import { createMetaRouter } from './modules/meta/meta.routes.js';
import { createNotificationRouter } from './modules/notifications/notification.routes.js';
import { createPrivacyRouter } from './modules/privacy/privacy.routes.js';
import { createProjectRouter } from './modules/projects/project.routes.js';
import { createReviewRouter } from './modules/reviews/review.routes.js';
import { createSafetyRouter } from './modules/safety/safety.routes.js';
import { createSkillRouter } from './modules/skills/skill.routes.js';
import { createTaskRouter } from './modules/tasks/task.routes.js';
import { createTeamRouter } from './modules/team/team.routes.js';
import { createUserRouter } from './modules/users/user.routes.js';

/**
 * Express app factory following the request pipeline in docs/architecture.md §3:
 * request ID -> helmet -> CORS -> body limit (100 kb) -> rate limit -> routes -> error handler
 */
export function createApp({
  config,
  logger = createLogger({ level: config.LOG_LEVEL }),
  checkDb,
  rateLimiter,
  authLimiters,
  reportLimiter,
  recommendationsLimiter,
  teamLimiter,
  chatLimiter,
  exportLimiter,
  mailer,
  matcherClient,
  googleOAuth,
  ledgerAdapter,
  getIo,
  extraApiRoutes,
} = {}) {
  const app = express();
  const isProduction = config.NODE_ENV === 'production';

  let ioRef = null;
  const resolveIo = () => (typeof getIo === 'function' ? getIo() : ioRef);
  app.locals.setIo = (ioInstance) => {
    ioRef = ioInstance;
  };

  app.disable('x-powered-by');
  if (config.TRUST_PROXY > 0) {
    app.set('trust proxy', config.TRUST_PROXY);
  }

  // 1. Request ID
  app.use(requestIdMiddleware);

  // 2. Structured HTTP logging (with redaction)
  app.use(createHttpLogger(logger));

  // 3. Security headers (Helmet)
  app.use(createSecurityMiddleware(config));

  // 4. CORS (strict allow-list)
  app.use(createCorsMiddleware(config));

  // 5. Cookie parser & 100 kb JSON body limit
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb', strict: true }));

  // Shared services & middleware
  const activeMailer = mailer || createMailer({ config, logger });
  const activeMatcherClient =
    matcherClient ||
    createMatcherClient({
      baseUrl: config.MATCHER_URL,
      apiKey: config.MATCHER_API_KEY,
      timeoutMs: config.MATCHER_TIMEOUT_MS,
    });
  const activeGoogleOAuth = googleOAuth || createGoogleOAuthClient({ config });
  const authenticate = createAuthMiddleware({ config });
  const authService = createAuthService({
    config,
    mailer: activeMailer,
    googleOAuth: activeGoogleOAuth,
    getIo: resolveIo,
    logger,
  });
  const matchingService = createMatchingService({
    matcherClient: activeMatcherClient,
    logger,
  });

  // 6. API v1 router with rate limiting
  const apiRouter = express.Router();
  apiRouter.use(rateLimiter || globalRateLimiter());
  apiRouter.use(createHealthRouter({ checkDb }));
  apiRouter.use(createMetaRouter({ config }));
  apiRouter.use(
    createAuthRouter({
      config,
      authService,
      authenticate,
      limiters: authLimiters,
    })
  );
  apiRouter.use(
    createPrivacyRouter({
      config,
      authenticate,
      getIo: resolveIo,
      logger,
      exportLimiter,
      ledgerAdapter,
    })
  );
  apiRouter.use(createUserRouter({ config, authenticate }));
  apiRouter.use(createSkillRouter({ authenticate }));
  apiRouter.use(createSafetyRouter({ authenticate, reportLimiter }));
  // Mount matching router BEFORE project router so /projects/recommended precedes /projects/:projectId
  apiRouter.use(
    createMatchingRouter({
      authenticate,
      matchingService,
      recommendationsLimiter,
    })
  );
  apiRouter.use(createProjectRouter({ authenticate, getIo: resolveIo }));
  apiRouter.use(
    createTeamRouter({
      authenticate,
      getIo: resolveIo,
      teamLimiter,
    })
  );
  apiRouter.use(createTaskRouter({ authenticate, getIo: resolveIo }));
  apiRouter.use(createChatRouter({ authenticate, getIo: resolveIo, chatLimiter }));
  apiRouter.use(createReviewRouter({ authenticate, getIo: resolveIo }));
  apiRouter.use(createNotificationRouter({ authenticate }));
  apiRouter.use(createAdminRouter({ authenticate, getIo: resolveIo }));

  if (typeof extraApiRoutes === 'function') {
    extraApiRoutes(apiRouter);
  }

  apiRouter.use(notFoundHandler);
  app.use('/api/v1', apiRouter);

  // Error handler attached after optional frontend middleware in server.js, or directly for API-only usage
  app.locals.errorHandler = createErrorHandler({ logger, isProduction });

  return app;
}

export function finalizeApp(app) {
  app.use(notFoundHandler);
  app.use(app.locals.errorHandler);
  return app;
}

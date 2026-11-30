import pinoHttp from 'pino-http';

export function createHttpLogger(logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => req.requestId,
    customProps: (req) => ({
      requestId: req.requestId,
      userId: req.user?.id || undefined,
    }),
    serializers: {
      req(req) {
        return {
          method: req.method,
          url: req.url,
          requestId: req.raw?.requestId,
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  });
}

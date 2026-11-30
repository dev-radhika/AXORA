import crypto from 'node:crypto';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9_-]{8,64}$/;

export function requestIdMiddleware(req, res, next) {
  const incoming = req.get('X-Request-Id');
  const id =
    incoming && SAFE_REQUEST_ID.test(incoming)
      ? incoming
      : `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

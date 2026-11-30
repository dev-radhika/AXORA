import crypto from 'node:crypto';
import { EncryptJWT, SignJWT, errors as joseErrors, jwtDecrypt, jwtVerify } from 'jose';
import { AppError, ERROR_CODES } from './errors.js';

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function parseDurationToSeconds(ttl) {
  if (typeof ttl === 'number') return ttl;
  const match = String(ttl || '15m').match(/^(\d+)([smhd])$/);
  if (!match) return 900;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * (multipliers[unit] || 60);
}

function getJwtSecretBytes(config) {
  if (!config?.JWT_ACCESS_SECRET || config.JWT_ACCESS_SECRET.length < 32) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Authentication signing key is not configured.'
    );
  }
  return new TextEncoder().encode(config.JWT_ACCESS_SECRET);
}

export async function signAccessToken({ userId, sid, role }, config) {
  const secret = getJwtSecretBytes(config);
  const expiresIn = parseDurationToSeconds(config.ACCESS_TOKEN_TTL || '15m');

  const accessToken = await new SignJWT({ sid, role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(userId))
    .setIssuer('axora-api')
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(secret);

  return { accessToken, expiresIn };
}

export async function verifyAccessToken(token, config) {
  const secret = getJwtSecretBytes(config);
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: 'axora-api',
      algorithms: ['HS256'],
    });
    if (!payload.sub || !payload.sid) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid access token.');
    }
    return {
      userId: String(payload.sub),
      sid: String(payload.sid),
      role: String(payload.role || 'user'),
      exp: payload.exp,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof joseErrors.JWTExpired) {
      throw new AppError(401, ERROR_CODES.TOKEN_EXPIRED, 'Access token has expired.');
    }
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
  }
}

function getOAuthCookieKey(config) {
  const raw = config?.OAUTH_COOKIE_SECRET;
  if (!raw) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'OAuth cookie encryption secret is not configured.'
    );
  }
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'OAuth cookie encryption secret must be 32 bytes base64.'
    );
  }
  return new Uint8Array(key);
}

export async function encryptOAuthCookie(payload, config, ttlSeconds = 600) {
  const key = getOAuthCookieKey(config);
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer('axora-oauth')
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .encrypt(key);
}

export async function decryptOAuthCookie(jwe, config) {
  if (!jwe || typeof jwe !== 'string') return null;
  try {
    const key = getOAuthCookieKey(config);
    const { payload } = await jwtDecrypt(jwe, key, {
      issuer: 'axora-oauth',
      contentEncryptionAlgorithms: ['A256GCM'],
      keyManagementAlgorithms: ['dir'],
    });
    return payload;
  } catch {
    return null;
  }
}

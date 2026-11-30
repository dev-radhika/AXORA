import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { AppError, ERROR_CODES } from '../../lib/errors.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const ALLOWED_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

export function computePkceChallenge(codeVerifier) {
  return crypto.createHash('sha256').update(codeVerifier).digest('base64url');
}

export function generatePkceVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Real server-side Google OAuth 2.0 Authorization Code + PKCE + OIDC client
 * backed by google-auth-library. Client secret never leaves the server.
 */
export function createGoogleOAuthClient({ config }) {
  function isConfigured() {
    return Boolean(
      config?.GOOGLE_CLIENT_ID &&
        config?.GOOGLE_CLIENT_SECRET &&
        config?.GOOGLE_REDIRECT_URI &&
        config?.OAUTH_COOKIE_SECRET
    );
  }

  function createOAuth2Client() {
    if (!isConfigured()) {
      throw new AppError(
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'Google sign-in is not configured on this server.'
      );
    }
    return new OAuth2Client(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET,
      config.GOOGLE_REDIRECT_URI
    );
  }

  return {
    isConfigured,

    buildAuthorizationUrl({ state, nonce, codeVerifier }) {
      if (!isConfigured()) {
        throw new AppError(
          503,
          ERROR_CODES.SERVICE_UNAVAILABLE,
          'Google sign-in is not configured on this server.'
        );
      }

      const codeChallenge = computePkceChallenge(codeVerifier);
      const params = new URLSearchParams({
        client_id: config.GOOGLE_CLIENT_ID,
        redirect_uri: config.GOOGLE_REDIRECT_URI,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });

      return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
    },

    async exchangeAndVerify({ code, codeVerifier, expectedNonce }) {
      const client = createOAuth2Client();

      const { tokens } = await client.getToken({
        code,
        codeVerifier,
        redirect_uri: config.GOOGLE_REDIRECT_URI,
      });

      if (!tokens?.id_token) {
        throw new Error('Missing ID token from Google');
      }

      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: config.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload) {
        throw new Error('Empty ID token payload');
      }

      return validateOidcClaims(payload, {
        expectedAudience: config.GOOGLE_CLIENT_ID,
        expectedNonce,
      });
    },
  };
}

/**
 * Shared strict OIDC ID token claim validator (signature/exp verified by google-auth-library
 * in production, and claims re-checked here for defence in depth and testability).
 */
export function validateOidcClaims(payload, { expectedAudience, expectedNonce, nowSeconds }) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid OIDC payload');
  }

  if (!ALLOWED_ISSUERS.has(payload.iss)) {
    throw new Error('Invalid OIDC issuer');
  }

  const audMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(expectedAudience)
    : payload.aud === expectedAudience;
  if (!audMatches) {
    throw new Error('Invalid OIDC audience');
  }

  const now = typeof nowSeconds === 'number' ? nowSeconds : Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    throw new Error('Expired OIDC token');
  }

  if (!expectedNonce || payload.nonce !== expectedNonce) {
    throw new Error('Invalid OIDC nonce');
  }

  if (!payload.sub || typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Missing OIDC subject');
  }

  return {
    sub: payload.sub.trim(),
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
    hd: typeof payload.hd === 'string' ? payload.hd.trim() : '',
  };
}

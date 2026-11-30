import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/lib/logger.js';

describe('AC-G.6 log redaction', () => {
  it('redacts passwords, hashes, tokens, cookies, X-Current-Password, and chat text', () => {
    const chunks = [];
    const destination = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk.toString('utf8'));
        callback();
      },
    });

    const logger = createLogger({ level: 'info', destination });

    const sensitiveValues = {
      password: 'my-plain-password-123',
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$secret',
      accessToken: 'jwt.access.secret-token',
      refreshToken: 'opaque-refresh-secret-token',
      authHeader: 'Bearer jwt.header.token',
      cookieHeader: 'axora_rt=secret-cookie-val',
      currentPwdHeader: 'header-password-secret',
      matcherKeyHeader: 'matcher-key-secret-value',
      chatText: 'Private project chat message body',
    };

    logger.info(
      {
        req: {
          headers: {
            authorization: sensitiveValues.authHeader,
            cookie: sensitiveValues.cookieHeader,
            'x-current-password': sensitiveValues.currentPwdHeader,
            'x-matcher-key': sensitiveValues.matcherKeyHeader,
          },
        },
        body: {
          password: sensitiveValues.password,
          passwordHash: sensitiveValues.passwordHash,
          accessToken: sensitiveValues.accessToken,
          refreshToken: sensitiveValues.refreshToken,
          text: sensitiveValues.chatText,
        },
        safeField: 'visible-value',
      },
      'Redaction probe'
    );

    const output = chunks.join('');
    expect(output).toContain('visible-value');
    expect(output).toContain('[Redacted]');

    for (const val of Object.values(sensitiveValues)) {
      expect(output).not.toContain(val);
    }
  });
});

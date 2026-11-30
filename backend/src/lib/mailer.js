import { MailCounter } from '../modules/safety/mailCounter.model.js';

function getUtcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/**
 * Reserves one slot from the daily email budget atomically.
 * Verification/registration emails stop at 70% of MAIL_DAILY_LIMIT so 30% remains for password resets.
 */
async function reserveMailBudget({ category, dailyLimit }) {
  const limit = Math.max(1, Number(dailyLimit) || 100);
  const threshold = category === 'verification' ? Math.floor(limit * 0.7) : limit;
  if (threshold < 1) {
    return false;
  }

  const dateKey = getUtcDateKey();
  const updated = await MailCounter.findOneAndUpdate(
    { _id: dateKey, count: { $lt: threshold } },
    { $inc: { count: 1 } },
    { returnDocument: 'after' }
  );

  if (updated) {
    return true;
  }

  // Document may not exist yet for today; attempt atomic upsert with count: 1
  try {
    await MailCounter.create({ _id: dateKey, count: 1 });
    return true;
  } catch (err) {
    if (err?.code === 11000) {
      // Another request created today's counter concurrently; re-attempt conditional increment
      const retry = await MailCounter.findOneAndUpdate(
        { _id: dateKey, count: { $lt: threshold } },
        { $inc: { count: 1 } },
        { returnDocument: 'after' }
      );
      return Boolean(retry);
    }
    throw err;
  }
}

export function createMailer({ config, logger, customTransport }) {
  async function send({ to, subject, text, html, category = 'verification' }) {
    const allowed = await reserveMailBudget({
      category,
      dailyLimit: config.MAIL_DAILY_LIMIT,
    });

    if (!allowed) {
      logger?.warn(
        { category, dailyLimit: config.MAIL_DAILY_LIMIT },
        'Daily email budget reached; message deferred'
      );
      return { sent: false, reason: 'BUDGET_EXCEEDED' };
    }

    try {
      if (typeof customTransport === 'function') {
        await customTransport({ from: config.MAIL_FROM, to, subject, text, html, category });
        return { sent: true };
      }

      if (config.MAIL_PROVIDER === 'resend') {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: config.MAIL_FROM,
            to: [to],
            subject,
            text,
            html,
          }),
        });
        if (!res.ok) {
          throw new Error(`Resend API error (${res.status})`);
        }
        return { sent: true };
      }

      // Local console provider (never allowed in production per config/env.js)
      logger?.info(
        { mailProvider: 'console', category, subject, recipientDomain: String(to).split('@')[1] || '' },
        'Email logged by console mail provider'
      );
      if (config.NODE_ENV === 'development') {
        console.warn(`\n[AXORA MAIL:${category}] To: ${to}\nSubject: ${subject}\n${text}\n`);
      }
      return { sent: true };
    } catch (err) {
      logger?.error(
        { category, err: { name: err?.name, message: err?.message } },
        'Email delivery failed'
      );
      return { sent: false, reason: 'PROVIDER_FAILED' };
    }
  }

  return {
    sendVerificationEmail({ to, name, rawToken }) {
      const link = `${config.APP_ORIGIN}/verify-email#token=${encodeURIComponent(rawToken)}`;
      return send({
        to,
        category: 'verification',
        subject: 'Verify your AXORA email address',
        text: `Hi ${name},\n\nVerify your email address by opening this link (valid for 24 hours):\n${link}\n\nIf you did not create an AXORA account, you can ignore this email.`,
        html: `<p>Hi ${escapeHtml(name)},</p><p>Verify your email address by opening this link (valid for 24 hours):</p><p><a href="${link}">${link}</a></p><p>If you did not create an AXORA account, you can ignore this email.</p>`,
      });
    },

    sendPasswordResetEmail({ to, name, rawToken }) {
      const link = `${config.APP_ORIGIN}/reset-password#token=${encodeURIComponent(rawToken)}`;
      return send({
        to,
        category: 'password_reset',
        subject: 'Reset your AXORA password',
        text: `Hi ${name},\n\nReset your AXORA password using this single-use link (valid for 30 minutes):\n${link}\n\nIf you did not request a password reset, you can ignore this email.`,
        html: `<p>Hi ${escapeHtml(name)},</p><p>Reset your AXORA password using this single-use link (valid for 30 minutes):</p><p><a href="${link}">${link}</a></p><p>If you did not request a password reset, you can ignore this email.</p>`,
      });
    },
  };
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

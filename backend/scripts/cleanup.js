import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { loadRuntimeConfig } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { runInTransaction } from '../src/lib/transaction.js';
import { createLogger } from '../src/lib/logger.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { AuthToken } from '../src/modules/auth/authToken.model.js';
import { Consent } from '../src/modules/auth/consent.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { syncDeletionOutbox } from '../src/modules/privacy/privacy.service.js';
import { Profile } from '../src/modules/profiles/profile.model.js';
import { Report } from '../src/modules/safety/report.model.js';
import { User } from '../src/modules/users/user.model.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Idempotent daily cleanup job per docs/architecture.md §8 & docs/database_schema.md:
 * 1. Deletes unverified accounts older than 7 days (along with profile, sessions, tokens, consents).
 * 2. Deletes resolved/dismissed moderation reports older than 1 year after handledAt.
 * 3. Deletes audit logs older than 1 year.
 * 4. Retries unsent DeletionOutbox entries against the external deletion ledger.
 */
export async function runCleanup({
  now = new Date(),
  config,
  logger,
  ledgerAdapter,
} = {}) {
  const unverifiedCutoff = new Date(now.getTime() - SEVEN_DAYS_MS);
  const oneYearCutoff = new Date(now.getTime() - ONE_YEAR_MS);

  // 1. Delete unverified accounts older than 7 days
  const staleUnverifiedUsers = await User.find({
    emailVerifiedAt: null,
    accountStatus: { $ne: 'deleted' },
    createdAt: { $lt: unverifiedCutoff },
  })
    .select('_id')
    .lean();

  let unverifiedUsersDeleted = 0;
  if (staleUnverifiedUsers.length > 0) {
    const ids = staleUnverifiedUsers.map((u) => u._id);
    await runInTransaction(async (session) => {
      await Promise.all([
        Profile.deleteMany({ userId: { $in: ids } }, { session }),
        Session.deleteMany({ userId: { $in: ids } }, { session }),
        AuthToken.deleteMany({ userId: { $in: ids } }, { session }),
        Consent.deleteMany({ userId: { $in: ids } }, { session }),
      ]);
      const delRes = await User.deleteMany({ _id: { $in: ids } }, { session });
      unverifiedUsersDeleted = delRes.deletedCount || 0;
    });
  }

  // 2. Delete resolved/dismissed reports older than 1 year after handledAt
  const reportsRes = await Report.deleteMany({
    status: { $in: ['resolved', 'dismissed'] },
    handledAt: { $ne: null, $lt: oneYearCutoff },
  });

  // 3. Delete audit logs older than 1 year
  const auditRes = await AuditLog.deleteMany({
    createdAt: { $lt: oneYearCutoff },
  });

  // 4. Retry unsent DeletionOutbox entries
  const outboxResult = await syncDeletionOutbox({
    config,
    logger,
    ledgerAdapter,
  });

  const summary = {
    unverifiedUsersDeleted,
    reportsDeleted: reportsRes.deletedCount || 0,
    auditLogsDeleted: auditRes.deletedCount || 0,
    outbox: outboxResult,
    ranAt: now.toISOString(),
  };

  logger?.info(summary, 'Daily cleanup job completed');
  return summary;
}

async function main() {
  const { config } = loadRuntimeConfig(process.env);
  const logger = createLogger({ level: config.LOG_LEVEL });

  if (!config.MONGODB_URI) {
    console.error('MONGODB_URI environment variable is required.');
    process.exit(1);
  }

  await connectDatabase(config.MONGODB_URI);
  try {
    const summary = await runCleanup({ config, logger });
    console.log(JSON.stringify(summary));
  } finally {
    await disconnectDatabase();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

import mongoose from 'mongoose';

/**
 * Executes a callback inside a MongoDB multi-document transaction using session.withTransaction().
 * Callbacks must be idempotent and retry-safe; side effects (emails, sockets) must run after commit.
 */
export async function withTransaction(fn, options = {}) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    }, {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      ...options,
    });
    return result;
  } finally {
    await session.endSession();
  }
}

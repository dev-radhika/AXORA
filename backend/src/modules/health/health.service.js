import { checkDatabaseReady } from '../../lib/db.js';

export function getHealthStatus() {
  return {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
  };
}

export async function getReadinessStatus(checkDb = checkDatabaseReady) {
  const dbReady = await checkDb();
  return {
    ready: dbReady,
    database: dbReady ? 'connected' : 'disconnected',
  };
}

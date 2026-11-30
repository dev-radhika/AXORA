import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { ALL_MODELS } from '../src/shared/models.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to sync indexes.');
    process.exit(1);
  }

  await connectDatabase(uri, { nodeEnv: 'production' });
  try {
    for (const Model of ALL_MODELS) {
      await Model.createCollection();
      const dropped = await Model.syncIndexes();
      console.log(`Synced indexes for ${Model.modelName} (dropped: ${dropped.length})`);
    }
    console.log(`Completed index sync for ${ALL_MODELS.length} models.`);
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error('Index sync failed:', err.message);
  process.exit(1);
});

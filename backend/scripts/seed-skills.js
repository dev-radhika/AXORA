import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { Skill } from '../src/modules/skills/skill.model.js';
import { seedSkills } from '../src/modules/skills/skill.service.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to seed skills.');
    process.exit(1);
  }

  await connectDatabase(uri, { nodeEnv: process.env.NODE_ENV || 'development' });
  try {
    await Skill.createCollection();
    await Skill.syncIndexes();
    const result = await seedSkills();
    console.log(
      `Seeded ${result.total} skills (inserted: ${result.upserted}, existing updated: ${result.matched}).`
    );
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error('Skill seed failed:', err.message);
  process.exit(1);
});

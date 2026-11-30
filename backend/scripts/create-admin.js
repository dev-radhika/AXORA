import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { runInTransaction } from '../src/lib/transaction.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { User } from '../src/modules/users/user.model.js';

/**
 * Promotes an existing active, verified user to admin role and writes an AuditLog record.
 * Usage: npm --workspace backend run admin:create -- --email=admin@example.com
 */
export async function promoteAdminByEmail(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Provide a valid email address with --email=<address>.');
  }

  return runInTransaction(async (session) => {
    const user = await User.findOne({ email }).session(session);
    if (!user) {
      throw new Error(`No user found with email ${email}.`);
    }
    if (user.accountStatus !== 'active') {
      throw new Error(`User ${email} is ${user.accountStatus} and cannot be promoted.`);
    }
    if (!user.emailVerifiedAt) {
      throw new Error(`User ${email} must have a verified email address before becoming an admin.`);
    }

    const alreadyAdmin = user.role === 'admin';
    if (!alreadyAdmin) {
      user.role = 'admin';
      await user.save({ session });

      await AuditLog.create(
        [
          {
            actorId: user._id,
            action: 'admin_promoted_cli',
            targetType: 'user',
            targetId: user._id,
            meta: { email: user.email, via: 'scripts/create-admin.js' },
            createdAt: new Date(),
          },
        ],
        { session }
      );
    }

    return {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      alreadyAdmin,
    };
  });
}

function parseEmailArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--email=')) {
      return arg.slice('--email='.length);
    }
    if (arg === '--email' && argv[i + 1]) {
      return argv[i + 1];
    }
  }
  return process.env.ADMIN_EMAIL || '';
}

async function main() {
  const email = parseEmailArg(process.argv.slice(2));
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI environment variable is required.');
    process.exit(1);
  }

  await connectDatabase(uri);
  try {
    const result = await promoteAdminByEmail(email);
    if (result.alreadyAdmin) {
      console.log(`User ${result.email} (${result.id}) is already an admin.`);
    } else {
      console.log(`Promoted ${result.email} (${result.id}) to admin.`);
    }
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

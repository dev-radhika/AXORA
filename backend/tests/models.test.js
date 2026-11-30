import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SHARED_ENUMS as BACKEND_ENUMS } from '../src/shared/enums.js';
import { SHARED_ENUMS as FRONTEND_ENUMS } from '../../frontend/src/constants/enums.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { withTransaction } from '../src/lib/transaction.js';
import {
  ALL_MODELS,
  Message,
  Profile,
  Project,
  ProjectMember,
  Skill,
  User,
} from '../src/shared/models.js';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDatabase(replSet.getUri(), { nodeEnv: 'test' });
  for (const Model of ALL_MODELS) {
    await Model.createCollection();
    await Model.syncIndexes();
  }
});

beforeEach(async () => {
  for (const Model of ALL_MODELS) {
    await Model.deleteMany({});
  }
});

afterAll(async () => {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
  }
});

describe('Mongoose models, indexes, enum parity and transactions (T0.6, T3.1)', () => {
  it('keeps frontend and backend shared enums identical', () => {
    expect(FRONTEND_ENUMS).toEqual(BACKEND_ENUMS);
  });

  it('registers and syncs indexes for all 18 schema collections', async () => {
    expect(ALL_MODELS).toHaveLength(18);

    const userIndexes = await User.collection.indexes();
    expect(userIndexes.some((i) => i.key.email === 1 && i.unique)).toBe(true);
    expect(
      userIndexes.some(
        (i) => i.key.googleId === 1 && i.unique && i.partialFilterExpression?.googleId?.$exists
      )
    ).toBe(true);

    const skillIndexes = await Skill.collection.indexes();
    expect(
      skillIndexes.some(
        (i) => i.key.aliases === 1 && i.unique && i.partialFilterExpression?.['aliases.0']?.$exists
      )
    ).toBe(true);

    const memberIndexes = await ProjectMember.collection.indexes();
    expect(
      memberIndexes.some((i) => i.key.projectId === 1 && i.key.userId === 1 && i.unique)
    ).toBe(true);
  });

  it('rejects unknown fields via strict: throw', async () => {
    await expect(
      User.create({
        name: 'Asha Verma',
        email: 'asha@example.com',
        unexpectedField: 'blocked',
      })
    ).rejects.toThrow();
  });

  it('AC-PRO-2.4 allows multiple skills with empty aliases without index collisions', async () => {
    const s1 = await Skill.create({ name: 'Rust', slug: 'rust', aliases: [] });
    const s2 = await Skill.create({ name: 'Go', slug: 'go', aliases: [] });
    expect(s1._id).toBeDefined();
    expect(s2._id).toBeDefined();
  });

  it('computes reputationScore virtual per PRD REP-3', async () => {
    const user = await User.create({ name: 'Ravi Kumar', email: 'ravi@example.com' });
    const p0 = await Profile.create({ userId: user._id });
    expect(p0.reputationScore).toBeNull();

    p0.ratingSum = 5;
    p0.ratingCount = 1;
    expect(p0.reputationScore).toBeCloseTo(3.75, 5);

    p0.ratingSum = 9;
    p0.ratingCount = 2;
    expect(p0.reputationScore).toBeCloseTo(26.5 / 7, 5);
  });

  it('enforces Message conditional text validation for active vs soft-deleted messages', async () => {
    const owner = await User.create({ name: 'Neha Singh', email: 'neha@example.com' });
    const skill = await Skill.create({ name: 'Node.js', slug: 'nodejs', aliases: ['node'] });
    const project = await Project.create({
      ownerId: owner._id,
      title: 'Campus Event Finder',
      description: 'A web application that helps students discover and coordinate college events.',
      domain: 'web',
      requiredSkillIds: [skill._id],
      hoursPerWeek: 8,
      teamSize: 4,
    });

    await expect(
      Message.create({
        projectId: project._id,
        senderId: owner._id,
        seq: 1,
        clientMessageId: 'uuid-1',
      })
    ).rejects.toThrow();

    const deletedMsg = await Message.create({
      projectId: project._id,
      senderId: owner._id,
      seq: 2,
      clientMessageId: 'uuid-2',
      deletedAt: new Date(),
    });
    expect(deletedMsg.deletedAt).toBeInstanceOf(Date);
  });

  it('commits project + owner membership atomically and rolls back on failure via withTransaction', async () => {
    const owner = await User.create({ name: 'Meera Nair', email: 'meera@example.com' });
    const skill = await Skill.create({ name: 'React', slug: 'react', aliases: ['reactjs'] });

    // Commit path
    const createdProject = await withTransaction(async (session) => {
      const [project] = await Project.create(
        [
          {
            ownerId: owner._id,
            title: 'Open Lab Scheduler',
            description: 'Coordinates laboratory equipment bookings across departments and student teams.',
            domain: 'web',
            requiredSkillIds: [skill._id],
            hoursPerWeek: 6,
            teamSize: 2,
          },
        ],
        { session }
      );
      await ProjectMember.create(
        [
          {
            projectId: project._id,
            userId: owner._id,
            role: 'owner',
            joinStatus: 'active',
            source: 'owner',
            joinedAt: new Date(),
          },
        ],
        { session }
      );
      return project;
    });

    expect(await Project.countDocuments({ _id: createdProject._id })).toBe(1);
    expect(await ProjectMember.countDocuments({ projectId: createdProject._id })).toBe(1);

    // Conditional capacity update ($expr) succeeds for seat 2, then refuses seat 3
    const seat2 = await Project.updateOne(
      {
        _id: createdProject._id,
        status: { $in: ['open', 'in_progress'] },
        isHidden: false,
        $expr: { $lt: ['$memberCount', '$teamSize'] },
      },
      { $inc: { memberCount: 1 } }
    );
    expect(seat2.modifiedCount).toBe(1);

    const seat3 = await Project.updateOne(
      {
        _id: createdProject._id,
        status: { $in: ['open', 'in_progress'] },
        isHidden: false,
        $expr: { $lt: ['$memberCount', '$teamSize'] },
      },
      { $inc: { memberCount: 1 } }
    );
    expect(seat3.modifiedCount).toBe(0);

    // Rollback path
    await expect(
      withTransaction(async (session) => {
        await Project.create(
          [
            {
              ownerId: owner._id,
              title: 'Rolled Back Project',
              description: 'This project should never be persisted because the transaction throws.',
              domain: 'data',
              requiredSkillIds: [skill._id],
              hoursPerWeek: 5,
              teamSize: 3,
            },
          ],
          { session }
        );
        throw new Error('simulated-failure');
      })
    ).rejects.toThrow('simulated-failure');

    expect(await Project.countDocuments({ title: 'Rolled Back Project' })).toBe(0);
    expect(mongoose.connection.readyState).toBe(1);
  });
});

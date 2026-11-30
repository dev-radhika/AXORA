import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, finalizeApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { createLogger } from '../src/lib/logger.js';
import { createMailer } from '../src/lib/mailer.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { isBlocked } from '../src/modules/safety/block.service.js';
import { seedSkills } from '../src/modules/skills/skill.service.js';
import {
  ALL_MODELS,
  Project,
  ProjectMember,
  Report,
  Skill,
  User,
} from '../src/shared/models.js';

const ORIGIN = 'http://localhost:5173';

function makeConfig() {
  return Object.freeze({
    NODE_ENV: 'test',
    PORT: 4000,
    APP_ORIGIN: ORIGIN,
    APP_URL: '',
    LOG_LEVEL: 'silent',
    TRUST_PROXY: 0,
    JWT_ACCESS_SECRET: 'test-jwt-secret-must-be-at-least-32-chars-long-1234',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 14,
    COOKIE_SECURE: false,
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_REDIRECT_URI: '',
    OAUTH_COOKIE_SECRET: crypto.randomBytes(32).toString('base64'),
    MATCHER_URL: 'http://localhost:5001',
    MATCHER_API_KEY: 'test-matcher-key-at-least-32-characters-long-9999',
    MATCHER_TIMEOUT_MS: 5000,
    MAIL_PROVIDER: 'console',
    RESEND_API_KEY: '',
    MAIL_FROM: 'AXORA <no-reply@example.com>',
    MAIL_DAILY_LIMIT: 100,
    TERMS_VERSION: '1.0',
    PRIVACY_VERSION: '1.0',
  });
}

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

function buildApp() {
  const config = makeConfig();
  const logger = createLogger({ level: 'silent' });
  const mailer = createMailer({ config, logger, customTransport: async () => {} });
  const passThrough = createRateLimiter({ windowMs: 60_000, limit: 5000 });
  const app = createApp({
    config,
    logger,
    mailer,
    rateLimiter: passThrough,
    reportLimiter: passThrough,
    authLimiters: {
      register: passThrough,
      loginIp: passThrough,
      loginAccount: passThrough,
      resend: passThrough,
      forgot: passThrough,
      oauth: passThrough,
    },
  });
  return finalizeApp(app);
}

async function createLoggedInUser(app, { name, email, verified = true }) {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'strong-passphrase-123',
    ageConfirmed: true,
    termsVersion: '1.0',
    privacyVersion: '1.0',
  });
  if (verified) {
    await User.updateOne({ _id: reg.body.data.userId }, { $set: { emailVerifiedAt: new Date() } });
  }
  const login = await request(app).post('/api/v1/auth/login').send({
    email,
    password: 'strong-passphrase-123',
  });
  return {
    userId: reg.body.data.userId,
    token: login.body.data.accessToken,
  };
}

describe('PRO-1 to PRO-5, Skills catalogue, and SAF-2 Block (T03)', () => {
  it('AC-PRO-2.1 / 2.2 / 2.4 seeds ~155 skills idempotently, maps JS/js /JavaScript to one skill, keeps C/C++/C# distinct', async () => {
    const firstRun = await seedSkills();
    expect(firstRun.total).toBeGreaterThanOrEqual(145);

    // AC-PRO-2.4: running seed twice creates no duplicates, including skills with empty aliases
    const secondRun = await seedSkills();
    expect(secondRun.total).toBe(firstRun.total);
    expect(secondRun.upserted).toBe(0);
    expect(secondRun.matched).toBe(firstRun.total);
    const emptyAliasSkills = await Skill.countDocuments({ aliases: { $size: 0 } });
    expect(emptyAliasSkills).toBeGreaterThan(10);

    const app = buildApp();
    const { token } = await createLoggedInUser(app, {
      name: 'Skill Tester',
      email: 'skill@example.com',
      verified: false, // Auth access works even before email verification
    });

    // AC-PRO-2.1: JS, "js ", JavaScript all resolve to the exact same skill ID
    const q1 = await request(app)
      .get('/api/v1/skills?q=JS')
      .set('Authorization', `Bearer ${token}`);
    const q2 = await request(app)
      .get('/api/v1/skills?q=js%20')
      .set('Authorization', `Bearer ${token}`);
    const q3 = await request(app)
      .get('/api/v1/skills?q=JavaScript')
      .set('Authorization', `Bearer ${token}`);

    expect(q1.status).toBe(200);
    expect(q1.body.data[0].name).toBe('JavaScript');
    expect(q2.body.data[0].id).toBe(q1.body.data[0].id);
    expect(q3.body.data[0].id).toBe(q1.body.data[0].id);

    // AC-PRO-2.2: C, C++, C# remain three distinct skills
    const cRes = await request(app)
      .get('/api/v1/skills?q=C')
      .set('Authorization', `Bearer ${token}`);
    const cppRes = await request(app)
      .get('/api/v1/skills?q=C%2B%2B')
      .set('Authorization', `Bearer ${token}`);
    const csRes = await request(app)
      .get('/api/v1/skills?q=C%23')
      .set('Authorization', `Bearer ${token}`);

    const cSkill = cRes.body.data.find((s) => s.name === 'C');
    const cppSkill = cppRes.body.data.find((s) => s.name === 'C++');
    const csSkill = csRes.body.data.find((s) => s.name === 'C#');
    expect(cSkill).toBeTruthy();
    expect(cppSkill).toBeTruthy();
    expect(csSkill).toBeTruthy();
    expect(new Set([cSkill.id, cppSkill.id, csSkill.id]).size).toBe(3);

    // AC-PRO-2.5: unverified logged-in user can request a missing skill
    const reqSkill = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .send({
        targetType: 'skill_request',
        reason: 'other',
        details: 'Please add Zig programming language to the catalogue.',
      });
    expect(reqSkill.status).toBe(201);
    expect(await Report.countDocuments({ targetType: 'skill_request' })).toBe(1);
  });

  it('AC-PRO-1.1 / 1.2 / 1.3 / AC-PRO-2.3 / AC-PRO-3.1 / 3.2 / AC-PRO-4.1 / 4.2 / T03 persists profile, enforces limits, completeness and visibility', async () => {
    await seedSkills();
    const app = buildApp();
    const skills = await Skill.find({}).limit(35).lean();
    const skillIds3 = skills.slice(0, 3).map((s) => String(s._id));

    const { token } = await createLoggedInUser(app, {
      name: 'Asha Verma',
      email: 'asha.pro@example.com',
      verified: true,
    });

    // AC-PRO-1.1 / T03 / AC-PRO-3.1: save complete profile and confirm persistence across login
    const saveRes = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        headline: 'Full-stack engineer',
        bio: 'Building collaborative student tools.',
        userType: 'student',
        skillIds: skillIds3,
        interests: ['web', 'ai_ml'],
        experienceLevel: 'intermediate',
        goals: ['hackathon', 'side_project'],
        availability: 'available',
        hoursPerWeek: 12,
        links: { github: 'https://github.com/asha-example' },
        isDiscoverable: true,
      });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.isComplete).toBe(true);
    expect(saveRes.body.data.matchEligible).toBe(true);
    expect(saveRes.body.data.missingFields).toEqual([]);

    // Re-login and verify persistence
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'asha.pro@example.com',
      password: 'strong-passphrase-123',
    });
    const fetchAgain = await request(app)
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${relogin.body.data.accessToken}`);
    expect(fetchAgain.status).toBe(200);
    expect(fetchAgain.body.data.headline).toBe('Full-stack engineer');
    expect(fetchAgain.body.data.skillIds).toEqual(skillIds3);
    expect(fetchAgain.body.data.hoursPerWeek).toBe(12);

    // AC-PRO-1.2: schema limits rejected (>30 skills, 81 hours, non-https link)
    expect(
      (
        await request(app)
          .put('/api/v1/me/profile')
          .set('Authorization', `Bearer ${token}`)
          .send({ skillIds: skills.slice(0, 31).map((s) => String(s._id)) })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .put('/api/v1/me/profile')
          .set('Authorization', `Bearer ${token}`)
          .send({ hoursPerWeek: 81 })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .put('/api/v1/me/profile')
          .set('Authorization', `Bearer ${token}`)
          .send({ links: { github: 'http://insecure.example.com' } })
      ).status
    ).toBe(400);

    // AC-PRO-1.3: read-only fields rejected
    for (const forbidden of [
      { ratingSum: 50 },
      { ratingCount: 10 },
      { isComplete: true },
      { matchEligible: true },
    ]) {
      const r = await request(app)
        .put('/api/v1/me/profile')
        .set('Authorization', `Bearer ${token}`)
        .send(forbidden);
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
    }

    // AC-PRO-2.3: duplicate or unknown skill IDs rejected
    expect(
      (
        await request(app)
          .put('/api/v1/me/profile')
          .set('Authorization', `Bearer ${token}`)
          .send({ skillIds: [skillIds3[0], skillIds3[0]] })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .put('/api/v1/me/profile')
          .set('Authorization', `Bearer ${token}`)
          .send({ skillIds: [new mongoose.Types.ObjectId().toString()] })
      ).status
    ).toBe(400);

    // AC-PRO-4.1 & 4.2: discoverability / availability toggle matchEligible off and back on
    const hidden = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ isDiscoverable: false });
    expect(hidden.body.data.isComplete).toBe(true);
    expect(hidden.body.data.matchEligible).toBe(false);

    const unavailable = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ isDiscoverable: true, availability: 'unavailable' });
    expect(unavailable.body.data.matchEligible).toBe(false);

    const restored = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ isDiscoverable: true, availability: 'available' });
    expect(restored.body.data.matchEligible).toBe(true);

    // AC-PRO-3.2: removing any required field makes profile incomplete and lists it in missingFields
    const incomplete = await request(app)
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ skillIds: skillIds3.slice(0, 2) });
    expect(incomplete.body.data.isComplete).toBe(false);
    expect(incomplete.body.data.matchEligible).toBe(false);
    expect(incomplete.body.data.missingFields).toContain('skillIds');
  });

  it('AC-PRO-5.1 / 5.2 / AC-SAF-2.1 to 2.5 public profile strips private fields, block cancels pending requests, hides profiles bidirectionally, bumps accessVersion, unblock restores contact', async () => {
    await seedSkills();
    const app = buildApp();
    const [skill] = await Skill.find({}).limit(1).lean();

    const userA = await createLoggedInUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
      verified: true,
    });
    const userB = await createLoggedInUser(app, {
      name: 'Bob',
      email: 'bob@example.com',
      verified: true,
    });

    // AC-PRO-5.1: public profile contains no email, passwordHash, role, or security fields
    const pubB = await request(app)
      .get(`/api/v1/users/${userB.userId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(pubB.status).toBe(200);
    expect(pubB.body.data.name).toBe('Bob');
    expect(pubB.body.data.email).toBeUndefined();
    expect(pubB.body.data.passwordHash).toBeUndefined();
    expect(pubB.body.data.role).toBeUndefined();
    expect(pubB.body.data.suspendedReason).toBeUndefined();
    expect(pubB.body.data.failedLoginCount).toBeUndefined();
    expect(pubB.body.data.reputation).toEqual({ score: null, count: 0 });

    // Create a project owned by Alice with a pending request from Bob and an active project shared by both
    const pendingProject = await Project.create({
      ownerId: userA.userId,
      title: 'Pending Team Project',
      description: 'Testing pending request cancellation when one user blocks the other.',
      domain: 'web',
      requiredSkillIds: [skill._id],
      hoursPerWeek: 6,
      teamSize: 4,
    });
    const pendingReq = await ProjectMember.create({
      projectId: pendingProject._id,
      userId: userB.userId,
      role: 'member',
      joinStatus: 'requested',
      source: 'request',
    });

    const sharedProject = await Project.create({
      ownerId: userA.userId,
      title: 'Existing Shared Project',
      description: 'Existing active shared memberships must remain untouched after a block.',
      domain: 'web',
      requiredSkillIds: [skill._id],
      hoursPerWeek: 6,
      teamSize: 4,
      memberCount: 2,
    });
    const activeMembership = await ProjectMember.create({
      projectId: sharedProject._id,
      userId: userB.userId,
      role: 'member',
      joinStatus: 'active',
      source: 'request',
      joinedAt: new Date(),
    });

    const beforeA = await User.findById(userA.userId);
    const beforeB = await User.findById(userB.userId);

    // AC-SAF-2.1 / 2.2 / 2.3 / 2.4: Alice blocks Bob
    const blockRes = await request(app)
      .put(`/api/v1/users/${userB.userId}/block`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(blockRes.status).toBe(204);

    // Shared isBlocked check works in both directions
    expect(await isBlocked(userA.userId, userB.userId)).toBe(true);
    expect(await isBlocked(userB.userId, userA.userId)).toBe(true);

    // Pending request cancelled; active shared membership preserved
    const updatedPending = await ProjectMember.findById(pendingReq._id);
    expect(updatedPending.joinStatus).toBe('cancelled');
    const updatedActive = await ProjectMember.findById(activeMembership._id);
    expect(updatedActive.joinStatus).toBe('active');

    // accessVersion incremented on both users for transactional concurrency guard (AC-SAF-2.4)
    const afterA = await User.findById(userA.userId);
    const afterB = await User.findById(userB.userId);
    expect(afterA.accessVersion).toBe(beforeA.accessVersion + 1);
    expect(afterB.accessVersion).toBe(beforeB.accessVersion + 1);

    // AC-PRO-5.2: neither can view the other's public profile (404)
    expect(
      (
        await request(app)
          .get(`/api/v1/users/${userB.userId}`)
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/users/${userA.userId}`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);

    // Blocked list shows Bob for Alice
    const blocksList = await request(app)
      .get('/api/v1/me/blocks')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(blocksList.status).toBe(200);
    expect(blocksList.body.data).toHaveLength(1);
    expect(blocksList.body.data[0].id).toBe(userB.userId);

    // AC-SAF-2.5: Unblocking restores profile visibility without restoring cancelled request
    const unblockRes = await request(app)
      .delete(`/api/v1/users/${userB.userId}/block`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(unblockRes.status).toBe(204);
    expect(await isBlocked(userA.userId, userB.userId)).toBe(false);

    expect(
      (
        await request(app)
          .get(`/api/v1/users/${userB.userId}`)
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(200);
    expect((await ProjectMember.findById(pendingReq._id)).joinStatus).toBe('cancelled');

    // AC-PRO-5.2: Deleted user returns 404
    await User.updateOne(
      { _id: userB.userId },
      { $set: { accountStatus: 'deleted', deletedAt: new Date() } }
    );
    expect(
      (
        await request(app)
          .get(`/api/v1/users/${userB.userId}`)
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(404);
  });
});

import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';
import { Consent } from '../src/modules/auth/consent.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { Profile } from '../src/modules/profiles/profile.model.js';
import { recomputeMatchEligibility } from '../src/modules/profiles/profile.service.js';
import { Project } from '../src/modules/projects/project.model.js';
import { Skill } from '../src/modules/skills/skill.model.js';
import { seedSkills } from '../src/modules/skills/skill.service.js';
import { ProjectMember } from '../src/modules/team/projectMember.model.js';
import { User } from '../src/modules/users/user.model.js';

dotenv.config();

const DEMO_PASSWORD_DEFAULT = 'DemoAccount-NotForProduction-2026';

export const SYNTHETIC_DEMO_USERS = [
  {
    name: 'Asha Verma (Synthetic Demo)',
    email: 'asha.demo@synthetic.axora.invalid',
    headline: 'Frontend engineer building accessible web apps',
    bio: 'Synthetic demo profile. Focused on React, TypeScript, and Node.js interfaces for campus and open-source teams.',
    userType: 'student',
    skillSlugs: ['javascript', 'typescript', 'react', 'nodejs', 'tailwindcss'],
    interests: ['web', 'design', 'open_source'],
    experienceLevel: 'intermediate',
    goals: ['academic_project', 'hackathon', 'side_project'],
    availability: 'available',
    hoursPerWeek: 10,
    links: { github: 'https://github.com/example-asha-demo' },
  },
  {
    name: 'Ravi Sharma (Synthetic Demo)',
    email: 'ravi.demo@synthetic.axora.invalid',
    headline: 'Backend developer working with Node.js and MongoDB',
    bio: 'Synthetic demo profile. Experienced with Express REST APIs, MongoDB transactions, and Docker deployments.',
    userType: 'developer',
    skillSlugs: ['nodejs', 'express', 'mongodb', 'javascript', 'docker'],
    interests: ['web', 'cloud_devops', 'data'],
    experienceLevel: 'intermediate',
    goals: ['side_project', 'startup'],
    availability: 'available',
    hoursPerWeek: 8,
    links: { github: 'https://github.com/example-ravi-demo' },
  },
  {
    name: 'Meera Nair (Synthetic Demo)',
    email: 'meera.demo@synthetic.axora.invalid',
    headline: 'Machine learning and Python developer',
    bio: 'Synthetic demo profile. Builds TF-IDF search pipelines, Flask APIs, and data analysis notebooks in Python.',
    userType: 'student',
    skillSlugs: ['python', 'flask', 'scikit-learn', 'pandas', 'sql'],
    interests: ['ai_ml', 'data', 'web'],
    experienceLevel: 'advanced',
    goals: ['academic_project', 'hackathon'],
    availability: 'available',
    hoursPerWeek: 12,
    links: { github: 'https://github.com/example-meera-demo' },
  },
  {
    name: 'Kabir Patel (Synthetic Demo)',
    email: 'kabir.demo@synthetic.axora.invalid',
    headline: 'Systems programmer working in C, C++, and C#',
    bio: 'Synthetic demo profile. Interested in low-latency C++ tooling, .NET services, and embedded IoT telemetry.',
    userType: 'freelancer',
    skillSlugs: ['c', 'cpp', 'csharp', 'dotnet', 'linux'],
    interests: ['iot', 'cybersecurity', 'cloud_devops'],
    experienceLevel: 'advanced',
    goals: ['freelance', 'side_project'],
    availability: 'available',
    hoursPerWeek: 6,
    links: { github: 'https://github.com/example-kabir-demo' },
  },
  {
    name: 'Priya Iyer (Synthetic Demo)',
    email: 'priya.demo@synthetic.axora.invalid',
    headline: 'UI designer and frontend contributor',
    bio: 'Synthetic demo profile. Designs clear light-theme interfaces in Figma and implements responsive CSS and React views.',
    userType: 'student',
    skillSlugs: ['figma', 'html', 'css', 'react', 'javascript'],
    interests: ['design', 'web', 'open_source'],
    experienceLevel: 'beginner',
    goals: ['learning', 'hackathon'],
    availability: 'available',
    hoursPerWeek: 8,
    links: { portfolio: 'https://example.com/priya-demo' },
  },
];

export const SYNTHETIC_DEMO_PROJECTS = [
  {
    ownerEmail: 'asha.demo@synthetic.axora.invalid',
    title: '[Synthetic Demo] Campus event finder',
    description:
      'Synthetic demo project. A responsive web application that lists and recommends college workshops, hackathons, and club sessions to students using Node.js and React.',
    domain: 'web',
    requiredSkillSlugs: ['javascript', 'react', 'nodejs', 'mongodb'],
    preferredExperience: 'intermediate',
    hoursPerWeek: 8,
    teamSize: 4,
    status: 'open',
  },
  {
    ownerEmail: 'meera.demo@synthetic.axora.invalid',
    title: '[Synthetic Demo] Open study notes indexer',
    description:
      'Synthetic demo project. A lightweight Python and Flask search engine using TF-IDF ranking to help student cohorts find past lecture notes and lab guides quickly.',
    domain: 'ai_ml',
    requiredSkillSlugs: ['python', 'flask', 'scikit-learn', 'react'],
    preferredExperience: 'any',
    hoursPerWeek: 10,
    teamSize: 3,
    status: 'open',
  },
  {
    ownerEmail: 'kabir.demo@synthetic.axora.invalid',
    title: '[Synthetic Demo] Lab sensor telemetry collector',
    description:
      'Synthetic demo project. Collects serial readings from classroom microcontrollers with a C++ agent and publishes clean summaries through a .NET and Node.js gateway.',
    domain: 'iot',
    requiredSkillSlugs: ['c', 'cpp', 'dotnet', 'nodejs'],
    preferredExperience: 'intermediate',
    hoursPerWeek: 6,
    teamSize: 4,
    status: 'in_progress',
  },
];

/**
 * Seeds clearly labelled synthetic demo accounts, projects, requests, and notifications.
 * Strictly refuses to run when NODE_ENV === 'production' (database_schema.md §6).
 */
export async function seedDemo({ env = process.env } = {}) {
  if ((env.NODE_ENV || '').toLowerCase() === 'production') {
    throw new Error('Refusing to run synthetic demo seed in production (NODE_ENV=production).');
  }

  await seedSkills();
  const skills = await Skill.find({ isActive: true }).select('_id slug').lean();
  const skillBySlug = new Map(skills.map((s) => [s.slug, s._id]));

  const termsVersion = env.TERMS_VERSION || '1.0';
  const privacyVersion = env.PRIVACY_VERSION || '1.0';
  const passwordHash = await hashPassword(DEMO_PASSWORD_DEFAULT);
  const now = new Date();

  const userByEmail = new Map();

  for (const spec of SYNTHETIC_DEMO_USERS) {
    let user = await User.findOne({ email: spec.email });
    if (!user) {
      user = await User.create({
        name: spec.name,
        email: spec.email,
        passwordHash,
        emailVerifiedAt: now,
        role: 'user',
        accountStatus: 'active',
        lastActiveAt: now,
      });
      await Consent.create({
        userId: user._id,
        termsVersion,
        privacyVersion,
        ageConfirmed: true,
        acceptedAt: now,
      });
    }

    const skillIds = spec.skillSlugs
      .map((slug) => skillBySlug.get(slug))
      .filter(Boolean);

    await Profile.findOneAndUpdate(
      { userId: user._id },
      {
        $set: {
          headline: spec.headline,
          bio: spec.bio,
          userType: spec.userType,
          skillIds,
          interests: spec.interests,
          experienceLevel: spec.experienceLevel,
          goals: spec.goals,
          availability: spec.availability,
          hoursPerWeek: spec.hoursPerWeek,
          links: spec.links,
          isDiscoverable: true,
          lastActiveAt: now,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );

    await recomputeMatchEligibility(user._id);
    userByEmail.set(spec.email, user);
  }

  const projectByTitle = new Map();
  for (const spec of SYNTHETIC_DEMO_PROJECTS) {
    const owner = userByEmail.get(spec.ownerEmail);
    if (!owner) continue;

    let project = await Project.findOne({ ownerId: owner._id, title: spec.title });
    const requiredSkillIds = spec.requiredSkillSlugs
      .map((slug) => skillBySlug.get(slug))
      .filter(Boolean);

    if (!project) {
      project = await Project.create({
        ownerId: owner._id,
        title: spec.title,
        description: spec.description,
        domain: spec.domain,
        requiredSkillIds,
        preferredExperience: spec.preferredExperience,
        hoursPerWeek: spec.hoursPerWeek,
        teamSize: spec.teamSize,
        memberCount: 1,
        isRecruiting: true,
        status: spec.status,
        isHidden: false,
      });

      await ProjectMember.updateOne(
        { projectId: project._id, userId: owner._id },
        {
          $setOnInsert: {
            projectId: project._id,
            userId: owner._id,
            role: 'owner',
            joinStatus: 'active',
            source: 'owner',
            joinedAt: now,
            history: [{ status: 'active', at: now, byUserId: owner._id }],
          },
        },
        { upsert: true }
      );
    }

    projectByTitle.set(spec.title, project);
  }

  // Create one pending join request (Priya -> Campus event finder) and one invite (Asha -> Ravi)
  const campusProject = projectByTitle.get('[Synthetic Demo] Campus event finder');
  const asha = userByEmail.get('asha.demo@synthetic.axora.invalid');
  const ravi = userByEmail.get('ravi.demo@synthetic.axora.invalid');
  const priya = userByEmail.get('priya.demo@synthetic.axora.invalid');

  if (campusProject && asha && priya) {
    const existingReq = await ProjectMember.findOne({
      projectId: campusProject._id,
      userId: priya._id,
    });
    if (!existingReq) {
      const reqDoc = await ProjectMember.create({
        projectId: campusProject._id,
        userId: priya._id,
        role: 'member',
        joinStatus: 'requested',
        source: 'request',
        message: 'Synthetic demo request: happy to help with responsive layouts and Figma prototypes.',
        requestedAt: now,
        history: [{ status: 'requested', at: now, byUserId: priya._id }],
      });
      await Notification.create({
        userId: asha._id,
        type: 'join_requested',
        data: {
          projectId: campusProject._id,
          actorId: priya._id,
          entityId: reqDoc._id,
        },
      });
    }
  }

  if (campusProject && asha && ravi) {
    const existingInv = await ProjectMember.findOne({
      projectId: campusProject._id,
      userId: ravi._id,
    });
    if (!existingInv) {
      const invDoc = await ProjectMember.create({
        projectId: campusProject._id,
        userId: ravi._id,
        role: 'member',
        joinStatus: 'invited',
        source: 'invite',
        message: 'Synthetic demo invitation: your Node.js and MongoDB skills fit our API work.',
        requestedAt: now,
        history: [{ status: 'invited', at: now, byUserId: asha._id }],
      });
      await Notification.create({
        userId: ravi._id,
        type: 'invite_received',
        data: {
          projectId: campusProject._id,
          actorId: asha._id,
          entityId: invDoc._id,
        },
      });
    }
  }

  return {
    users: userByEmail.size,
    projects: projectByTitle.size,
  };
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  if ((process.env.NODE_ENV || '').toLowerCase() === 'production') {
    console.error('Refusing to run synthetic demo seed in production (NODE_ENV=production).');
    process.exit(1);
  }
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is required to run seed-demo.');
    process.exit(1);
  }
  connectDatabase(process.env.MONGODB_URI)
    .then(() => seedDemo({ env: process.env }))
    .then((summary) => {
      console.log(
        `Synthetic demo seed complete: ${summary.users} demo users, ${summary.projects} demo projects.`
      );
      return disconnectDatabase();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('seed-demo failed:', err.message);
      process.exit(1);
    });
}

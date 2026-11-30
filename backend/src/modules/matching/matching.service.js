import mongoose from 'mongoose';
import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { computeReputationScore } from '../profiles/profile.model.js';
import { Profile } from '../profiles/profile.model.js';
import { Project } from '../projects/project.model.js';
import { serializeProjects } from '../projects/project.service.js';
import { getBlockedUserIds } from '../safety/block.service.js';
import { Skill } from '../skills/skill.model.js';
import { ProjectMember } from '../team/projectMember.model.js';
import { User } from '../users/user.model.js';

export const SCORING_VERSION = 'v1';
export const MAX_POOL_SIZE = 500;

const EXPERIENCE_LEVEL_MAP = Object.freeze({
  beginner: 1,
  intermediate: 2,
  advanced: 3,
});

function roundFactor(val) {
  return Math.round(Number(val) * 10000) / 10000;
}

export function computeSkillFactor(requiredSkillIds, candidateSkillIds) {
  const candSet = new Set((candidateSkillIds || []).map(String));
  const matchedSkillIds = [];
  const missingSkillIds = [];
  for (const reqId of requiredSkillIds || []) {
    const sid = String(reqId);
    if (candSet.has(sid)) {
      matchedSkillIds.push(sid);
    } else {
      missingSkillIds.push(sid);
    }
  }
  const total = (requiredSkillIds || []).length;
  const skill = total > 0 ? matchedSkillIds.length / total : 0;
  return { skill, matchedSkillIds, missingSkillIds };
}

export function computeInterestFactor(domain, interests) {
  if (!domain || !Array.isArray(interests)) return 0;
  return interests.includes(domain) ? 1 : 0;
}

export function computeExperienceFactor(candidateLevel, preferredExperience) {
  const pref = preferredExperience || 'any';
  if (pref === 'any') return 1;
  const candVal = EXPERIENCE_LEVEL_MAP[candidateLevel];
  const prefVal = EXPERIENCE_LEVEL_MAP[pref];
  if (candVal === undefined || prefVal === undefined) return 0;
  return Math.max(0, 1 - 0.5 * Math.abs(candVal - prefVal));
}

export function computeAvailabilityFactor(candidateHours, projectHours) {
  if (!candidateHours || !projectHours || projectHours <= 0) return 0;
  return Math.min(1, Math.max(0, candidateHours / projectHours));
}

export function computeStandardScore({ skill, text, interest, experience, availability }) {
  return (
    0.45 * skill +
    0.20 * text +
    0.15 * interest +
    0.10 * experience +
    0.10 * availability
  );
}

/**
 * Fallback formula from architecture.md §6:
 * basic = (0.45*skill + 0.15*interest + 0.10*experience + 0.10*availability) / 0.80
 * Requires skill > 0, breakdown.text is null.
 */
export function computeBasicFallbackScore({ skill, interest, experience, availability }) {
  return (0.45 * skill + 0.15 * interest + 0.10 * experience + 0.10 * availability) / 0.8;
}

export function rankBasicCandidates(project, candidates, limit = 20) {
  const ranked = [];
  for (const cand of candidates) {
    const { skill, matchedSkillIds, missingSkillIds } = computeSkillFactor(
      project.skillIds,
      cand.skillIds
    );
    if (skill <= 0) continue;

    const interest = computeInterestFactor(project.domain, cand.interests);
    const experience = computeExperienceFactor(
      cand.experienceLevel,
      project.preferredExperience
    );
    const availability = computeAvailabilityFactor(
      cand.hoursPerWeek,
      project.hoursPerWeek
    );
    const score = computeBasicFallbackScore({ skill, interest, experience, availability });

    ranked.push({
      id: String(cand.id),
      score,
      breakdown: {
        skill: roundFactor(skill),
        text: null,
        interest: roundFactor(interest),
        experience: roundFactor(experience),
        availability: roundFactor(availability),
      },
      matchedSkillIds,
      missingSkillIds,
    });
  }

  ranked.sort((a, b) => {
    const scoreDiff = Math.round(b.score * 1e12) - Math.round(a.score * 1e12);
    if (scoreDiff !== 0) return scoreDiff;
    const skillDiff = Math.round(b.breakdown.skill * 1e12) - Math.round(a.breakdown.skill * 1e12);
    if (skillDiff !== 0) return skillDiff;
    return a.id.localeCompare(b.id);
  });

  return ranked.slice(0, limit);
}

export function rankBasicProjects(user, projects, limit = 20) {
  const ranked = [];
  for (const proj of projects) {
    const { skill, matchedSkillIds, missingSkillIds } = computeSkillFactor(
      proj.skillIds,
      user.skillIds
    );
    if (skill <= 0) continue;

    const interest = computeInterestFactor(proj.domain, user.interests);
    const experience = computeExperienceFactor(
      user.experienceLevel,
      proj.preferredExperience
    );
    const availability = computeAvailabilityFactor(
      user.hoursPerWeek,
      proj.hoursPerWeek
    );
    const score = computeBasicFallbackScore({ skill, interest, experience, availability });

    ranked.push({
      id: String(proj.id),
      score,
      breakdown: {
        skill: roundFactor(skill),
        text: null,
        interest: roundFactor(interest),
        experience: roundFactor(experience),
        availability: roundFactor(availability),
      },
      matchedSkillIds,
      missingSkillIds,
    });
  }

  ranked.sort((a, b) => {
    const scoreDiff = Math.round(b.score * 1e12) - Math.round(a.score * 1e12);
    if (scoreDiff !== 0) return scoreDiff;
    const skillDiff = Math.round(b.breakdown.skill * 1e12) - Math.round(a.breakdown.skill * 1e12);
    if (skillDiff !== 0) return skillDiff;
    return a.id.localeCompare(b.id);
  });

  return ranked.slice(0, limit);
}

function buildProjectText(project, skillNameMap) {
  const skillNames = (project.requiredSkillIds || [])
    .map((id) => skillNameMap.get(String(id))?.name)
    .filter(Boolean);
  return [project.title || '', project.description || '', ...skillNames]
    .filter(Boolean)
    .join(' ')
    .trim();
}

function buildCandidateText(profile, skillNameMap) {
  // Fairness (AC-MAT-5.1 / 5.2 / 5.3): NEVER include name, email, reputation, gender, or college.
  const skillNames = (profile.skillIds || [])
    .map((id) => skillNameMap.get(String(id))?.name)
    .filter(Boolean);
  return [
    profile.headline || '',
    profile.bio || '',
    ...skillNames,
    ...(profile.interests || []),
    ...(profile.goals || []),
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}

async function loadSkillMap(skillIdSets) {
  const ids = new Set();
  for (const list of skillIdSets) {
    for (const id of list || []) {
      ids.add(String(id));
    }
  }
  if (ids.size === 0) return new Map();
  const rows = await Skill.find({
    _id: { $in: Array.from(ids).map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .select('_id name slug')
    .lean();
  return new Map(
    rows.map((s) => [String(s._id), { id: String(s._id), name: s.name, slug: s.slug }])
  );
}

/**
 * Computes a server-side matchSnapshot at invitation time (database_schema.md §3.5).
 */
export function computeInviteMatchSnapshot(project, candidateProfile) {
  const { skill } = computeSkillFactor(
    project.requiredSkillIds || [],
    candidateProfile?.skillIds || []
  );
  const interest = computeInterestFactor(project.domain, candidateProfile?.interests || []);
  const experience = computeExperienceFactor(
    candidateProfile?.experienceLevel,
    project.preferredExperience
  );
  const availability = computeAvailabilityFactor(
    candidateProfile?.hoursPerWeek,
    project.hoursPerWeek
  );
  const score = Math.round(
    computeBasicFallbackScore({ skill, interest, experience, availability }) * 100
  );
  return {
    score: Math.max(0, Math.min(100, score)),
    version: SCORING_VERSION,
    engine: 'basic',
  };
}

function isValidMatcherResponse(res) {
  return Boolean(res && typeof res === 'object' && Array.isArray(res.results));
}

export function createMatchingService({ matcherClient, logger }) {
  async function getProjectRecommendations(ownerId, projectId, { limit = 20 } = {}) {
    const project = await Project.findById(projectId).lean();
    if (!project || project.isHidden) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Project not found.');
    }
    if (String(project.ownerId) !== String(ownerId)) {
      throw new AppError(
        403,
        ERROR_CODES.FORBIDDEN,
        'Only the project owner can view candidate recommendations.'
      );
    }
    if (
      (project.status !== 'open' && project.status !== 'in_progress') ||
      !project.isRecruiting ||
      project.memberCount >= project.teamSize
    ) {
      throw new AppError(
        409,
        ERROR_CODES.PROJECT_CLOSED,
        'Recommendations are only available for open, recruiting projects with open seats.'
      );
    }

    // Build exclusion set: owner, active members, blocked pairs in either direction (AC-MAT-2.1, 2.3)
    const [activeMembers, blockedIds] = await Promise.all([
      ProjectMember.find({ projectId: project._id, joinStatus: 'active' })
        .select('userId')
        .lean(),
      getBlockedUserIds(ownerId),
    ]);

    const excludedIdStrings = new Set([
      String(ownerId),
      ...activeMembers.map((m) => String(m.userId)),
      ...blockedIds.map(String),
    ]);
    const excludedObjectIds = Array.from(excludedIdStrings).map(
      (id) => new mongoose.Types.ObjectId(id)
    );

    const reqSkillObjIds = (project.requiredSkillIds || []).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const reqSkillSet = new Set(reqSkillObjIds.map(String));

    // Candidate pool per architecture.md §6:
    // 1. Eligible profiles sharing at least one required skill, ordered by overlap desc then lastActiveAt desc, up to 500
    const skillProfiles = await Profile.find({
      matchEligible: true,
      userId: { $nin: excludedObjectIds },
      skillIds: { $in: reqSkillObjIds },
    })
      .select('userId headline bio skillIds interests experienceLevel goals hoursPerWeek lastActiveAt ratingSum ratingCount')
      .lean();

    skillProfiles.sort((a, b) => {
      const aOverlap = (a.skillIds || []).filter((id) => reqSkillSet.has(String(id))).length;
      const bOverlap = (b.skillIds || []).filter((id) => reqSkillSet.has(String(id))).length;
      if (bOverlap !== aOverlap) return bOverlap - aOverlap;
      const aTime = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
      const bTime = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return String(a.userId).localeCompare(String(b.userId));
    });

    const poolProfiles = skillProfiles.slice(0, MAX_POOL_SIZE);

    // 2. If space remains (< 500), add eligible users whose interests include the project domain
    if (poolProfiles.length < MAX_POOL_SIZE) {
      const alreadyPicked = new Set([
        ...excludedIdStrings,
        ...poolProfiles.map((p) => String(p.userId)),
      ]);
      const remainingSlots = MAX_POOL_SIZE - poolProfiles.length;
      const interestProfiles = await Profile.find({
        matchEligible: true,
        userId: {
          $nin: Array.from(alreadyPicked).map((id) => new mongoose.Types.ObjectId(id)),
        },
        interests: project.domain,
      })
        .sort({ lastActiveAt: -1 })
        .limit(remainingSlots)
        .select('userId headline bio skillIds interests experienceLevel goals hoursPerWeek lastActiveAt ratingSum ratingCount')
        .lean();
      poolProfiles.push(...interestProfiles);
    }

    if (poolProfiles.length === 0) {
      return {
        data: [],
        meta: {
          engine: 'nlp',
          scoringVersion: SCORING_VERSION,
          poolSize: 0,
        },
      };
    }

    // Defense-in-depth: confirm all pooled users are active & verified (AC-MAT-2.2)
    const poolUserIds = poolProfiles.map((p) => p.userId);
    const activeUsers = await User.find({
      _id: { $in: poolUserIds },
      accountStatus: 'active',
      emailVerifiedAt: { $ne: null },
    })
      .select('_id name')
      .lean();
    const activeUserMap = new Map(activeUsers.map((u) => [String(u._id), u]));
    const verifiedPool = poolProfiles.filter((p) => activeUserMap.has(String(p.userId)));

    if (verifiedPool.length === 0) {
      return {
        data: [],
        meta: {
          engine: 'nlp',
          scoringVersion: SCORING_VERSION,
          poolSize: 0,
        },
      };
    }

    const skillNameMap = await loadSkillMap([
      project.requiredSkillIds,
      ...verifiedPool.map((p) => p.skillIds),
    ]);

    const projectPayload = {
      text: buildProjectText(project, skillNameMap),
      skillIds: (project.requiredSkillIds || []).map(String),
      domain: project.domain,
      preferredExperience: project.preferredExperience || 'any',
      hoursPerWeek: project.hoursPerWeek,
    };

    // Anonymised candidate payloads (NO name, email, reputation, gender, college)
    const candidatePayloads = verifiedPool.map((profile) => ({
      id: String(profile.userId),
      text: buildCandidateText(profile, skillNameMap),
      skillIds: (profile.skillIds || []).map(String),
      interests: profile.interests || [],
      experienceLevel: profile.experienceLevel || 'beginner',
      hoursPerWeek: profile.hoursPerWeek || 0,
    }));

    let engine = 'nlp';
    let rankedResults = [];

    try {
      const response = await matcherClient.rankCandidates({
        scoringVersion: SCORING_VERSION,
        limit,
        project: projectPayload,
        candidates: candidatePayloads,
      });
      if (!isValidMatcherResponse(response)) {
        throw new Error('Malformed matcher response');
      }
      rankedResults = response.results.slice(0, limit);
    } catch (err) {
      logger?.warn(
        { err: err?.message, projectId: String(project._id), matcherFallback: true },
        'Matcher unavailable; falling back to basic candidate ranking'
      );
      engine = 'basic';
      rankedResults = rankBasicCandidates(projectPayload, candidatePayloads, limit);
    }

    const profileMap = new Map(verifiedPool.map((p) => [String(p.userId), p]));
    const topUserIds = rankedResults.map((r) => new mongoose.Types.ObjectId(r.id));
    const existingMemberships =
      topUserIds.length > 0
        ? await ProjectMember.find({
            projectId: project._id,
            userId: { $in: topUserIds },
          })
            .select('_id userId joinStatus')
            .lean()
        : [];
    const membershipMap = new Map(
      existingMemberships.map((m) => [String(m.userId), m])
    );

    const data = rankedResults
      .map((item) => {
        const uid = String(item.id);
        const userDoc = activeUserMap.get(uid);
        const profileDoc = profileMap.get(uid);
        if (!userDoc || !profileDoc) return null;

        const membership = membershipMap.get(uid);
        const rawScore = Number(item.score);
        const matchScore = Math.max(0, Math.min(100, Math.round(rawScore * 100)));

        return {
          user: {
            id: uid,
            name: userDoc.name,
            headline: profileDoc.headline || '',
            reputation: {
              score: computeReputationScore(profileDoc.ratingSum || 0, profileDoc.ratingCount || 0),
              count: profileDoc.ratingCount || 0,
            },
          },
          matchScore,
          breakdown: {
            skill: Number(item.breakdown?.skill ?? 0),
            text:
              engine === 'basic' || item.breakdown?.text === null || item.breakdown?.text === undefined
                ? null
                : Number(item.breakdown.text),
            interest: Number(item.breakdown?.interest ?? 0),
            experience: Number(item.breakdown?.experience ?? 0),
            availability: Number(item.breakdown?.availability ?? 0),
          },
          matchedSkills: (item.matchedSkillIds || [])
            .map((sid) => skillNameMap.get(String(sid)))
            .filter(Boolean)
            .map((s) => ({ id: s.id, name: s.name })),
          missingSkills: (item.missingSkillIds || [])
            .map((sid) => skillNameMap.get(String(sid)))
            .filter(Boolean)
            .map((s) => ({ id: s.id, name: s.name })),
          relation: membership ? membership.joinStatus : 'none',
          membershipId: membership ? String(membership._id) : null,
        };
      })
      .filter(Boolean);

    return {
      data,
      meta: {
        engine,
        scoringVersion: SCORING_VERSION,
        poolSize: verifiedPool.length,
      },
    };
  }

  async function getRecommendedProjects(userId, { limit = 20 } = {}) {
    const userObjId = new mongoose.Types.ObjectId(userId);
    const profile = await Profile.findOne({ userId: userObjId }).lean();
    if (!profile || !profile.isComplete) {
      throw new AppError(
        422,
        ERROR_CODES.PROFILE_INCOMPLETE,
        'Complete your profile to see recommended projects.'
      );
    }

    // Exclude owned projects, actively joined projects, and projects owned by blocked users (AC-PRJ-5.2)
    const [activeMemberships, blockedIds] = await Promise.all([
      ProjectMember.find({ userId: userObjId, joinStatus: 'active' })
        .select('projectId')
        .lean(),
      getBlockedUserIds(userId),
    ]);

    const excludedProjectIds = activeMemberships.map((m) => m.projectId);
    const excludedOwnerIds = [
      userObjId,
      ...blockedIds.map((id) => new mongoose.Types.ObjectId(id)),
    ];

    const baseFilter = {
      status: { $in: ['open', 'in_progress'] },
      isHidden: false,
      isRecruiting: true,
      $expr: { $lt: ['$memberCount', '$teamSize'] },
      ownerId: { $nin: excludedOwnerIds },
      ...(excludedProjectIds.length > 0 ? { _id: { $nin: excludedProjectIds } } : {}),
    };

    const userSkillIds = (profile.skillIds || []).map(String);
    const userSkillSet = new Set(userSkillIds);
    const userSkillObjIds = userSkillIds.map((id) => new mongoose.Types.ObjectId(id));

    // Pool up to 500 recruiting projects: first skill overlap, then matching interests
    const skillProjects =
      userSkillObjIds.length > 0
        ? await Project.find({
            ...baseFilter,
            requiredSkillIds: { $in: userSkillObjIds },
          }).lean()
        : [];

    skillProjects.sort((a, b) => {
      const aOverlap = (a.requiredSkillIds || []).filter((id) => userSkillSet.has(String(id))).length;
      const bOverlap = (b.requiredSkillIds || []).filter((id) => userSkillSet.has(String(id))).length;
      if (bOverlap !== aOverlap) return bOverlap - aOverlap;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const poolProjects = skillProjects.slice(0, MAX_POOL_SIZE);

    if (poolProjects.length < MAX_POOL_SIZE && (profile.interests || []).length > 0) {
      const pickedIds = new Set([
        ...excludedProjectIds.map(String),
        ...poolProjects.map((p) => String(p._id)),
      ]);
      const interestProjects = await Project.find({
        ...baseFilter,
        _id: {
          $nin: Array.from(pickedIds).map((id) => new mongoose.Types.ObjectId(id)),
        },
        domain: { $in: profile.interests },
      })
        .sort({ createdAt: -1 })
        .limit(MAX_POOL_SIZE - poolProjects.length)
        .lean();
      poolProjects.push(...interestProjects);
    }

    if (poolProjects.length === 0) {
      return {
        data: [],
        meta: {
          engine: 'nlp',
          scoringVersion: SCORING_VERSION,
          poolSize: 0,
        },
      };
    }

    const skillNameMap = await loadSkillMap([
      profile.skillIds,
      ...poolProjects.map((p) => p.requiredSkillIds),
    ]);

    const userPayload = {
      text: buildCandidateText(profile, skillNameMap),
      skillIds: userSkillIds,
      interests: profile.interests || [],
      experienceLevel: profile.experienceLevel || 'beginner',
      hoursPerWeek: profile.hoursPerWeek || 0,
    };

    const projectPayloads = poolProjects.map((proj) => ({
      id: String(proj._id),
      text: buildProjectText(proj, skillNameMap),
      skillIds: (proj.requiredSkillIds || []).map(String),
      domain: proj.domain,
      preferredExperience: proj.preferredExperience || 'any',
      hoursPerWeek: proj.hoursPerWeek,
    }));

    let engine = 'nlp';
    let rankedResults = [];

    try {
      const response = await matcherClient.rankProjects({
        scoringVersion: SCORING_VERSION,
        limit,
        user: userPayload,
        projects: projectPayloads,
      });
      if (!isValidMatcherResponse(response)) {
        throw new Error('Malformed matcher response');
      }
      rankedResults = response.results.slice(0, limit);
    } catch (err) {
      logger?.warn(
        { err: err?.message, userId: String(userId), matcherFallback: true },
        'Matcher unavailable; falling back to basic project recommendations'
      );
      engine = 'basic';
      rankedResults = rankBasicProjects(userPayload, projectPayloads, limit);
    }

    const projectRawMap = new Map(poolProjects.map((p) => [String(p._id), p]));
    const orderedRawProjects = rankedResults
      .map((r) => projectRawMap.get(String(r.id)))
      .filter(Boolean);
    const serializedList = await serializeProjects(orderedRawProjects);
    const serializedMap = new Map(serializedList.map((p) => [p.id, p]));

    const data = rankedResults
      .map((item) => {
        const serialized = serializedMap.get(String(item.id));
        if (!serialized) return null;
        const matchScore = Math.max(0, Math.min(100, Math.round(Number(item.score) * 100)));
        return {
          ...serialized,
          matchScore,
          breakdown: {
            skill: Number(item.breakdown?.skill ?? 0),
            text:
              engine === 'basic' || item.breakdown?.text === null || item.breakdown?.text === undefined
                ? null
                : Number(item.breakdown.text),
            interest: Number(item.breakdown?.interest ?? 0),
            experience: Number(item.breakdown?.experience ?? 0),
            availability: Number(item.breakdown?.availability ?? 0),
          },
          matchedSkills: (item.matchedSkillIds || [])
            .map((sid) => skillNameMap.get(String(sid)))
            .filter(Boolean)
            .map((s) => ({ id: s.id, name: s.name })),
          missingSkills: (item.missingSkillIds || [])
            .map((sid) => skillNameMap.get(String(sid)))
            .filter(Boolean)
            .map((s) => ({ id: s.id, name: s.name })),
        };
      })
      .filter(Boolean);

    return {
      data,
      meta: {
        engine,
        scoringVersion: SCORING_VERSION,
        poolSize: poolProjects.length,
      },
    };
  }

  return {
    getProjectRecommendations,
    getRecommendedProjects,
  };
}

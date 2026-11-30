import { AppError, ERROR_CODES } from '../../lib/errors.js';
import { Review } from '../reviews/review.model.js';
import { isBlocked } from '../safety/block.service.js';
import { Skill } from '../skills/skill.model.js';
import { User } from '../users/user.model.js';
import { Profile } from './profile.model.js';

/**
 * Computes profile completeness per PRD PRO-3 and AC-PRO-3.1/3.2:
 * Complete when at least 3 skills, 1 interest, experience level and weekly hours are set.
 */
export function computeCompleteness(profile) {
  const missingFields = [];

  const skillsCount = Array.isArray(profile?.skillIds) ? profile.skillIds.length : 0;
  if (skillsCount < 3) {
    missingFields.push('skillIds');
  }

  const interestsCount = Array.isArray(profile?.interests) ? profile.interests.length : 0;
  if (interestsCount < 1) {
    missingFields.push('interests');
  }

  if (!profile?.experienceLevel) {
    missingFields.push('experienceLevel');
  }

  if (
    typeof profile?.hoursPerWeek !== 'number' ||
    !Number.isInteger(profile.hoursPerWeek) ||
    profile.hoursPerWeek < 1
  ) {
    missingFields.push('hoursPerWeek');
  }

  return {
    isComplete: missingFields.length === 0,
    missingFields,
  };
}

export function computeReputation(profile) {
  const count = Number(profile?.ratingCount || 0);
  if (count <= 0) {
    return { score: null, count: 0 };
  }
  const sum = Number(profile?.ratingSum || 0);
  const raw = (17.5 + sum) / (5 + count);
  return {
    score: Math.round(raw * 100) / 100,
    count,
  };
}

/**
 * Single source of truth for recomputing Profile.isComplete and Profile.matchEligible
 * per database_schema.md §4 and PRD PRO-3 / PRO-4 / MAT-2.
 */
export async function recomputeMatchEligibility(userId, session = null) {
  const userQuery = User.findById(userId).select('accountStatus emailVerifiedAt');
  const profileQuery = Profile.findOne({ userId });
  if (session) {
    userQuery.session(session);
    profileQuery.session(session);
  }

  const [user, profile] = await Promise.all([userQuery, profileQuery]);
  if (!profile) {
    return null;
  }

  const { isComplete, missingFields } = computeCompleteness(profile);
  const matchEligible = Boolean(
    user &&
      user.accountStatus === 'active' &&
      user.emailVerifiedAt &&
      isComplete &&
      profile.isDiscoverable === true &&
      profile.availability === 'available'
  );

  if (profile.isComplete !== isComplete || profile.matchEligible !== matchEligible) {
    profile.isComplete = isComplete;
    profile.matchEligible = matchEligible;
    await profile.save(session ? { session } : undefined);
  }

  return { profile, isComplete, matchEligible, missingFields };
}

/**
 * Resets any profile details entered before email verification when an unverified
 * account is reclaimed via password reset (AC-AUTH-7.5 / api_documentation.md §2).
 */
export async function resetProfileAfterUnverifiedTakeover(userId, session = null) {
  const update = {
    $set: {
      headline: '',
      bio: '',
      skillIds: [],
      interests: [],
      goals: [],
      availability: 'available',
      links: {},
      isDiscoverable: true,
      isComplete: false,
      matchEligible: false,
    },
    $unset: {
      userType: '',
      experienceLevel: '',
      hoursPerWeek: '',
    },
  };
  await Profile.updateOne({ userId }, update, session ? { session } : undefined);
}

async function resolveProfileSkills(skillIds) {
  if (!Array.isArray(skillIds) || skillIds.length === 0) {
    return [];
  }
  const docs = await Skill.find({ _id: { $in: skillIds } })
    .select('_id name slug isActive')
    .lean();
  const map = new Map(docs.map((doc) => [String(doc._id), doc]));
  return skillIds
    .map((id) => map.get(String(id)))
    .filter(Boolean)
    .map((skill) => ({
      id: String(skill._id),
      name: skill.name,
      slug: skill.slug,
      isActive: skill.isActive,
    }));
}

function serializeLinks(links) {
  const result = {};
  if (links?.github) result.github = links.github;
  if (links?.linkedin) result.linkedin = links.linkedin;
  if (links?.portfolio) result.portfolio = links.portfolio;
  return result;
}

export async function formatOwnProfile(profile) {
  const { isComplete, missingFields } = computeCompleteness(profile);
  const skills = await resolveProfileSkills(profile.skillIds);
  return {
    headline: profile.headline || '',
    bio: profile.bio || '',
    userType: profile.userType ?? null,
    skillIds: (profile.skillIds || []).map((id) => String(id)),
    skills,
    interests: profile.interests || [],
    experienceLevel: profile.experienceLevel ?? null,
    goals: profile.goals || [],
    availability: profile.availability || 'available',
    hoursPerWeek: profile.hoursPerWeek ?? null,
    links: serializeLinks(profile.links),
    isDiscoverable: Boolean(profile.isDiscoverable),
    isComplete,
    matchEligible: Boolean(profile.matchEligible),
    missingFields,
    reputation: computeReputation(profile),
  };
}

export async function getOwnProfile(userId) {
  let profile = await Profile.findOne({ userId });
  if (!profile) {
    profile = await Profile.create({ userId });
  }
  return formatOwnProfile(profile);
}

export async function updateOwnProfile(userId, payload) {
  const user = await User.findById(userId).select('accountStatus emailVerifiedAt');
  if (!user || user.accountStatus === 'deleted') {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
  }

  let profile = await Profile.findOne({ userId });
  if (!profile) {
    profile = new Profile({ userId });
  }

  if (payload.skillIds !== undefined) {
    if (payload.skillIds.length > 0) {
      // Allow keeping already-selected deactivated skills (AC-ADM-2.3),
      // while rejecting unknown IDs or newly selected deactivated skills (AC-PRO-2.3).
      const existingSet = new Set((profile.skillIds || []).map((id) => String(id)));
      const foundSkills = await Skill.find({ _id: { $in: payload.skillIds } })
        .select('_id isActive')
        .lean();
      const foundMap = new Map(foundSkills.map((s) => [String(s._id), s]));

      const invalidSkills = [];
      for (const skillId of payload.skillIds) {
        const doc = foundMap.get(String(skillId));
        if (!doc) {
          invalidSkills.push({ field: 'skillIds', issue: `Unknown skill ID: ${skillId}` });
        } else if (!doc.isActive && !existingSet.has(String(skillId))) {
          invalidSkills.push({ field: 'skillIds', issue: `Skill is no longer active: ${skillId}` });
        }
      }

      if (invalidSkills.length > 0) {
        throw new AppError(
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Check the highlighted fields.',
          invalidSkills
        );
      }
    }
    profile.skillIds = payload.skillIds;
  }

  if (payload.headline !== undefined) profile.headline = payload.headline;
  if (payload.bio !== undefined) profile.bio = payload.bio;
  if (payload.userType !== undefined) {
    profile.userType = payload.userType === null ? undefined : payload.userType;
  }
  if (payload.interests !== undefined) profile.interests = payload.interests;
  if (payload.experienceLevel !== undefined) {
    profile.experienceLevel =
      payload.experienceLevel === null ? undefined : payload.experienceLevel;
  }
  if (payload.goals !== undefined) profile.goals = payload.goals;
  if (payload.availability !== undefined) profile.availability = payload.availability;
  if (payload.hoursPerWeek !== undefined) {
    profile.hoursPerWeek = payload.hoursPerWeek === null ? undefined : payload.hoursPerWeek;
  }
  if (payload.isDiscoverable !== undefined) profile.isDiscoverable = payload.isDiscoverable;

  if (payload.links !== undefined) {
    const nextLinks = {};
    if (payload.links.github) nextLinks.github = payload.links.github;
    if (payload.links.linkedin) nextLinks.linkedin = payload.links.linkedin;
    if (payload.links.portfolio) nextLinks.portfolio = payload.links.portfolio;
    profile.links = nextLinks;
  }

  const { isComplete } = computeCompleteness(profile);
  profile.isComplete = isComplete;
  profile.matchEligible = Boolean(
    user.accountStatus === 'active' &&
      user.emailVerifiedAt &&
      isComplete &&
      profile.isDiscoverable === true &&
      profile.availability === 'available'
  );

  await profile.save();
  return formatOwnProfile(profile);
}

/**
 * Returns the public profile for targetUserId.
 * Returns 404 for deleted users or blocked pairs (AC-PRO-5.2).
 * Never includes email, passwordHash, role, security fields or suspension reason (AC-PRO-5.1).
 */
export async function getPublicProfile(viewerId, targetUserId) {
  if (String(viewerId) !== String(targetUserId)) {
    const blocked = await isBlocked(viewerId, targetUserId);
    if (blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
    }
  }

  const targetUser = await User.findById(targetUserId)
    .select('_id name accountStatus createdAt')
    .lean();

  if (!targetUser || targetUser.accountStatus === 'deleted') {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
  }

  const profile = await Profile.findOne({ userId: targetUser._id }).lean();
  const skills = profile ? await resolveProfileSkills(profile.skillIds) : [];

  return {
    id: String(targetUser._id),
    name: targetUser.name,
    headline: profile?.headline || '',
    bio: profile?.bio || '',
    userType: profile?.userType ?? null,
    skills,
    interests: profile?.interests || [],
    experienceLevel: profile?.experienceLevel ?? null,
    goals: profile?.goals || [],
    availability: profile?.availability || 'available',
    hoursPerWeek: profile?.hoursPerWeek ?? null,
    links: serializeLinks(profile?.links),
    reputation: computeReputation(profile),
    createdAt: targetUser.createdAt,
  };
}

export async function getPublicReviews(viewerId, targetUserId, { page = 1, limit = 20 }) {
  if (String(viewerId) !== String(targetUserId)) {
    const blocked = await isBlocked(viewerId, targetUserId);
    if (blocked) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
    }
  }

  const targetUser = await User.findById(targetUserId).select('_id accountStatus').lean();
  if (!targetUser || targetUser.accountStatus === 'deleted') {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found.');
  }

  const filter = { revieweeId: targetUser._id, isHidden: false };
  const skip = (page - 1) * limit;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('reviewerId', 'name accountStatus')
      .populate('projectId', 'title')
      .lean(),
    Review.countDocuments(filter),
  ]);

  const data = reviews.map((review) => {
    const reviewer = review.reviewerId;
    const isDeletedReviewer = !reviewer || reviewer.accountStatus === 'deleted';
    return {
      id: String(review._id),
      rating: review.rating,
      comment: review.comment || '',
      createdAt: review.createdAt,
      project: review.projectId
        ? { id: String(review.projectId._id), title: review.projectId.title }
        : null,
      reviewer: {
        id: reviewer ? String(reviewer._id) : null,
        name: isDeletedReviewer ? 'Deleted user' : reviewer.name,
      },
    };
  });

  return {
    data,
    meta: { page, limit, total },
  };
}

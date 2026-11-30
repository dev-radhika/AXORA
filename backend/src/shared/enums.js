export const USER_TYPES = Object.freeze(['student', 'developer', 'freelancer']);

export const EXPERIENCE_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);

export const EXPERIENCE_RANK = Object.freeze({
  beginner: 1,
  intermediate: 2,
  advanced: 3,
});

export const PREFERRED_EXPERIENCES = Object.freeze([
  'any',
  'beginner',
  'intermediate',
  'advanced',
]);

export const AVAILABILITIES = Object.freeze(['available', 'unavailable']);

export const DOMAINS = Object.freeze([
  'web',
  'mobile',
  'ai_ml',
  'data',
  'cybersecurity',
  'cloud_devops',
  'blockchain',
  'iot',
  'game',
  'design',
  'open_source',
  'other',
]);

export const GOALS = Object.freeze([
  'academic_project',
  'hackathon',
  'side_project',
  'startup',
  'freelance',
  'learning',
]);

export const PROJECT_STATUSES = Object.freeze([
  'open',
  'in_progress',
  'completed',
  'cancelled',
]);

export const MEMBER_STATUSES = Object.freeze([
  'requested',
  'invited',
  'active',
  'rejected',
  'declined',
  'withdrawn',
  'left',
  'removed',
  'cancelled',
]);

export const TASK_STATUSES = Object.freeze(['todo', 'in_progress', 'review', 'done']);

export const USER_ROLES = Object.freeze(['user', 'admin']);

export const ACCOUNT_STATUSES = Object.freeze(['active', 'suspended', 'deleted']);

export const AUTH_TOKEN_TYPES = Object.freeze(['verify_email', 'reset_password']);

export const REPORT_TARGET_TYPES = Object.freeze([
  'user',
  'project',
  'message',
  'review',
  'skill_request',
]);

export const REPORT_REASONS = Object.freeze([
  'spam',
  'harassment',
  'fake_profile',
  'inappropriate',
  'unfair_review',
  'other',
]);

export const REPORT_STATUSES = Object.freeze(['open', 'resolved', 'dismissed']);

export const NOTIFICATION_TYPES = Object.freeze([
  'join_requested',
  'request_accepted',
  'request_rejected',
  'invite_received',
  'invite_accepted',
  'invite_declined',
  'member_left',
  'member_removed',
  'task_assigned',
  'project_completed',
  'project_cancelled',
  'review_received',
]);

export const SHARED_ENUMS = Object.freeze({
  userType: USER_TYPES,
  experienceLevel: EXPERIENCE_LEVELS,
  preferredExperience: PREFERRED_EXPERIENCES,
  availability: AVAILABILITIES,
  domain: DOMAINS,
  goal: GOALS,
  projectStatus: PROJECT_STATUSES,
  memberStatus: MEMBER_STATUSES,
  taskStatus: TASK_STATUSES,
  reportTargetType: REPORT_TARGET_TYPES,
  reportReason: REPORT_REASONS,
  notificationType: NOTIFICATION_TYPES,
});

export const USER_TYPES = Object.freeze(['student', 'developer', 'freelancer']);

export const EXPERIENCE_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);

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

export const DOMAIN_LABELS = Object.freeze({
  web: 'Web development',
  mobile: 'Mobile',
  ai_ml: 'AI and machine learning',
  data: 'Data',
  cybersecurity: 'Cybersecurity',
  cloud_devops: 'Cloud and DevOps',
  blockchain: 'Blockchain',
  iot: 'IoT',
  game: 'Game development',
  design: 'Design',
  open_source: 'Open source',
  other: 'Other',
});

export const USER_TYPE_LABELS = Object.freeze({
  student: 'Student',
  developer: 'Developer',
  freelancer: 'Freelancer',
});

export const EXPERIENCE_LABELS = Object.freeze({
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
});

export const GOAL_LABELS = Object.freeze({
  academic_project: 'Academic project',
  hackathon: 'Hackathon',
  side_project: 'Side project',
  startup: 'Startup',
  freelance: 'Freelance',
  learning: 'Learning',
});

export const AVAILABILITY_LABELS = Object.freeze({
  available: 'Available',
  unavailable: 'Unavailable',
});


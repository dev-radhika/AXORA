import { User } from '../modules/users/user.model.js';
import { Profile } from '../modules/profiles/profile.model.js';
import { Skill } from '../modules/skills/skill.model.js';
import { Project } from '../modules/projects/project.model.js';
import { ProjectMember } from '../modules/team/projectMember.model.js';
import { Task } from '../modules/tasks/task.model.js';
import { Message } from '../modules/chat/message.model.js';
import { ChatCounter } from '../modules/chat/chatCounter.model.js';
import { Review } from '../modules/reviews/review.model.js';
import { Session } from '../modules/auth/session.model.js';
import { AuthToken } from '../modules/auth/authToken.model.js';
import { Consent } from '../modules/auth/consent.model.js';
import { Notification } from '../modules/notifications/notification.model.js';
import { Block } from '../modules/safety/block.model.js';
import { Report } from '../modules/safety/report.model.js';
import { DeletionOutbox } from '../modules/safety/deletionOutbox.model.js';
import { MailCounter } from '../modules/safety/mailCounter.model.js';
import { AuditLog } from '../modules/admin/auditLog.model.js';

export const ALL_MODELS = Object.freeze([
  User,
  Profile,
  Skill,
  Project,
  ProjectMember,
  Task,
  Message,
  ChatCounter,
  Review,
  Session,
  AuthToken,
  Consent,
  Notification,
  Block,
  Report,
  DeletionOutbox,
  MailCounter,
  AuditLog,
]);

export {
  User,
  Profile,
  Skill,
  Project,
  ProjectMember,
  Task,
  Message,
  ChatCounter,
  Review,
  Session,
  AuthToken,
  Consent,
  Notification,
  Block,
  Report,
  DeletionOutbox,
  MailCounter,
  AuditLog,
};

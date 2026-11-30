import {
  Bell,
  CircleCheck,
  CircleX,
  ClipboardList,
  Mail,
  Star,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { formatDateTime, formatRelativeTime } from '../lib/formatDate.js';

function getNotificationMeta(notification) {
  const actor = notification.actor?.name || 'Someone';
  const project = notification.project?.title || 'a project';
  const projectId = notification.data?.projectId;

  switch (notification.type) {
    case 'join_requested':
      return {
        icon: UserPlus,
        text: `${actor} requested to join ${project}.`,
        to: projectId ? `/projects/${projectId}/requests` : '/me/projects',
      };
    case 'request_accepted':
      return {
        icon: CircleCheck,
        text: `Your request to join ${project} was accepted.`,
        to: projectId ? `/projects/${projectId}` : '/me/projects',
      };
    case 'request_rejected':
      return {
        icon: CircleX,
        text: `Your request to join ${project} was declined.`,
        to: projectId ? `/projects/${projectId}` : '/me/requests',
      };
    case 'invite_received':
      return {
        icon: Mail,
        text: `${actor} invited you to join ${project}.`,
        to: '/me/requests?tab=invites',
      };
    case 'invite_accepted':
      return {
        icon: CircleCheck,
        text: `${actor} accepted your invitation to ${project}.`,
        to: projectId ? `/projects/${projectId}` : '/me/projects',
      };
    case 'invite_declined':
      return {
        icon: CircleX,
        text: `${actor} declined your invitation to ${project}.`,
        to: projectId ? `/projects/${projectId}/requests` : '/me/projects',
      };
    case 'member_left':
      return {
        icon: UserMinus,
        text: `${actor} left ${project}.`,
        to: projectId ? `/projects/${projectId}` : '/me/projects',
      };
    case 'member_removed':
      return {
        icon: UserMinus,
        text: `You were removed from ${project}.`,
        to: '/me/projects',
      };
    case 'task_assigned':
      return {
        icon: ClipboardList,
        text: `${actor} assigned a task to you in ${project}.`,
        to: projectId ? `/projects/${projectId}/board` : '/me/projects',
      };
    case 'project_completed':
      return {
        icon: CircleCheck,
        text: `${project} was marked completed.`,
        to: projectId ? `/projects/${projectId}` : '/me/projects',
      };
    case 'project_cancelled':
      return {
        icon: CircleX,
        text: `${project} was cancelled.`,
        to: projectId ? `/projects/${projectId}` : '/me/projects',
      };
    case 'review_received':
      return {
        icon: Star,
        text: `${actor} left you a review for ${project}.`,
        to: '/dashboard',
      };
    default:
      return {
        icon: Bell,
        text: 'You have a new notification.',
        to: '/dashboard',
      };
  }
}

/**
 * Notification row per design.md §10.8.
 * Unread: weight 600 + dot + sr-only "Unread".
 */
export function NotificationRow({ notification, onOpen }) {
  const { icon: Icon, text, to } = getNotificationMeta(notification);
  const isUnread = !notification.readAt;
  const fullDate = formatDateTime(notification.createdAt);
  const relative = formatRelativeTime(notification.createdAt);

  return (
    <button
      type="button"
      onClick={() => onOpen?.(notification, to)}
      className={[
        'w-full text-left flex items-start gap-3 p-4 bg-surface border border-line rounded-[var(--radius-card)] hover:border-control transition-colors duration-[120ms] ease-out cursor-pointer',
      ].join(' ')}
    >
      <span className="mt-0.5 text-ink shrink-0">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <span
          className={[
            'axora-body text-ink break-words',
            isUnread ? 'font-semibold' : 'font-normal',
          ].join(' ')}
        >
          {isUnread && <span className="sr-only">Unread: </span>}
          {text}
        </span>
        <span
          title={fullDate}
          aria-label={fullDate}
          className="axora-small text-muted"
        >
          {relative}
        </span>
      </div>

      {isUnread && (
        <span
          aria-hidden="true"
          className="mt-2 w-2 h-2 rounded-full bg-action shrink-0"
        />
      )}
    </button>
  );
}

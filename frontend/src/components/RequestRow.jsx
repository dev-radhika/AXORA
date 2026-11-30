import { Link } from 'react-router-dom';
import { formatDate } from '../lib/formatDate.js';
import { Avatar } from './Avatar.jsx';
import { Button } from './Button.jsx';
import { Card } from './Card.jsx';
import { StatusBadge } from './StatusBadge.jsx';

const STATUS_LABELS = {
  requested: 'Pending',
  invited: 'Invited',
  active: 'Member',
  rejected: 'Rejected',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  cancelled: 'Cancelled',
  left: 'Left',
  removed: 'Removed',
};

/**
 * Request / invitation row per design.md §10.4.
 * mode: 'owner-incoming' | 'owner-outgoing' | 'user-outgoing' | 'user-incoming'
 */
export function RequestRow({
  item,
  mode,
  onAccept,
  onReject,
  onDecline,
  onWithdraw,
  busy = false,
}) {
  const isOwnerView = mode === 'owner-incoming' || mode === 'owner-outgoing';
  const titleText = isOwnerView
    ? item.user?.name || 'User'
    : item.project?.title || 'Project';
  const titleLink = isOwnerView
    ? `/users/${item.userId}`
    : `/projects/${item.projectId}`;
  const subtitle = isOwnerView
    ? item.user?.headline || ''
    : item.project?.owner?.name
      ? `Owner: ${item.project.owner.name}`
      : '';
  const dateLabel = formatDate(item.requestedAt || item.createdAt);
  const statusLabel = STATUS_LABELS[item.joinStatus] || item.joinStatus;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <Avatar name={titleText} size={32} />
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={titleLink}
                className="axora-h3 text-ink underline decoration-line hover:decoration-ink break-words"
              >
                {titleText}
              </Link>
              <StatusBadge status={item.joinStatus} label={statusLabel} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 axora-small text-muted">
              {subtitle && <span>{subtitle}</span>}
              {subtitle && dateLabel && <span aria-hidden="true">·</span>}
              {dateLabel && <span>{dateLabel}</span>}
            </div>
            {item.message && (
              <p className="axora-body text-ink m-0 mt-1 break-words">{item.message}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode === 'owner-incoming' && item.joinStatus === 'requested' && (
            <>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() => onAccept?.(item.id)}
              >
                Accept
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onReject?.(item.id)}
              >
                Reject
              </Button>
            </>
          )}

          {mode === 'owner-outgoing' && item.joinStatus === 'invited' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => onWithdraw?.(item.id)}
            >
              Withdraw
            </Button>
          )}

          {mode === 'user-outgoing' && item.joinStatus === 'requested' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => onWithdraw?.(item.id)}
            >
              Withdraw
            </Button>
          )}

          {mode === 'user-incoming' && item.joinStatus === 'invited' && (
            <>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() => onAccept?.(item.id)}
              >
                Accept
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onDecline?.(item.id)}
              >
                Decline
              </Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

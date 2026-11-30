import {
  Ban,
  CalendarX,
  Circle,
  CircleCheck,
  CircleDot,
  CircleX,
  Clock,
} from 'lucide-react';

const STATUS_MAP = {
  open: { label: 'Open', icon: Circle, tone: 'text-ink' },
  in_progress: { label: 'In progress', icon: CircleDot, tone: 'text-ink' },
  completed: { label: 'Completed', icon: CircleCheck, tone: 'text-ink' },
  cancelled: { label: 'Cancelled', icon: CircleX, tone: 'text-ink' },
  pending: { label: 'Pending', icon: Clock, tone: 'text-ink' },
  requested: { label: 'Pending', icon: Clock, tone: 'text-ink' },
  invited: { label: 'Invited', icon: Clock, tone: 'text-ink' },
  suspended: { label: 'Suspended', icon: Ban, tone: 'text-ink' },
  overdue: { label: 'Overdue', icon: CalendarX, tone: 'text-danger' },
};

export function StatusBadge({ status, label, className = '' }) {
  const config = STATUS_MAP[status] || {
    label: label || String(status),
    icon: Circle,
    tone: 'text-ink',
  };
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-control)] border border-line bg-surface axora-small whitespace-nowrap shrink-0 ${config.tone} ${className}`}
    >
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span>{label || config.label}</span>
    </span>
  );
}

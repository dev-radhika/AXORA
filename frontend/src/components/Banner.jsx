import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

const BANNER_VARIANTS = {
  success: {
    icon: CircleCheck,
    container: 'bg-surface border border-control text-ink',
    role: 'status',
  },
  info: {
    icon: Info,
    container: 'bg-subtle border border-line text-ink',
    role: 'status',
  },
  warning: {
    icon: TriangleAlert,
    container: 'bg-surface border-2 border-ink text-ink',
    role: 'status',
  },
  error: {
    icon: CircleAlert,
    container: 'bg-danger-bg border border-danger text-danger',
    role: 'alert',
  },
};

export function Banner({
  variant = 'info',
  heading,
  children,
  action,
  className = '',
}) {
  const cfg = BANNER_VARIANTS[variant] || BANNER_VARIANTS.info;
  const Icon = cfg.icon;

  return (
    <div
      role={cfg.role}
      className={`rounded-[var(--radius-card)] px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${cfg.container} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-1" />
        <div className="min-w-0">
          {heading && (
            <p className="axora-label m-0 font-semibold">{heading}</p>
          )}
          <div className="axora-body m-0">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

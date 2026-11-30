import { X } from 'lucide-react';

export function Tag({
  children,
  variant = 'skill',
  onRemove,
  removeLabel,
  className = '',
}) {
  const styles =
    variant === 'missing'
      ? 'bg-transparent text-ink border border-dashed border-control'
      : 'bg-subtle text-ink border border-transparent';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-control)] axora-small whitespace-nowrap shrink-0 ${styles} ${className}`}
    >
      <span>{children}</span>
      {typeof onRemove === 'function' && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel || `Remove ${children}`}
          className="inline-flex items-center justify-center rounded-[var(--radius-control)] p-0.5 text-ink hover:bg-selected cursor-pointer"
        >
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

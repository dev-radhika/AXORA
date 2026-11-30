import { UserX } from 'lucide-react';

const SIZE_CLASSES = {
  24: 'w-6 h-6 text-[11px]',
  32: 'w-8 h-8 text-[13px]',
  56: 'w-14 h-14 text-[18px]',
};

function getInitials(name) {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, size = 32, deleted = false, className = '' }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES[32];
  const iconSize = size === 56 ? 24 : size === 24 ? 14 : 16;

  return (
    <span
      aria-label={deleted ? 'Deleted user' : name || 'User avatar'}
      role="img"
      className={`inline-flex items-center justify-center rounded-full bg-subtle text-ink font-medium shrink-0 select-none ${sizeClass} ${className}`}
    >
      {deleted ? (
        <UserX size={iconSize} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}

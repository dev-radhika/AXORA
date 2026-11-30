import { useEffect, useState } from 'react';

export function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-subtle rounded-[var(--radius-control)] ${className}`}
    />
  );
}

export function LoadingState({
  label = 'Loading content',
  rows = 3,
  slowThresholdMs = 5000,
}) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowThresholdMs);
    return () => clearTimeout(timer);
  }, [slowThresholdMs]);

  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface border border-line rounded-[var(--radius-card)] p-4 flex flex-col gap-2"
        >
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
      {slow && (
        <p className="axora-small text-muted m-0">
          This is taking longer than usual. The server may be starting.
        </p>
      )}
    </div>
  );
}

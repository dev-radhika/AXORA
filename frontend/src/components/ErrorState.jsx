import { CircleAlert } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorState({
  heading = 'Something went wrong',
  message = 'We could not load this content. Try again in a moment.',
  requestId,
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`bg-danger-bg border border-danger rounded-[var(--radius-card)] p-4 flex flex-col gap-3 items-start text-danger ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-1" />
        <div className="flex flex-col gap-1">
          <h2 className="axora-h3 m-0 text-danger">{heading}</h2>
          <p className="axora-body m-0 text-danger">{message}</p>
          {requestId && (
            <p className="axora-small m-0 text-danger tabular-nums">
              Request ID: {requestId}
            </p>
          )}
        </div>
      </div>
      {typeof onRetry === 'function' && (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

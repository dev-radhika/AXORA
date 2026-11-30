import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-action text-on-action border border-transparent hover:bg-action-hover active:bg-action-active',
  secondary:
    'bg-surface text-ink border border-control hover:bg-subtle active:bg-selected',
  quiet:
    'bg-transparent text-ink border border-transparent hover:bg-subtle active:bg-selected',
  danger:
    'bg-danger text-on-action border border-transparent hover:bg-danger-hover active:bg-danger-hover',
  'danger-outline':
    'bg-surface text-danger border border-danger hover:bg-danger-bg active:bg-danger-bg',
  link:
    'bg-transparent text-ink border-0 underline underline-offset-2 px-1 h-auto min-h-0 hover:text-muted',
};

const DISABLED_CLASSES =
  'disabled:bg-sidebar disabled:text-muted disabled:border disabled:border-dashed disabled:border-control disabled:cursor-not-allowed disabled:hover:bg-sidebar';

export const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    type = 'button',
    loading = false,
    loadingLabel,
    disabled = false,
    fullWidth = false,
    className = '',
    children,
    onClick,
    ...rest
  },
  ref
) {
  const isDisabled = disabled || loading;
  const isLink = variant === 'link';

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onClick={isDisabled ? undefined : onClick}
      className={[
        'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 axora-label transition-colors duration-[120ms] ease-out cursor-pointer select-none',
        isLink
          ? ''
          : 'min-h-[44px] md:min-h-[40px] h-10 px-4 rounded-[var(--radius-control)]',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.secondary,
        isLink ? 'disabled:text-muted disabled:cursor-not-allowed' : DISABLED_CLASSES,
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading && (
        <Loader2
          size={16}
          strokeWidth={1.75}
          aria-hidden="true"
          className="animate-spin motion-reduce:animate-none shrink-0"
        />
      )}
      <span>{loading && loadingLabel ? loadingLabel : children}</span>
    </button>
  );
});

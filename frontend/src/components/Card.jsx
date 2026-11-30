export function Card({
  as = 'div',
  interactive = false,
  className = '',
  children,
  ...rest
}) {
  const Component = as;
  return (
    <Component
      className={[
        'bg-surface border border-line rounded-[var(--radius-card)] p-4',
        interactive
          ? 'transition-colors duration-[120ms] ease-out hover:border-control'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Component>
  );
}

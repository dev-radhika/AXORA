import { forwardRef, useId, useState } from 'react';
import { CircleAlert, Eye, EyeOff } from 'lucide-react';

export function Field({
  id,
  label,
  optional = false,
  help,
  error,
  children,
  className = '',
}) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const helpId = help ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={fieldId} className="axora-label text-ink">
          {label}
          {optional && <span className="text-muted font-normal"> (optional)</span>}
        </label>
      )}
      {typeof children === 'function'
        ? children({ id: fieldId, describedBy, invalid: Boolean(error) })
        : children}
      {help && (
        <p id={helpId} className="axora-small text-muted m-0">
          {help}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="axora-small text-danger flex items-start gap-1.5 m-0"
        >
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

const INPUT_BASE =
  'w-full bg-surface text-ink placeholder:text-muted rounded-[var(--radius-control)] border px-3 text-[16px] md:text-[15px] transition-colors duration-[120ms] ease-out disabled:bg-sidebar disabled:text-muted disabled:border-dashed disabled:border-control';

export const Input = forwardRef(function Input(
  { id, label, optional, help, error, invalid = false, className = '', ...rest },
  ref
) {
  const isInvalid = invalid || Boolean(error);
  if (label || help || error) {
    return (
      <Field id={id} label={label} optional={optional} help={help} error={error}>
        {({ id: fieldId, describedBy }) => (
          <input
            ref={ref}
            id={fieldId}
            aria-describedby={describedBy}
            aria-invalid={isInvalid || undefined}
            className={`${INPUT_BASE} h-10 ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
            {...rest}
          />
        )}
      </Field>
    );
  }
  return (
    <input
      ref={ref}
      id={id}
      aria-invalid={isInvalid || undefined}
      className={`${INPUT_BASE} h-10 ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
      {...rest}
    />
  );
});

export const Textarea = forwardRef(function Textarea(
  { id, label, optional, help, error, invalid = false, rows = 4, className = '', ...rest },
  ref
) {
  const isInvalid = invalid || Boolean(error);
  if (label || help || error) {
    return (
      <Field id={id} label={label} optional={optional} help={help} error={error}>
        {({ id: fieldId, describedBy }) => (
          <textarea
            ref={ref}
            id={fieldId}
            rows={rows}
            aria-describedby={describedBy}
            aria-invalid={isInvalid || undefined}
            className={`${INPUT_BASE} py-2.5 min-h-[88px] ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
            {...rest}
          />
        )}
      </Field>
    );
  }
  return (
    <textarea
      ref={ref}
      id={id}
      rows={rows}
      aria-invalid={isInvalid || undefined}
      className={`${INPUT_BASE} py-2.5 min-h-[88px] ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
      {...rest}
    />
  );
});

export const Select = forwardRef(function Select(
  { id, label, optional, help, error, invalid = false, className = '', children, ...rest },
  ref
) {
  const isInvalid = invalid || Boolean(error);
  if (label || help || error) {
    return (
      <Field id={id} label={label} optional={optional} help={help} error={error}>
        {({ id: fieldId, describedBy }) => (
          <select
            ref={ref}
            id={fieldId}
            aria-describedby={describedBy}
            aria-invalid={isInvalid || undefined}
            className={`${INPUT_BASE} h-10 ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
            {...rest}
          >
            {children}
          </select>
        )}
      </Field>
    );
  }
  return (
    <select
      ref={ref}
      id={id}
      aria-invalid={isInvalid || undefined}
      className={`${INPUT_BASE} h-10 ${isInvalid ? 'border-danger' : 'border-control'} ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
});

export const PasswordInput = forwardRef(function PasswordInput(
  { invalid = false, className = '', ...rest },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        aria-invalid={invalid || undefined}
        className={`${INPUT_BASE} h-10 pr-20 ${invalid ? 'border-danger' : 'border-control'} ${className}`}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-1.5 inline-flex items-center gap-1 px-2 h-8 rounded-[var(--radius-control)] axora-small text-ink hover:bg-subtle cursor-pointer"
      >
        {visible ? (
          <>
            <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Hide</span>
          </>
        ) : (
          <>
            <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Show</span>
          </>
        )}
      </button>
    </div>
  );
});

import { useRef } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Button } from './Button.jsx';

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  cancelLabel = 'Cancel',
  confirmLabel,
  onConfirm,
  destructive = false,
  confirmLoading = false,
  confirmDisabled = false,
}) {
  const cancelRef = useRef(null);

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <RadixDialog.Content
          onOpenAutoFocus={(event) => {
            if (destructive && cancelRef.current) {
              event.preventDefault();
              cancelRef.current.focus();
            }
          }}
          className="fixed z-40 left-0 right-0 bottom-0 md:left-1/2 md:top-1/2 md:bottom-auto md:right-auto md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-[480px] bg-surface border border-line rounded-t-[var(--radius-card)] md:rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-overlay)] focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <RadixDialog.Title className="axora-h2 text-ink m-0">
              {title}
            </RadixDialog.Title>
            <RadixDialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] text-ink hover:bg-subtle cursor-pointer shrink-0"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </RadixDialog.Close>
          </div>

          {description && (
            <RadixDialog.Description className="axora-body text-muted mt-2 mb-0">
              {description}
            </RadixDialog.Description>
          )}

          {children && <div className="mt-4">{children}</div>}

          {confirmLabel && (
            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <RadixDialog.Close asChild>
                <Button ref={cancelRef} variant="secondary">
                  {cancelLabel}
                </Button>
              </RadixDialog.Close>
              <Button
                variant={destructive ? 'danger' : 'primary'}
                onClick={onConfirm}
                loading={confirmLoading}
                disabled={confirmDisabled}
              >
                {confirmLabel}
              </Button>
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

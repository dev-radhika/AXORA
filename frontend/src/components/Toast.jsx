import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { ToastContext } from './toastContext.js';

const ICONS = {
  success: CircleCheck,
  info: Info,
  warning: TriangleAlert,
  error: CircleAlert,
};

const STYLES = {
  success: 'bg-surface border border-control text-ink',
  info: 'bg-subtle border border-line text-ink',
  warning: 'bg-surface border-2 border-ink text-ink',
  error: 'bg-danger-bg border border-danger text-danger',
};

function ToastItem({ toast, onDismiss }) {
  const pausedRef = useRef(false);
  const Icon = ICONS[toast.variant] || Info;

  useEffect(() => {
    if (toast.variant === 'error') {
      return undefined;
    }
    const timer = setInterval(() => {
      if (!pausedRef.current) {
        onDismiss(toast.id);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [toast.id, toast.variant, onDismiss]);

  return (
    <div
      role={toast.variant === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocus={() => {
        pausedRef.current = true;
      }}
      onBlur={() => {
        pausedRef.current = false;
      }}
      className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] max-w-sm w-full ${STYLES[toast.variant] || STYLES.info}`}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5" />
      <p className="axora-body m-0 flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Close notification"
        className="inline-flex items-center justify-center w-6 h-6 rounded-[var(--radius-control)] hover:bg-subtle cursor-pointer shrink-0"
      >
        <X size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback((input) => {
    const payload =
      typeof input === 'string'
        ? { message: input, variant: 'info' }
        : { message: input?.message || '', variant: input?.variant || 'info' };
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, ...payload }]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ notify, showToast: notify, addToast: notify, dismiss }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed z-50 right-4 bottom-20 md:bottom-4 flex flex-col gap-2 items-end max-w-[calc(100vw-2rem)]"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

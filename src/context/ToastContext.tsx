import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  notify: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, variant: ToastVariant = 'info') => {
    let displayMessage = message;
    if (message.startsWith('{') && message.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(message) as {
          error?: string;
          operationType?: string;
          path?: string | null;
          authInfo?: { email?: string | null };
        };
        if (parsed?.error && parsed?.operationType) {
          const who = parsed.authInfo?.email ? ` [${parsed.authInfo.email}]` : '';
          displayMessage = `${parsed.error} (${parsed.operationType} on ${parsed.path || 'unknown'}${who})`;
        }
      } catch {
        // Keep raw message
      }
    }
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message: displayMessage, variant }]);
    window.setTimeout(
      () => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      },
      variant === 'error' ? 8500 : 4400
    );
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-5 right-5 z-[90] flex max-w-md flex-col gap-2.5 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const styles =
              toast.variant === 'success'
                ? 'border-emerald-200 bg-white/95 text-emerald-950 shadow-emerald-900/5'
                : toast.variant === 'error'
                ? 'border-rose-200 bg-white/95 text-rose-950 shadow-rose-900/5'
                : toast.variant === 'warning'
                ? 'border-amber-200 bg-white/95 text-amber-950 shadow-amber-900/5'
                : 'border-cyan-200 bg-white/95 text-slate-900 shadow-slate-900/5';

            const Icon =
              toast.variant === 'success'
                ? CheckCircle2
                : toast.variant === 'error'
                ? XCircle
                : toast.variant === 'warning'
                ? AlertTriangle
                : Info;

            const iconColor =
              toast.variant === 'success'
                ? 'text-emerald-600'
                : toast.variant === 'error'
                ? 'text-rose-600'
                : toast.variant === 'warning'
                ? 'text-amber-600'
                : 'text-cyan-700';

            return (
              <motion.div
                key={toast.id}
                layout
                role="status"
                initial={{ opacity: 0, x: 28, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.95 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg backdrop-blur-md ${styles}`}
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                <p className="text-sm leading-snug break-words min-w-0">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="ml-auto shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

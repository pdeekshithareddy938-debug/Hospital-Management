import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, tone = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, title, message, tone }]);
      if (duration > 0) setTimeout(() => removeToast(id), duration);
    },
    [removeToast]
  );

  const value = useMemo(() => ({ addToast }), [addToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[2000] flex w-full max-w-sm flex-col gap-2 pointer-events-none">
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'error'
              ? XCircle
              : t.tone === 'warning'
              ? AlertTriangle
              : Info;
          const color =
            t.tone === 'success'
              ? 'text-emerald-600'
              : t.tone === 'error'
              ? 'text-rose-600'
              : t.tone === 'warning'
              ? 'text-amber-600'
              : 'text-brand';
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-surface-border bg-white p-3.5 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33]"
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                {t.title && <p className="text-xs font-semibold text-ink-heading dark:text-white">{t.title}</p>}
                {t.message && <p className="mt-0.5 text-xs text-ink-body dark:text-slate-300">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="rounded p-1 text-slate-400 hover:bg-surface-section dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

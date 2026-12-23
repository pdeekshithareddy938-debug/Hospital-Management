import { forwardRef } from 'react';
import { Loader2, X } from 'lucide-react';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon = null,
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-brand text-white hover:bg-brand-hover shadow-subtle',
    navy: 'bg-navy text-white hover:bg-navy-deep shadow-subtle',
    outline:
      'border border-surface-border bg-white text-ink-heading hover:bg-surface-section dark:border-slate-700 dark:bg-[#0F1E33] dark:text-slate-100 dark:hover:bg-slate-800',
    ghost: 'text-ink-body hover:bg-surface-section hover:text-ink-heading dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
  };
  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-10 px-4 text-sm rounded-lg gap-2',
    lg: 'h-11 px-5 text-sm rounded-lg gap-2',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-60 ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
      {children}
    </button>
  );
}

export function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-surface-border bg-white shadow-card dark:border-slate-800 dark:bg-[#0F1E33] ${className}`}
    >
      {(title || subtitle || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border px-5 py-4 dark:border-slate-800">
          <div>
            {title && <h3 className="text-sm font-bold text-ink-heading dark:text-white">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-body dark:text-slate-400">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    brand: 'bg-blue-50 text-brand border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    teal: 'bg-emerald-50 text-tealclinical border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    neutral: 'bg-surface-section text-ink-body border-surface-border dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tones[tone] || tones.neutral} ${className}`}>
      {children}
    </span>
  );
}

export const Input = forwardRef(function Input({ label, error, id, rightElement, className = '', ...props }, ref) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-heading dark:text-slate-200">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          ref={ref}
          className={`h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink-heading placeholder:text-ink-muted focus:outline-none focus:ring-2 dark:bg-[#0B1320] dark:text-white ${
            rightElement ? 'pr-10' : ''
          } ${
            error
              ? 'border-rose-500 focus:ring-rose-500/20'
              : 'border-surface-border focus:border-brand focus:ring-brand/20 dark:border-slate-700'
          }`}
          {...props}
        />
        {rightElement && <div className="absolute inset-y-0 right-0 flex items-center pr-2">{rightElement}</div>}
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
});

export function Modal({ isOpen, onClose, title, subtitle, children }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-surface-border bg-white shadow-elevated dark:border-slate-800 dark:bg-[#0F1E33]">
        <header className="flex items-start justify-between gap-3 border-b border-surface-border px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-ink-heading dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-ink-body dark:text-slate-400">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-surface-section dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

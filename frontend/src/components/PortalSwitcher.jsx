import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronDown, Shield } from 'lucide-react';
import { ROLE_PORTAL_LIST, ROLE_PORTALS } from '../utilities/rolePortals';

export function PortalSwitcher({
  currentPortalKey = null,
  variant = 'compact', // 'compact' | 'card'
  align = 'right', // 'left' | 'right'
  onSelectPortal,
}) {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const openedByHoverAtRef = useRef(0);
  const [open, setOpen] = useState(false);

  const selectedPortal = currentPortalKey ? ROLE_PORTALS[currentPortalKey] : null;

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (!open) {
      openedByHoverAtRef.current = Date.now();
    }
    setOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimerRef.current = setTimeout(() => setOpen(false), 160);
  };

  const handleTriggerClick = () => {
    if (open && Date.now() - openedByHoverAtRef.current < 400) {
      // Keep open when mouseenter fired moments before the first click
      openedByHoverAtRef.current = 0;
      return;
    }
    openedByHoverAtRef.current = 0;
    setOpen((prev) => !prev);
  };

  const handleSelect = (portal) => {
    setOpen(false);
    if (onSelectPortal) onSelectPortal(portal);
    navigate(portal.loginPath);
  };

  const SelectedIcon = selectedPortal?.icon || Shield;

  return (
    <div
      ref={containerRef}
      className={`relative ${variant === 'card' ? 'w-full' : 'inline-block'}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={handleTriggerClick}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Select hospital portal"
        className={
          variant === 'card'
            ? 'flex w-full items-center justify-between gap-3 rounded-xl border border-[#E8EAED] bg-white px-4 py-3 text-left shadow-subtle transition-colors hover:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F1E33]'
            : 'inline-flex h-9 max-w-[148px] sm:max-w-none items-center gap-2 rounded-lg border border-[#E8EAED] bg-white px-2.5 sm:px-3 text-xs font-semibold text-[#171717] transition-colors hover:border-[#2563EB] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-[#0F1E33] dark:text-white dark:hover:bg-slate-800'
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white ${
              selectedPortal?.accentBg || 'bg-[#183B56]'
            }`}
          >
            <SelectedIcon className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0">
            {variant === 'card' && (
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#626A73] dark:text-slate-400">
                Selected Portal
              </span>
            )}
            <span className="block truncate text-xs font-semibold text-[#171717] dark:text-white">
              {selectedPortal ? selectedPortal.name : 'Select Portal'}
            </span>
          </span>
        </span>

        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="inline-flex shrink-0 text-[#626A73] dark:text-slate-300"
          aria-hidden="true"
        >
          <ChevronDown className="h-4 w-4" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`z-[1300] mt-2 rounded-2xl border border-[#E8EAED] bg-white p-2 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33] ${
              variant === 'card'
                ? 'absolute left-0 right-0'
                : `fixed left-3 right-3 top-14 sm:absolute sm:top-auto ${align === 'left' ? 'sm:left-0 sm:right-auto' : 'sm:left-auto sm:right-0'} sm:w-80`
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between px-2.5 py-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#626A73] dark:text-slate-400">
                MICRO360 Hospital Portals (6)
              </span>
              <span className="text-[10px] font-medium text-[#0F766E] dark:text-emerald-400">
                Separate Role Login
              </span>
            </div>

            <div className="space-y-1">
              {ROLE_PORTAL_LIST.map((portal) => {
                const PIcon = portal.icon;
                const isSelected = portal.key === currentPortalKey;
                return (
                  <button
                    key={portal.key}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelect(portal)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-[#171717] hover:bg-[#F7F8FA] dark:text-slate-200 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${portal.accentBg}`}
                      >
                        <PIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">{portal.name}</span>
                        <span className="block truncate text-[10px] text-[#626A73] dark:text-slate-400">
                          {portal.loginPath}
                        </span>
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

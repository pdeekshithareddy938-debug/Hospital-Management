import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { CHAPTERS } from '../../data/hospitalExperienceData';
import { soundEngine } from '../../utils/soundEngine';

export function CustomCursor({ interactiveHover }: { interactiveHover: boolean }) {
  const [pos, setPos] = useState({ x: -100, y: -100 });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const isFine = window.matchMedia('(pointer: fine)').matches;
    if (!isFine) return;
    const onMove = (e: MouseEvent) => {
      setVisible(true);
      setPos({ x: e.clientX, y: e.clientY });
    };
    const onLeave = () => setVisible(false);
    window.addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed z-50 hidden -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 md:block"
      style={{
        left: pos.x,
        top: pos.y,
        transform: `translate(-50%, -50%) scale(${interactiveHover ? 1.45 : 1})`,
      }}
    >
      <div
        className={`h-6 w-6 rounded-full border transition-colors ${
          interactiveHover ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/30 bg-transparent'
        }`}
      />
    </div>
  );
}

export function HospitalHud({
  activeChapter,
  departmentsActive = false,
  onJumpChapter,
  onOpenDepartments,
}: {
  activeChapter: number;
  departmentsActive?: boolean;
  onJumpChapter: (index: number) => void;
  onOpenDepartments?: () => void;
}) {
  const [soundOn, setSoundOn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleToggleSound = () => {
    const next = soundEngine.toggle();
    setSoundOn(next);
  };

  const navItems: { label: string; ch: number; key: string; action: () => void }[] = [
    { label: 'Home', ch: 0, key: 'home', action: () => onJumpChapter(0) },
    { label: 'Hospital', ch: 1, key: 'hospital', action: () => onJumpChapter(1) },
    {
      label: 'Departments',
      ch: 1,
      key: 'departments',
      action: () => (onOpenDepartments ? onOpenDepartments() : onJumpChapter(1)),
    },
    { label: 'Patient Journey', ch: 2, key: 'journey', action: () => onJumpChapter(2) },
    { label: 'Portals', ch: 4, key: 'portals', action: () => onJumpChapter(4) },
  ];

  const isNavItemActive = (key: string, ch: number) => {
    if (key === 'departments') return activeChapter === 1 && departmentsActive;
    if (key === 'hospital') return activeChapter === 1 && !departmentsActive;
    return activeChapter === ch;
  };

  return (
    <>
      {/* Minimal Architectural Navigation */}
      <header className="fixed left-0 right-0 top-0 z-40 border-b border-white/10 bg-[#071426]/45 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1520px] items-center justify-between px-4 py-3.5 text-white sm:px-8">
          {/* Left: MICRO360 Brand */}
          <button
            type="button"
            onClick={() => onJumpChapter(0)}
            className="flex items-center gap-2.5 text-left"
          >
            <HeartPulse className="h-5 w-5 text-cyan-400" />
            <span className="font-editorial text-[22px] font-semibold tracking-tight text-white">
              MICRO360
            </span>
          </button>

          {/* Center: Clean Minimal Navigation Links */}
          <nav className="hidden items-center gap-8 text-[15px] font-medium text-slate-200 lg:flex lg:text-[16px]">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className={`transition hover:text-cyan-300 ${
                  isNavItemActive(item.key, item.ch) ? 'text-cyan-300' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right: Sound Toggle + Login + Mobile Compact Menu */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label="Toggle sound"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-200 transition hover:border-cyan-300 hover:text-white"
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <Link
              to="/portals"
              className="rounded-full border border-white/25 bg-white/10 px-5 py-1.5 text-[15px] font-medium text-white transition hover:bg-white hover:text-slate-950"
            >
              Login
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-200 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Compact Mobile Dropdown */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#071426]/95 px-5 py-4 lg:hidden">
            <div className="flex flex-col gap-3 text-[16px] font-medium text-slate-200">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.action();
                    setMobileMenuOpen(false);
                  }}
                  className={`text-left hover:text-cyan-300 ${
                    isNavItemActive(item.key, item.ch) ? 'text-cyan-300' : ''
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Subtle Bottom-Right Chapter Progress Dots (Non-Intrusive) */}
      <div className="pointer-events-auto fixed bottom-5 right-5 z-30 hidden items-center gap-1.5 rounded-full border border-white/15 bg-[#071426]/60 px-3 py-1.5 backdrop-blur-md sm:flex">
        {CHAPTERS.map((ch) => (
          <button
            key={ch.code}
            type="button"
            onClick={() => {
              soundEngine.playTransition();
              onJumpChapter(ch.index);
            }}
            className={`rounded-full px-2 py-0.5 font-mono text-[13px] transition ${
              activeChapter === ch.index
                ? 'bg-white font-semibold text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
            title={ch.title}
          >
            {ch.code}
          </button>
        ))}
      </div>
    </>
  );
}

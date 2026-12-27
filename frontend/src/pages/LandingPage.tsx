import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  Activity,
  Ambulance,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  ClipboardList,
  Compass,
  CreditCard,
  HeartPulse,
  Microscope,
  Pill,
  RotateCcw,
  Shield,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { smartApi } from '../services/api';
import {
  CHAPTERS,
  HOSPITAL_ZONES,
  HospitalFloorZone,
  MAIN_PORTALS_11,
  MainPortalSpec,
  OPERATIONS_NODES,
  PATIENT_JOURNEY_STAGES,
} from '../data/hospitalExperienceData';
import { HospitalLoader } from '../components/three/HospitalLoader';
import { CustomCursor, HospitalHud } from '../components/three/HospitalHud';
import { soundEngine } from '../utils/soundEngine';

gsap.registerPlugin(ScrollTrigger);

const HospitalStageCanvas = lazy(() =>
  import('../components/three/HospitalStageCanvas').then((m) => ({ default: m.HospitalStageCanvas }))
);

function renderPortalIcon(name: MainPortalSpec['iconName']) {
  const cls = 'h-6 w-6';
  switch (name) {
    case 'shield': return <Shield className={cls} />;
    case 'building': return <Building2 className={cls} />;
    case 'user': return <UserCheck className={cls} />;
    case 'clipboard': return <ClipboardList className={cls} />;
    case 'stethoscope': return <Stethoscope className={cls} />;
    case 'heart': return <HeartPulse className={cls} />;
    case 'ambulance': return <Ambulance className={cls} />;
    case 'microscope': return <Microscope className={cls} />;
    case 'pill': return <Pill className={cls} />;
    case 'creditCard': return <CreditCard className={cls} />;
    case 'barChart':
    default: return <BarChart3 className={cls} />;
  }
}

export function LandingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const lockScrollSyncUntilRef = useRef(0);

  const [loaderDone, setLoaderDone] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeChapter, setActiveChapter] = useState(0);
  const [selectedZone, setSelectedZone] = useState<HospitalFloorZone>(HOSPITAL_ZONES[0]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [zoneFocusActive, setZoneFocusActive] = useState(false);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [activeJourneyStep, setActiveJourneyStep] = useState(1);
  const [exploreMode, setExploreMode] = useState(false);

  useEffect(() => {
    smartApi
      .getPublicOverview()
      .then((data) => setOverview(data))
      .catch(() => setOverview(null));
  }, []);

  const matchedDbDepartment = useMemo(() => {
    const depts: any[] = overview?.departments || [];
    return depts.find((d) =>
      d.name?.toLowerCase().includes(selectedZone.departmentKeyword.toLowerCase())
    );
  }, [overview, selectedZone]);

  const clearSelection = useCallback(() => {
    setDrawerOpen(false);
    setZoneFocusActive(false);
  }, []);

  const jumpToChapter = useCallback((idx: number, immediate = false) => {
    const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
    lockScrollSyncUntilRef.current = performance.now() + (immediate ? 900 : 1250);
    setExploreMode(false);
    setZoneFocusActive(false);
    setDrawerOpen(false);
    setActiveChapter(clamped);
    setScrollProgress(clamped / (CHAPTERS.length - 1));
    const el = document.getElementById(`chapter-${clamped + 1}`);
    if (el) {
      if (immediate) {
        ScrollTrigger.refresh();
        const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY);
        window.scrollTo({ top: targetTop, behavior: 'auto' });
        lenisRef.current?.resize();
        lenisRef.current?.scrollTo(el, { duration: 0, immediate: true, force: true });
      } else if (lenisRef.current) {
        lenisRef.current.resize();
        lenisRef.current.scrollTo(el, { duration: 0.9, immediate: false, force: true });
      } else {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, []);

  const openDepartmentsSection = useCallback(() => {
    soundEngine.playTransition();
    lockScrollSyncUntilRef.current = performance.now() + 1400;
    setExploreMode(false);
    setActiveChapter(1);
    setScrollProgress(1 / (CHAPTERS.length - 1));
    setSelectedZone((prev) => prev || HOSPITAL_ZONES[0]);
    setZoneFocusActive(true);
    setDrawerOpen(true);

    const el = document.getElementById('chapter-2') || document.getElementById('hospital-departments');
    if (el) {
      if (lenisRef.current) {
        lenisRef.current.resize();
        lenisRef.current.scrollTo(el, { duration: 0.9, immediate: false, force: true });
      } else {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tickerFn: ((time: number) => void) | null = null;

    if (!reducedMotion) {
      const lenis = new Lenis({
        lerp: 0.085,
        smoothWheel: true,
        wheelMultiplier: 1.05,
        touchMultiplier: 1.4,
      });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);

      tickerFn = (time: number) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: containerRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          if (performance.now() < lockScrollSyncUntilRef.current) return;
          setScrollProgress(self.progress);
          const chIdx = Math.min(
            CHAPTERS.length - 1,
            Math.max(0, Math.round(self.progress * (CHAPTERS.length - 1)))
          );
          if (chIdx > 2 || self.progress < 0.05) {
            setZoneFocusActive(false);
            setDrawerOpen(false);
          }
          setActiveChapter(chIdx);
        },
      });
    }, containerRef);

    const qChap = Number(searchParams.get('chapter'));
    let qTimer: number | undefined;
    if (qChap >= 1 && qChap <= CHAPTERS.length) {
      setLoaderDone(true);
      setActiveChapter(qChap - 1);
      setScrollProgress((qChap - 1) / (CHAPTERS.length - 1));
      requestAnimationFrame(() => jumpToChapter(qChap - 1, true));
      qTimer = window.setTimeout(() => jumpToChapter(qChap - 1, true), 120);
    }

    return () => {
      if (qTimer) window.clearTimeout(qTimer);
      if (tickerFn) gsap.ticker.remove(tickerFn);
      ctx.revert();
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [jumpToChapter, searchParams]);

  return (
    <div ref={containerRef} className="relative min-h-screen bg-[#071426] text-white">
      {!loaderDone && <HospitalLoader onDone={() => setLoaderDone(true)} />}

      <CustomCursor interactiveHover={!!hoveredZoneId} />

      <HospitalHud
        activeChapter={activeChapter}
        departmentsActive={drawerOpen || zoneFocusActive}
        onJumpChapter={jumpToChapter}
        onOpenDepartments={openDepartmentsSection}
      />

      {/* Persistent Real-Time PBR Glass Architectural Environment (80% Hero Stage) */}
      <Suspense fallback={null}>
        <HospitalStageCanvas
          scrollProgress={scrollProgress}
          activeChapter={activeChapter}
          selectedZone={selectedZone}
          drawerOpen={drawerOpen}
          zoneFocusActive={zoneFocusActive}
          hoveredZoneId={hoveredZoneId}
          activeJourneyStep={activeJourneyStep}
          exploreMode={exploreMode}
          onSelectZone={(z) => {
            soundEngine.playChime(700);
            setSelectedZone(z);
            setZoneFocusActive(true);
            setDrawerOpen(true);
            if (activeChapter !== 1) jumpToChapter(1);
          }}
          onClearSelection={clearSelection}
          onHoverZone={setHoveredZoneId}
          onSelectJourneyStage={(st) => {
            soundEngine.playChime(620);
            setActiveJourneyStep(st.step);
          }}
          onSelectPortalSlug={(slug) => navigate(`/portal/${slug}/login`)}
        />
      </Suspense>

      {/* Fixed Outer-Edge Selected Department Panel (Always visible when open on Desktop, Tablet & Mobile) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.aside
            key={selectedZone.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            aria-label="Selected department information"
            className="pointer-events-auto fixed left-4 right-4 bottom-3 z-30 max-h-[46vh] overflow-y-auto rounded-[18px] border border-slate-400/[0.25] bg-[#10182B]/[0.97] p-5 text-white shadow-[0_18px_48px_rgba(2,6,23,0.75)] sm:left-auto sm:right-6 sm:bottom-16 sm:w-[340px] sm:max-h-[55vh] lg:top-40 lg:bottom-auto lg:w-[356px] lg:max-h-[calc(100vh-13.5rem)] lg:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selectedZone.accent }} />
                <span className="font-mono text-[13px] font-semibold text-cyan-200">
                  {selectedZone.shortFloorCode}
                </span>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Close department panel"
                title="Close & return to full hospital view"
                className="inline-flex items-center gap-1 rounded-full border border-slate-600/80 px-2.5 py-1 text-[12px] font-medium text-slate-200 transition hover:border-cyan-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>

            <p className="mt-3 text-[13px] font-medium text-slate-400">
              {selectedZone.floorNumberLabel}
            </p>
            <h3 className="mt-0.5 font-editorial text-[24px] font-semibold leading-snug text-white sm:text-[26px]">
              {selectedZone.name}
            </h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-300 sm:text-[16px]">
              {selectedZone.purpose}
            </p>

            {selectedZone.facilities?.length > 0 && (
              <div className="mt-4">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
                  Available Facilities
                </p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {selectedZone.facilities.map((facility) => (
                    <li
                      key={facility}
                      className="rounded-lg border border-slate-700/80 bg-slate-900/75 px-2.5 py-1 text-[12px] text-slate-200"
                    >
                      {facility}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {matchedDbDepartment && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-900/80 px-4 py-2.5 text-[14px]">
                <span className="text-slate-300">Active Staff</span>
                <span className="font-mono text-[18px] font-semibold text-white">
                  {matchedDbDepartment._count?.staff ?? 0}
                </span>
              </div>
            )}

            <Link
              to={`/portal/${selectedZone.portalSlug}/login`}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-slate-950 transition hover:bg-cyan-100"
            >
              Open Department <ArrowUpRight className="h-4 w-4" />
            </Link>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Clean Architectural Scroll Layers */}
      <main
        className={`relative z-20 ${
          exploreMode ? 'pointer-events-none opacity-25 transition-opacity' : 'pointer-events-none'
        }`}
      >
        {/* CHAPTER 1 – HERO / HOSPITAL REVEAL (Borderless Left Framing Keeping Hospital Dominant!) */}
        <section
          id="chapter-1"
          className="relative flex min-h-screen flex-col justify-end px-4 pb-16 pt-28 sm:px-8 lg:justify-center lg:pb-12"
        >
          <div className="mx-auto w-full max-w-[1520px]">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="pointer-events-auto max-w-xl"
            >
              <p className="text-[14px] font-medium tracking-wide text-cyan-300">
                MICRO360
              </p>
              <h1 className="mt-2 font-editorial text-[40px] font-semibold leading-[1.06] tracking-tight text-white sm:text-[56px] lg:text-[64px]">
                The Future of Connected Healthcare
              </h1>
              <p className="mt-4 text-[17px] leading-relaxed text-slate-200 sm:text-[19px]">
                One hospital. Every department. One connected ecosystem.
              </p>

              <div className="mt-8 flex flex-wrap gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTransition();
                    jumpToChapter(1);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[15px] font-semibold text-slate-950 shadow-lg transition hover:bg-cyan-100"
                >
                  Explore Hospital <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  to="/portals"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-[#071426]/65 px-6 py-3 text-[15px] font-semibold text-white backdrop-blur-md transition hover:border-cyan-300"
                >
                  Access Portals
                </Link>
              </div>
            </motion.div>
          </div>

          <div className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 text-[13px] font-medium tracking-wide text-slate-300 sm:flex">
            <span>Scroll to explore</span>
            <ArrowDown className="h-3.5 w-3.5 animate-bounce text-cyan-300" />
          </div>
        </section>

        {/* CHAPTER 2 – HOSPITAL EXPLORATION & DEPARTMENTS */}
        <section
          id="chapter-2"
          data-section="hospital-departments"
          className="relative flex min-h-screen flex-col justify-start gap-5 px-4 pb-14 pt-24 sm:px-8 lg:justify-between"
        >
          {/* Top-Left Editorial Title (Unobtrusive, No Card Blocking Building) */}
          <div className="mx-auto flex w-full max-w-[1520px] items-start justify-between gap-4">
            <div className="pointer-events-auto max-w-md rounded-2xl bg-[#071426]/65 px-4 py-3 backdrop-blur-md">
              <h2 className="font-editorial text-[30px] font-semibold leading-tight text-white sm:text-[44px]">
                Designed Around Better Care
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-slate-200 sm:text-[18px]">
                A connected hospital environment bringing people, departments and clinical services together.
              </p>
            </div>

            <div className="pointer-events-auto hidden items-center gap-2.5 sm:flex">
              <button
                type="button"
                onClick={() => setExploreMode((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium backdrop-blur-md transition ${
                  exploreMode
                    ? 'border-cyan-300 bg-cyan-500/25 text-white'
                    : 'border-white/25 bg-[#071426]/65 text-slate-100 hover:border-cyan-300'
                }`}
              >
                <Compass className="h-4 w-4" /> {exploreMode ? 'Exit Rotate' : 'Rotate 3D'}
              </button>
              {(zoneFocusActive || exploreMode) && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#071426]/65 px-4 py-2 text-[14px] font-medium text-slate-200 backdrop-blur-md hover:border-cyan-300"
                >
                  <RotateCcw className="h-4 w-4" /> Reset View
                </button>
              )}
            </div>
          </div>

          {/* Hospital Departments Directory Selector (Left Stack on Desktop, Clean Strip on Tablet/Mobile) */}
          <div
            id="hospital-departments"
            className="mx-auto flex w-full max-w-[1520px] flex-col justify-between gap-3 lg:my-auto lg:flex-row lg:items-center"
          >
            <div className="pointer-events-auto flex flex-col gap-2">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-cyan-400/25 bg-[#071426]/75 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300 backdrop-blur-md">
                Hospital Departments ({HOSPITAL_ZONES.length})
              </span>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 lg:max-w-[270px] lg:flex-col lg:overflow-x-visible lg:pb-0">
                {HOSPITAL_ZONES.map((z) => {
                  const isSelected = drawerOpen && selectedZone.id === z.id;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${z.shortFloorCode} ${z.name}`}
                      onClick={() => {
                        soundEngine.playChime(680);
                        setSelectedZone(z);
                        setZoneFocusActive(true);
                        setDrawerOpen(true);
                      }}
                      className={`inline-flex shrink-0 items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-left backdrop-blur-md transition ${
                        isSelected
                          ? 'border-cyan-300 bg-cyan-400 font-semibold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                          : 'border-white/15 bg-[#071426]/70 text-slate-200 hover:border-white/40 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: isSelected ? '#0F172A' : z.accent }}
                      />
                      <span className="flex flex-col leading-tight">
                        <span className="font-mono text-[12px] font-semibold">{z.shortFloorCode}</span>
                        <span className={`text-[13px] ${isSelected ? 'text-slate-900' : 'text-slate-300'}`}>
                          {z.shortName}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 3 – PATIENT JOURNEY */}
        <section
          id="chapter-3"
          className="flex min-h-[90vh] flex-col justify-between px-4 pb-16 pt-24 sm:px-8"
        >
          <div className="mx-auto w-full max-w-[1520px]">
            <div className="pointer-events-auto max-w-lg">
              <h2 className="font-editorial text-[34px] font-semibold leading-tight text-white sm:text-[46px]">
                Every Step. Connected.
              </h2>
              <p className="mt-2.5 text-[16px] leading-relaxed text-slate-200 sm:text-[18px]">
                From registration and consultation to treatment and discharge, every stage is connected.
              </p>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[1520px]">
            <div className="abyss-glass pointer-events-auto p-5">
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {PATIENT_JOURNEY_STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playChime(640);
                      setActiveJourneyStep(st.step);
                    }}
                    className={`shrink-0 rounded-full border px-4 py-1.5 text-[14px] font-medium transition ${
                      activeJourneyStep === st.step
                        ? 'border-white bg-white font-semibold text-slate-950'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300'
                    }`}
                  >
                    {String(st.step).padStart(2, '0')} · {st.title}
                  </button>
                ))}
              </div>
              {(() => {
                const current = PATIENT_JOURNEY_STAGES.find((s) => s.step === activeJourneyStep) || PATIENT_JOURNEY_STAGES[0];
                return (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                    <div>
                      <span className="text-[14px] font-medium text-cyan-300">{current.department}</span>
                      <p className="text-[17px] font-medium text-white">{current.summary}</p>
                    </div>
                    <Link
                      to="/register-patient"
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-[14px] font-semibold text-slate-950 hover:bg-cyan-100"
                    >
                      Register as Patient <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              })()}
            </div>
          </div>
        </section>

        {/* CHAPTER 4 – HOSPITAL OPERATIONS */}
        <section
          id="chapter-4"
          className="flex min-h-[90vh] flex-col justify-between px-4 pb-16 pt-24 sm:px-8"
        >
          <div className="mx-auto w-full max-w-[1520px]">
            <div className="pointer-events-auto max-w-xl">
              <h2 className="font-editorial text-[34px] font-semibold leading-tight text-white sm:text-[46px]">
                One Hospital. Working as One.
              </h2>
              <p className="mt-2.5 text-[16px] leading-relaxed text-slate-200 sm:text-[18px]">
                Coordinated clinical and administrative operations through a unified management platform.
              </p>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[1520px]">
            <div className="no-scrollbar pointer-events-auto flex gap-3 overflow-x-auto pb-1">
              {OPERATIONS_NODES.map((op) => (
                <Link
                  key={op.id}
                  to={`/portal/${op.portalSlug}/login`}
                  className="abyss-glass group flex shrink-0 items-center gap-3 px-4 py-3 transition hover:border-cyan-300/60"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: op.color }} />
                  <div>
                    <p className="text-[15px] font-semibold text-white">{op.label}</p>
                    <p className="text-[13px] text-slate-300">{op.roleTitle}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-cyan-300" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 5 – PORTAL ECOSYSTEM (Solid Dark Navy Cards + Protective Dark Overlay) */}
        <section
          id="chapter-5"
          className="pointer-events-auto border-y border-slate-800/80 bg-[#070E1E]/[0.90] px-4 py-20 sm:px-8"
        >
          <div className="mx-auto w-full max-w-[1520px]">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-[13px] font-semibold tracking-[0.18em] text-cyan-300">
                  MICRO360 PORTAL ECOSYSTEM
                </p>
                <h2 className="mt-2 font-editorial text-[36px] font-semibold leading-tight text-white sm:text-[48px]">
                  One Platform. Every Role.
                </h2>
                <p className="mt-2.5 text-[17px] leading-relaxed text-slate-300 sm:text-[18px]">
                  Purpose-built workspaces for patients, clinicians, administrators and hospital teams.
                </p>
              </div>
              <Link
                to="/portals"
                className="inline-flex items-center gap-2 rounded-full border border-slate-400/35 bg-[#10182B] px-6 py-3 text-[14px] font-semibold tracking-wider text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300/60"
              >
                EXPLORE ALL PORTALS <ArrowRight className="h-4 w-4 text-cyan-300" />
              </Link>
            </div>

            <div className="grid auto-rows-fr grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {MAIN_PORTALS_11.map((portal) => (
                <div
                  key={portal.id}
                  className="group flex h-full flex-col justify-between rounded-[18px] border border-slate-400/[0.22] bg-[#10182B]/[0.97] p-6 shadow-[0_12px_28px_rgba(2,6,23,0.5)] transition-all duration-200 hover:-translate-y-[3px] hover:border-slate-300/45 hover:shadow-[0_18px_36px_rgba(2,6,23,0.72)]"
                >
                  <div>
                    <div
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/80 transition-colors duration-200 group-hover:border-cyan-400/35 group-hover:bg-slate-800"
                      style={{ color: portal.accent }}
                    >
                      {renderPortalIcon(portal.iconName)}
                    </div>
                    <h3 className="mt-4 font-editorial text-[24px] font-semibold leading-snug text-white">
                      {portal.name}
                    </h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-slate-300 sm:text-[16px]">
                      {portal.oneLiner}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-700/60 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/portal/${portal.primarySlug}/login`}
                        className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-cyan-300 transition-colors duration-200 hover:text-cyan-200"
                      >
                        <span>Enter Portal</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </Link>
                      {portal.subPortals.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {portal.subPortals.slice(1).map((sp) => (
                            <Link
                              key={sp.slug}
                              to={`/portal/${sp.slug}/login`}
                              className="rounded-full border border-slate-600/70 bg-slate-900/80 px-2.5 py-0.5 text-[13px] text-slate-300 transition hover:border-cyan-300/60 hover:text-white"
                            >
                              {sp.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 6 – ENTER MICRO360 */}
        <section
          id="chapter-6"
          className="flex min-h-[85vh] flex-col justify-end gap-6 px-4 pb-24 pt-28 sm:px-8"
        >
          <div className="mx-auto w-full max-w-2xl text-center">
            <div className="abyss-glass pointer-events-auto p-6 sm:p-9">
              <h2 className="font-editorial text-[36px] font-semibold leading-tight text-white sm:text-[52px]">
                Healthcare Without Boundaries.
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-[17px] leading-relaxed text-slate-200 sm:text-[19px]">
                A connected approach to hospital management, patient experience and operational excellence.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <Link
                  to="/portals"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-[16px] font-semibold text-slate-950 shadow-xl hover:bg-cyan-100"
                >
                  Enter MICRO360 <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  to="/portal/patient/login"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3.5 text-[16px] font-semibold text-white hover:border-cyan-300"
                >
                  Patient Login
                </Link>
                <Link
                  to="/register-patient"
                  className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-6 py-3.5 text-[16px] font-semibold text-cyan-100 hover:bg-cyan-500/25"
                >
                  Register as Patient
                </Link>
              </div>
            </div>
          </div>

          <footer className="abyss-glass pointer-events-auto mx-auto mt-10 flex w-full max-w-[1520px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-[14px] text-slate-200">
            <div className="flex items-center gap-2.5">
              <HeartPulse className="h-5 w-5 text-cyan-400" />
              <span className="font-semibold text-white">MICRO360</span>
              <span>— Connected Hospital Ecosystem</span>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-[14px] text-slate-300">
              <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4 text-cyan-400" /> Architectural Glass Campus</span>
              <span className="inline-flex items-center gap-1.5"><Activity className="h-4 w-4 text-emerald-400" /> 11 Connected Portals</span>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}

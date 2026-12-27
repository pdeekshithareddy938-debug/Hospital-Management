import { Component, ReactNode, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Hospital3DBuilding } from './Hospital3DBuilding';
import { MedicalParticles, PatientJourney3D, SmartOperations3D } from './EcosystemOverlays3D';
import { HospitalCameraRig } from './HospitalCameraRig';
import { PostProcessingEffects } from './PostProcessingEffects';
import { HospitalFloorZone, PatientJourneyStage } from '../../data/hospitalExperienceData';

class WebGLErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export interface HospitalStageProps {
  scrollProgress: number;
  activeChapter: number;
  selectedZone: HospitalFloorZone | null;
  drawerOpen: boolean;
  zoneFocusActive: boolean;
  hoveredZoneId: string | null;
  activeJourneyStep: number;
  exploreMode: boolean;
  onSelectZone: (zone: HospitalFloorZone) => void;
  onClearSelection: () => void;
  onHoverZone: (id: string | null) => void;
  onSelectJourneyStage: (stage: PatientJourneyStage) => void;
  onSelectPortalSlug: (slug: string) => void;
}

export function HospitalStageCanvas(props: HospitalStageProps) {
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const [isTablet, setIsTablet] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth < 1024 : false
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  const [docVisible, setDocVisible] = useState(true);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    const check = () => {
      setIsMobile(window.innerWidth < 768);
      setIsTablet(window.innerWidth >= 768 && window.innerWidth < 1024);
    };
    window.addEventListener('resize', check);

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMq = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onMq);

    const onVis = () => setDocVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);

    try {
      const c = document.createElement('canvas');
      const ok = !!(c.getContext('webgl2') || c.getContext('webgl'));
      setWebglReady(ok);
    } catch {
      setWebglReady(false);
    }

    return () => {
      window.removeEventListener('resize', check);
      mq.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const fallbackView = (
    <div className="fixed inset-0 -z-10 flex items-center justify-center bg-[radial-gradient(circle_at_top,#122F52,#071426_78%)]">
      <div className="rounded-3xl border border-cyan-400/20 bg-slate-950/60 p-8 text-center backdrop-blur-xl">
        <p className="font-editorial text-3xl text-white">MICRO360 Hospital Ecosystem</p>
        <p className="mt-2 font-mono text-sm text-cyan-300">Architectural Mode (Lightweight Fallback Active)</p>
      </div>
    </div>
  );

  if (!webglReady) return fallbackView;

  const doorsOpen = props.activeChapter === 2 || props.hoveredZoneId === 'RECEPTION' ? 1 : 0;
  const lightReveal = Math.min(1, 0.58 + props.scrollProgress * 2.2);
  const particleCount = reducedMotion ? 0 : isMobile ? 160 : isTablet ? 450 : 1200;

  return (
    <WebGLErrorBoundary fallback={fallbackView}>
      <div
        className="fixed inset-0 z-0 h-screen w-screen"
        style={{ background: 'radial-gradient(circle at 50% 22%, #132F52 0%, #071426 84%)' }}
      >
        <Canvas
          shadows={!isMobile}
          dpr={isMobile ? [1, 1.2] : [1, 1.5]}
          frameloop={docVisible ? 'always' : 'never'}
          camera={{ position: [8.8, 6.8, 21.0], fov: 40, near: 0.2, far: 130 }}
          onPointerMissed={() => props.onClearSelection()}
          gl={{
            antialias: !isMobile,
            powerPreference: 'high-performance',
            toneMapping: 3, // ACESFilmicToneMapping for realistic glass highlights
            toneMappingExposure: 1.05,
          }}
        >
          <color attach="background" args={['#071426']} />
          <fog attach="fog" args={['#071426', 36, 95]} />

          {/* Balanced Soft Architectural Daylight + Interior Warmth */}
          <hemisphereLight args={['#F1F5F9', '#1E293B', 0.95]} />
          <directionalLight
            position={[14, 22, 16]}
            intensity={1.65 * lightReveal}
            color="#FFFBEB"
            castShadow={!isMobile}
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <directionalLight position={[-12, 10, -8]} intensity={0.45} color="#BAE6FD" />
          <pointLight position={[0, 2.2, 1.4]} intensity={0.75 * lightReveal} color="#FEF3C7" />

          {/* Studio Sky Environment Lightformers for Realistic Curtain-Glass Reflections */}
          <Environment resolution={128}>
            <Lightformer intensity={2.4} rotation-x={Math.PI / 2} position={[0, 12, 0]} scale={[18, 8, 1]} color="#F8FAFC" />
            <Lightformer intensity={1.35} rotation-y={Math.PI / 2} position={[-12, 4, 2]} scale={[12, 5, 1]} color="#DBEAFE" />
            <Lightformer intensity={1.25} rotation-y={-Math.PI / 2} position={[12, 4, 2]} scale={[12, 5, 1]} color="#E0F2FE" />
          </Environment>

          <Hospital3DBuilding
            selectedZoneId={props.selectedZone?.id || null}
            drawerOpen={props.drawerOpen}
            hoveredZoneId={props.hoveredZoneId}
            activeChapter={props.activeChapter}
            doorsOpenProgress={doorsOpen}
            lightRevealProgress={lightReveal}
            onSelectZone={props.onSelectZone}
            onHoverZone={props.onHoverZone}
          />

          <PatientJourney3D
            visible={props.activeChapter === 2}
            activeStage={props.activeJourneyStep}
            onSelectStage={props.onSelectJourneyStage}
          />

          <SmartOperations3D
            visible={props.activeChapter === 3}
            onSelectOperation={props.onSelectPortalSlug}
          />

          <MedicalParticles count={particleCount} />

          <HospitalCameraRig
            scrollProgress={props.scrollProgress}
            activeChapter={props.activeChapter}
            selectedZone={props.selectedZone}
            zoneFocusActive={props.zoneFocusActive}
            exploreMode={props.exploreMode}
            isMobile={isMobile}
            isTablet={isTablet}
          />

          <PostProcessingEffects enabled={!isMobile && !reducedMotion} />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}

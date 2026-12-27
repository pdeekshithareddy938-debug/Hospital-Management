import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CHAPTERS, HospitalFloorZone } from '../../data/hospitalExperienceData';

export function HospitalCameraRig({
  scrollProgress,
  activeChapter,
  selectedZone,
  zoneFocusActive,
  exploreMode,
  isMobile,
  isTablet,
}: {
  scrollProgress: number;
  activeChapter: number;
  selectedZone: HospitalFloorZone | null;
  zoneFocusActive: boolean;
  exploreMode: boolean;
  isMobile: boolean;
  isTablet: boolean;
}) {
  const { camera } = useThree();
  const targetLookAt = useRef(new THREE.Vector3(...CHAPTERS[0].lookAt));
  const desiredPos = useRef(new THREE.Vector3(...CHAPTERS[0].cameraPos));
  const desiredLook = useRef(new THREE.Vector3(...CHAPTERS[0].lookAt));

  // Smooth continuous 6-chapter CatmullRomCurve3 trajectory
  const { posCurve, lookCurve } = useMemo(() => {
    const posPoints = CHAPTERS.map((c) => new THREE.Vector3(...c.cameraPos));
    const lookPoints = CHAPTERS.map((c) => new THREE.Vector3(...c.lookAt));
    return {
      posCurve: new THREE.CatmullRomCurve3(posPoints, false, 'catmullrom', 0.45),
      lookCurve: new THREE.CatmullRomCurve3(lookPoints, false, 'catmullrom', 0.45),
    };
  }, []);

  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      const t = THREE.MathUtils.clamp(scrollProgress, 0, 1);
      posCurve.getPointAt(t, desiredPos.current);
      lookCurve.getPointAt(t, desiredLook.current);
      camera.position.copy(desiredPos.current);
      targetLookAt.current.copy(desiredLook.current);
      camera.lookAt(targetLookAt.current);
    }
  }, [camera, posCurve, lookCurve, scrollProgress]);

  useFrame((_, delta) => {
    if (exploreMode) return;
    const t = THREE.MathUtils.clamp(scrollProgress, 0, 1);
    posCurve.getPointAt(t, desiredPos.current);
    lookCurve.getPointAt(t, desiredLook.current);

    // Smooth camera focus when user clicks a department in Chapter 2
    if (activeChapter === 1 && zoneFocusActive && selectedZone) {
      desiredPos.current.set(...selectedZone.focusOffset);
      desiredLook.current.set(...selectedZone.position);
    }

    if (isMobile) {
      desiredPos.current.multiplyScalar(1.36);
      desiredPos.current.y += 1.1;
      desiredLook.current.y = -2.1;
    } else if (isTablet) {
      desiredPos.current.multiplyScalar(1.2);
      desiredLook.current.y = -0.8;
    }

    const damp = 1 - Math.exp(-delta * 6.4);
    camera.position.lerp(desiredPos.current, damp);
    targetLookAt.current.lerp(desiredLook.current, damp);
    camera.lookAt(targetLookAt.current);
  });

  if (exploreMode) {
    return (
      <OrbitControls
        enableDamping
        dampingFactor={0.07}
        minDistance={8.5}
        maxDistance={32}
        maxPolarAngle={Math.PI / 2.12}
        minPolarAngle={Math.PI / 10}
      />
    );
  }
  return null;
}

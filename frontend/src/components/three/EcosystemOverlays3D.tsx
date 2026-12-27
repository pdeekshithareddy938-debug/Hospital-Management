import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, Html } from '@react-three/drei';
import * as THREE from 'three';
import { OPERATIONS_NODES, PATIENT_JOURNEY_STAGES, PatientJourneyStage } from '../../data/hospitalExperienceData';
import { createDataFlowMaterial, createMedicalParticleMaterial } from '../../three/shaders';

export function MedicalParticles({ count = 1800 }: { count?: number }) {
  const material = useMemo(
    () => createMedicalParticleMaterial(typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 1.5) : 1),
    []
  );

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const mixes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 18 - 1.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 38;
      scales[i] = 0.35 + Math.random() * 0.95;
      mixes[i] = Math.random();
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));
    return geo;
  }, [count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    material.uniforms.uTime.value += delta;
  });

  if (count <= 0) return null;
  return <points geometry={geometry} material={material} />;
}

export function PatientJourney3D({
  visible,
  activeStage,
  onSelectStage,
}: {
  visible: boolean;
  activeStage: number;
  onSelectStage: (stage: PatientJourneyStage) => void;
}) {
  const flowMat = useMemo(() => createDataFlowMaterial('#22D3EE', 0.65), []);
  const pulseOrbRef = useRef<THREE.Mesh>(null);
  const progressRef = useRef(0);

  const { curve, tubeGeo } = useMemo(() => {
    const pts = PATIENT_JOURNEY_STAGES.map((st) => new THREE.Vector3(...st.nodePos));
    const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    const tg = new THREE.TubeGeometry(c, 160, 0.045, 8, false);
    return { curve: c, tubeGeo: tg };
  }, []);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      flowMat.dispose();
    };
  }, [tubeGeo, flowMat]);

  useFrame((_, delta) => {
    if (!visible) return;
    flowMat.uniforms.uTime.value += delta;
    progressRef.current = (progressRef.current + delta * 0.065) % 1;
    if (pulseOrbRef.current) {
      const p = curve.getPointAt(progressRef.current);
      pulseOrbRef.current.position.copy(p);
    }
  });

  if (!visible) return null;

  return (
    <group>
      <mesh geometry={tubeGeo} material={flowMat} />
      <mesh ref={pulseOrbRef}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color="#E0F2FE" emissive="#38BDF8" emissiveIntensity={1.6} />
      </mesh>
      {PATIENT_JOURNEY_STAGES.map((stage) => {
        const isCurrent = activeStage === stage.step;
        return (
          <group
            key={stage.id}
            position={stage.nodePos}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStage(stage);
            }}
          >
            <mesh>
              <sphereGeometry args={[isCurrent ? 0.22 : 0.13, 14, 14]} />
              <meshStandardMaterial
                color={isCurrent ? '#38BDF8' : '#7C3AED'}
                emissive={isCurrent ? '#22D3EE' : '#6366F1'}
                emissiveIntensity={isCurrent ? 1.6 : 0.85}
              />
            </mesh>
            {isCurrent && (
              <Html position={[0, 0.42, 0]} center distanceFactor={15} style={{ pointerEvents: 'none' }}>
                <div className="whitespace-nowrap rounded-lg border border-cyan-400/60 bg-slate-950/90 px-2.5 py-1 text-[10px] text-white shadow-xl backdrop-blur-md">
                  <span className="font-mono text-[8.5px] text-cyan-300">STAGE {String(stage.step).padStart(2, '0')}</span>
                  <div className="font-bold">{stage.title}</div>
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function SmartOperations3D({
  visible,
  onSelectOperation,
}: {
  visible: boolean;
  onSelectOperation: (portalSlug: string) => void;
}) {
  const coreRef = useRef<THREE.Mesh>(null);
  const flowMat = useMemo(() => createDataFlowMaterial('#A78BFA', 0.8), []);
  const coreCenter = useMemo(() => new THREE.Vector3(0, 5.6, 0.25), []);

  const tubes = useMemo(() => {
    return OPERATIONS_NODES.map((node) => {
      const start = new THREE.Vector3(...node.position);
      const mid = start.clone().lerp(coreCenter, 0.5).add(new THREE.Vector3(0, 0.65, 0));
      const c = new THREE.CatmullRomCurve3([start, mid, coreCenter]);
      return { node, geo: new THREE.TubeGeometry(c, 28, 0.032, 6, false) };
    });
  }, [coreCenter]);

  useEffect(() => {
    return () => {
      tubes.forEach((t) => t.geo.dispose());
      flowMat.dispose();
    };
  }, [tubes, flowMat]);

  useFrame((_, delta) => {
    if (!visible) return;
    flowMat.uniforms.uTime.value += delta;
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.65;
      coreRef.current.rotation.x += delta * 0.22;
    }
  });

  if (!visible) return null;

  return (
    <group>
      <Float speed={2} floatIntensity={0.25}>
        <mesh ref={coreRef} position={[coreCenter.x, coreCenter.y, coreCenter.z]}>
          <icosahedronGeometry args={[0.48, 1]} />
          <meshStandardMaterial color="#38BDF8" emissive="#7C3AED" emissiveIntensity={1.2} wireframe />
        </mesh>
      </Float>
      {tubes.map(({ node, geo }) => (
        <group key={node.id}>
          <mesh geometry={geo} material={flowMat} />
          <group
            position={node.position}
            onClick={(e) => {
              e.stopPropagation();
              onSelectOperation(node.portalSlug);
            }}
          >
            <mesh>
              <octahedronGeometry args={[0.22, 0]} />
              <meshStandardMaterial color={node.color} emissive={node.color} emissiveIntensity={1.0} />
            </mesh>
            <Html position={[0, 0.36, 0]} center distanceFactor={16} style={{ pointerEvents: 'none' }}>
              <div className="whitespace-nowrap rounded-lg border border-white/25 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                {node.label}
              </div>
            </Html>
          </group>
        </group>
      ))}
    </group>
  );
}

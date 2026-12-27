import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { HOSPITAL_ZONES, HospitalFloorZone } from '../../data/hospitalExperienceData';
import { createHolographicOutlineMaterial } from '../../three/shaders';

interface HospitalBuildingProps {
  activeChapter: number;
  selectedZoneId: string | null;
  drawerOpen: boolean;
  hoveredZoneId: string | null;
  doorsOpenProgress: number;
  lightRevealProgress: number;
  onSelectZone: (zone: HospitalFloorZone) => void;
  onHoverZone: (zoneId: string | null) => void;
}

/**
 * Instanced aluminum structural mullions, concrete perimeter columns, courtyard trees & campus vehicles
 * keeping draw calls low while delivering real architectural rhythm.
 */
function ArchitecturalEnvelopeDetails() {
  const mullionRef = useRef<THREE.InstancedMesh>(null);
  const transomRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const carRef = useRef<THREE.InstancedMesh>(null);

  // Brushed aluminum vertical mullions spanning all glass curtain walls
  const verticalMullions = useMemo(() => {
    const arr: [number, number, number, number][] = [];
    // Central Tower Front & Side Glass Mullions (5 floors)
    [-2.1, -1.05, 0, 1.05, 2.1].forEach((x) => arr.push([x, 2.55, 2.16, 4.45]));
    [-1.4, -0.4, 0.6, 1.6].forEach((z) => {
      arr.push([-2.22, 2.55, z, 4.45]);
      arr.push([2.22, 2.55, z, 4.45]);
    });
    // Left Wing & Right Wing Front Glass Curtain Mullions (3.7m glass height)
    [-5.75, -4.65, -3.55, -2.45, 2.45, 3.55, 4.65, 5.75].forEach((x) => arr.push([x, 2.02, 1.88, 3.65]));
    // Wing Outer End Glass Mullions
    [-1.1, 0, 1.1].forEach((z) => {
      arr.push([-5.92, 2.02, z, 3.65]);
      arr.push([5.92, 2.02, z, 3.65]);
    });
    return arr;
  }, []);

  // Horizontal aluminum transoms separating glazing panels
  const horizontalTransoms = useMemo(() => {
    const arr: [number, number, number, number][] = [];
    [0.95, 1.65, 2.35, 3.05, 3.85].forEach((y) => {
      arr.push([0, y, 2.16, 4.2]);
    });
    [0.95, 1.75, 2.45, 3.15].forEach((y) => {
      arr.push([-4.1, y, 1.88, 3.4]);
      arr.push([4.1, y, 1.88, 3.4]);
    });
    return arr;
  }, []);

  const trees = useMemo(
    () => [
      [-7.2, 4.2], [-4.9, 4.7], [-2.8, 4.8], [2.9, 4.8], [5.1, 4.7], [7.2, 3.8],
      [-7.4, -1.0], [-7.0, -4.5], [7.3, -1.3], [7.0, -4.5], [-3.4, -5.0], [3.6, -5.0],
    ],
    []
  );

  const cars = useMemo(
    () => [
      [-5.6, 6.2], [-4.1, 6.2], [4.5, -6.2], [6.0, -6.2],
    ],
    []
  );

  useEffect(() => {
    const d = new THREE.Object3D();

    verticalMullions.forEach(([x, y, z, h], i) => {
      d.position.set(x, y, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, h, 1);
      d.updateMatrix();
      mullionRef.current?.setMatrixAt(i, d.matrix);
    });
    if (mullionRef.current) mullionRef.current.instanceMatrix.needsUpdate = true;

    horizontalTransoms.forEach(([x, y, z, w], i) => {
      d.position.set(x, y, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(w, 1, 1);
      d.updateMatrix();
      transomRef.current?.setMatrixAt(i, d.matrix);
    });
    if (transomRef.current) transomRef.current.instanceMatrix.needsUpdate = true;

    trees.forEach(([x, z], i) => {
      d.position.set(x, 1.15, z);
      d.rotation.set(0, i * 0.65, 0);
      d.scale.setScalar(0.95 + (i % 3) * 0.14);
      d.updateMatrix();
      treeCanopyRef.current?.setMatrixAt(i, d.matrix);
      d.position.set(x, 0.5, z);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      treeTrunkRef.current?.setMatrixAt(i, d.matrix);
    });
    if (treeCanopyRef.current) treeCanopyRef.current.instanceMatrix.needsUpdate = true;
    if (treeTrunkRef.current) treeTrunkRef.current.instanceMatrix.needsUpdate = true;

    cars.forEach(([x, z], i) => {
      d.position.set(x, 0.34, z);
      d.rotation.set(0, Math.PI / 2, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      carRef.current?.setMatrixAt(i, d.matrix);
    });
    if (carRef.current) carRef.current.instanceMatrix.needsUpdate = true;
  }, [verticalMullions, horizontalTransoms, trees, cars]);

  return (
    <group>
      <instancedMesh ref={mullionRef} args={[undefined, undefined, verticalMullions.length]} castShadow>
        <boxGeometry args={[0.055, 1, 0.08]} />
        <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.28} />
      </instancedMesh>
      <instancedMesh ref={transomRef} args={[undefined, undefined, horizontalTransoms.length]}>
        <boxGeometry args={[1, 0.045, 0.08]} />
        <meshStandardMaterial color="#64748B" metalness={0.75} roughness={0.3} />
      </instancedMesh>

      <instancedMesh ref={treeCanopyRef} args={[undefined, undefined, trees.length]} castShadow>
        <dodecahedronGeometry args={[0.46, 1]} />
        <meshStandardMaterial color="#1E6B47" roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={treeTrunkRef} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.065, 0.09, 0.7, 8]} />
        <meshStandardMaterial color="#57534E" roughness={0.9} />
      </instancedMesh>

      <instancedMesh ref={carRef} args={[undefined, undefined, cars.length]} castShadow>
        <boxGeometry args={[0.64, 0.34, 1.25]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.45} roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

/**
 * Architectural Inpatient Room Bay (inspired by media_1798371277919_923a7f96.jpg):
 * Warm wood headwall paneling, warm troffer ceiling lighting, articulated bed with white linens, bedside cart/monitor, visitor armchair.
 */
function RealisticPatientSuite({ position, lightGain }: { position: [number, number, number]; lightGain: number }) {
  return (
    <group position={position}>
      {/* Warm Wood Acoustic Headwall */}
      <mesh position={[0, 0.06, -0.78]}>
        <boxGeometry args={[1.45, 0.92, 0.05]} />
        <meshStandardMaterial color="#926342" roughness={0.62} />
      </mesh>
      {/* Clean Limestone Partition Wall */}
      <mesh position={[0.75, 0.06, -0.15]}>
        <boxGeometry args={[0.06, 0.94, 1.45]} />
        <meshStandardMaterial color="#E7E5E4" roughness={0.75} />
      </mesh>
      {/* Coffered Warm Recessed Ceiling LED Panel */}
      <mesh position={[0, 0.54, -0.1]}>
        <boxGeometry args={[1.05, 0.03, 0.95]} />
        <meshStandardMaterial color="#FFFBEB" emissive="#FDE68A" emissiveIntensity={0.65 * lightGain} />
      </mesh>
      {/* Articulated Bed on Caster Frame */}
      <mesh position={[-0.1, -0.24, -0.15]}>
        <boxGeometry args={[0.62, 0.1, 0.95]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[-0.1, -0.15, -0.15]}>
        <boxGeometry args={[0.58, 0.09, 0.9]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.65} />
      </mesh>
      {/* Raised Bed Headrest & Pillow */}
      <mesh position={[-0.1, -0.07, -0.45]} rotation={[0.25, 0, 0]}>
        <boxGeometry args={[0.52, 0.12, 0.24]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.7} />
      </mesh>
      {/* Wheeled Bedside Medical Cabinet & Monitor Cart */}
      <mesh position={[-0.55, -0.2, -0.35]}>
        <boxGeometry args={[0.26, 0.34, 0.28]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.4} />
      </mesh>
      <mesh position={[-0.55, 0.05, -0.35]}>
        <boxGeometry args={[0.22, 0.18, 0.04]} />
        <meshStandardMaterial color="#0F172A" emissive="#38BDF8" emissiveIntensity={0.55 * lightGain} />
      </mesh>
      {/* Grey Visitor Armchair */}
      <mesh position={[0.42, -0.24, 0.28]}>
        <boxGeometry args={[0.36, 0.28, 0.36]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.78} />
      </mesh>
    </group>
  );
}

function ArchitecturalInteriors({ lightGain }: { lightGain: number }) {
  return (
    <group>
      {/* === CENTRAL ATRIUM: FLOOR 1 RECEPTION, CORRIDORS, FLOOR 2 OPD & PHARMACY, FLOOR 3 LAB & ADMIN === */}
      {/* Ground Atrium Reception Desk, Waiting Seating & Warm Troffer Lights */}
      <group position={[0, 0.72, 0.25]}>
        <mesh position={[0, 0.56, 0]}>
          <boxGeometry args={[3.4, 0.04, 2.2]} />
          <meshStandardMaterial color="#FFFBEB" emissive="#FEF3C7" emissiveIntensity={0.55 * lightGain} />
        </mesh>
        <RoundedBox args={[1.95, 0.38, 0.5]} position={[-0.6, -0.38, 0.35]} radius={0.04}>
          <meshStandardMaterial color="#F1F5F9" roughness={0.35} metalness={0.15} />
        </RoundedBox>
        <mesh position={[-0.6, -0.42, 0.62]}>
          <boxGeometry args={[1.75, 0.08, 0.04]} />
          <meshStandardMaterial color="#926342" roughness={0.6} />
        </mesh>
        {/* Waiting Area Sofa Group */}
        <mesh position={[1.15, -0.4, 0.4]}>
          <boxGeometry args={[0.95, 0.24, 0.52]} />
          <meshStandardMaterial color="#64748B" roughness={0.8} />
        </mesh>
      </group>

      {/* Level 2 Central OPD Consultation Desks & Pharmacy Shelves */}
      <group position={[0, 2.08, 0.25]}>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[3.4, 0.04, 2.2]} />
          <meshStandardMaterial color="#FFFBEB" emissive="#FEF3C7" emissiveIntensity={0.5 * lightGain} />
        </mesh>
        {[-1.1, 0, 1.1].map((cx, i) => (
          <group key={cx} position={[cx, -0.34, 0]}>
            <mesh>
              <boxGeometry args={[0.78, 0.26, 0.45]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.2, -0.45]}>
              <boxGeometry args={[0.68, 0.56, 0.18]} />
              <meshStandardMaterial color={i === 1 ? '#CBD5E1' : '#926342'} roughness={0.6} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Level 3 Central Lab Analyzer Benches & Administration Executive Room */}
      <group position={[0, 3.45, 0.25]}>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[3.4, 0.04, 2.2]} />
          <meshStandardMaterial color="#F0F9FF" emissive="#E0F2FE" emissiveIntensity={0.48 * lightGain} />
        </mesh>
        <mesh position={[-0.9, -0.3, 0]}>
          <boxGeometry args={[1.4, 0.28, 0.55]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.35} />
        </mesh>
        <mesh position={[-0.9, -0.05, 0]}>
          <boxGeometry args={[0.5, 0.22, 0.28]} />
          <meshStandardMaterial color="#334155" metalness={0.5} />
        </mesh>
        <mesh position={[0.95, -0.3, 0]}>
          <boxGeometry args={[1.15, 0.18, 0.65]} />
          <meshStandardMaterial color="#926342" roughness={0.55} />
        </mesh>
      </group>

      {/* === LEFT WING VISIBLE INTERIORS (Radiology Floor 1 + Realistic Inpatient Suites Floors 2 & 3) === */}
      {/* Radiology CT / MRI Suite */}
      <group position={[-4.1, 0.78, 0.1]}>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[2.8, 0.04, 2.0]} />
          <meshStandardMaterial color="#F8FAFC" emissive="#E0F2FE" emissiveIntensity={0.55 * lightGain} />
        </mesh>
        <mesh position={[-0.45, 0.04, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.38, 0.11, 16, 32]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.25} metalness={0.2} />
        </mesh>
        <mesh position={[-0.9, -0.22, 0]}>
          <boxGeometry args={[0.9, 0.16, 0.42]} />
          <meshStandardMaterial color="#94A3B8" />
        </mesh>
        <mesh position={[0.85, -0.24, 0.2]}>
          <boxGeometry args={[0.85, 0.3, 0.45]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      </group>
      {/* Realistic Wood-Panelled Suites (Floors 2 & 3 West Wing) */}
      <RealisticPatientSuite position={[-4.85, 1.98, 0.1]} lightGain={lightGain} />
      <RealisticPatientSuite position={[-3.35, 1.98, 0.1]} lightGain={lightGain} />
      <RealisticPatientSuite position={[-4.85, 3.12, 0.1]} lightGain={lightGain} />
      <RealisticPatientSuite position={[-3.35, 3.12, 0.1]} lightGain={lightGain} />

      {/* === RIGHT WING VISIBLE INTERIORS (Emergency Floor 1 + ICU & Operation Theatres Floors 2 & 3) === */}
      {/* Emergency Triage Bays */}
      <RealisticPatientSuite position={[3.35, 0.78, 0.1]} lightGain={lightGain} />
      <RealisticPatientSuite position={[4.85, 0.78, 0.1]} lightGain={lightGain} />
      {/* ICU & Operation Theatre Surgical Suites */}
      <group position={[4.1, 2.02, 0.1]}>
        <mesh position={[-0.8, 0.48, 0]}>
          <cylinderGeometry args={[0.36, 0.42, 0.08, 24]} />
          <meshStandardMaterial color="#E0F2FE" emissive="#BAE6FD" emissiveIntensity={0.8 * lightGain} />
        </mesh>
        <mesh position={[-0.8, -0.26, 0]}>
          <boxGeometry args={[0.95, 0.18, 0.45]} />
          <meshStandardMaterial color="#F8FAFC" metalness={0.3} />
        </mesh>
        <RealisticPatientSuite position={[0.75, 0.02, 0]} lightGain={lightGain} />
      </group>
      <RealisticPatientSuite position={[3.35, 3.12, 0.1]} lightGain={lightGain} />
      <RealisticPatientSuite position={[4.85, 3.12, 0.1]} lightGain={lightGain} />
    </group>
  );
}

function AmbulanceVehicle({ position, timeRef }: { position: [number, number, number]; timeRef: React.MutableRefObject<number> }) {
  const lightRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (lightRef.current) {
      const m = lightRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.45 + Math.sin(timeRef.current * 5.0) * 0.4;
    }
  });
  return (
    <group position={position} rotation={[0, -0.28, 0]}>
      <RoundedBox args={[1.45, 0.54, 0.66]} radius={0.07} castShadow>
        <meshStandardMaterial color="#F8FAFC" roughness={0.28} metalness={0.25} />
      </RoundedBox>
      <mesh position={[0.48, 0.08, 0]}>
        <boxGeometry args={[0.35, 0.24, 0.6]} />
        <meshStandardMaterial color="#475569" roughness={0.18} metalness={0.7} />
      </mesh>
      <mesh position={[-0.08, 0.02, 0.335]}>
        <boxGeometry args={[0.92, 0.08, 0.01]} />
        <meshStandardMaterial color="#DC2626" />
      </mesh>
      <mesh ref={lightRef} position={[0.22, 0.31, 0]}>
        <boxGeometry args={[0.22, 0.07, 0.3]} />
        <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

export function Hospital3DBuilding({
  selectedZoneId,
  drawerOpen,
  hoveredZoneId,
  activeChapter: _activeChapter,
  doorsOpenProgress,
  lightRevealProgress,
  onSelectZone,
  onHoverZone,
}: HospitalBuildingProps) {
  const timeRef = useRef(0);
  const leftDoorRef = useRef<THREE.Mesh>(null);
  const rightDoorRef = useRef<THREE.Mesh>(null);
  const elevatorRef = useRef<THREE.Mesh>(null);

  // Realistic Physically Based Blue-Grey Architectural Glass Material
  const architecturalGlassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#8FAEC4',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.12,
        reflectivity: 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    []
  );

  const balconyGlassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9FBCD1',
        transparent: true,
        opacity: 0.42,
        roughness: 0.1,
        metalness: 0.1,
        clearcoat: 0.9,
        depthWrite: false,
      }),
    []
  );

  const holoMat = useMemo(() => createHolographicOutlineMaterial('#38BDF8'), []);

  useEffect(() => {
    return () => {
      architecturalGlassMat.dispose();
      balconyGlassMat.dispose();
      holoMat.dispose();
    };
  }, [architecturalGlassMat, balconyGlassMat, holoMat]);

  useFrame((_, delta) => {
    timeRef.current += delta;
    holoMat.uniforms.uTime.value = timeRef.current;
    holoMat.uniforms.uActive.value = drawerOpen || !!hoveredZoneId ? 1 : 0;

    const targetSlide = doorsOpenProgress * 0.85;
    if (leftDoorRef.current) leftDoorRef.current.position.x = THREE.MathUtils.lerp(leftDoorRef.current.position.x, -0.45 - targetSlide, 0.1);
    if (rightDoorRef.current) rightDoorRef.current.position.x = THREE.MathUtils.lerp(rightDoorRef.current.position.x, 0.45 + targetSlide, 0.1);
    if (elevatorRef.current) elevatorRef.current.position.y = 2.1 + Math.sin(timeRef.current * 0.5) * 1.1;
  });

  const lightGain = THREE.MathUtils.clamp(lightRevealProgress, 0.35, 1.0);

  return (
    <group position={[0, -0.5, 0]}>
      {/* === 1. CONCRETE ARCHITECTURAL ISLAND, ASPHALT PERIMETER ROAD & GARDENS === */}
      <RoundedBox args={[17.4, 0.34, 14.8]} position={[0, 0.02, 0]} radius={0.16} receiveShadow>
        <meshStandardMaterial color="#94A3B8" roughness={0.68} />
      </RoundedBox>
      <RoundedBox args={[16.7, 0.08, 14.1]} position={[0, 0.2, 0]} radius={0.14} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.85} />
      </RoundedBox>
      <RoundedBox args={[14.2, 0.12, 11.4]} position={[0, 0.24, 0]} radius={0.14} receiveShadow>
        <meshStandardMaterial color="#CBD5E1" roughness={0.58} />
      </RoundedBox>
      <RoundedBox args={[13.6, 0.08, 10.8]} position={[0, 0.29, 0]} radius={0.12} receiveShadow>
        <meshStandardMaterial color="#166534" roughness={0.9} />
      </RoundedBox>
      {/* Stone Entrance Forecourt */}
      <RoundedBox args={[3.8, 0.06, 4.5]} position={[0, 0.32, 3.65]} radius={0.05}>
        <meshStandardMaterial color="#E7E5E4" roughness={0.7} />
      </RoundedBox>

      {/* === 2. CENTRAL 5-STOREY GLASS, STEEL & LIMESTONE CORE === */}
      <group position={[0, 0.32, 0.25]}>
        {/* Rear Solid Limestone Shear Wall + Columns */}
        <RoundedBox args={[4.45, 4.65, 0.26]} position={[0, 2.32, -1.78]} radius={0.06} castShadow receiveShadow>
          <meshStandardMaterial color="#E5E7EB" roughness={0.48} />
        </RoundedBox>
        {[-2.12, 2.12].map((cx) =>
          [-1.7, 1.98].map((cz) => (
            <mesh key={`${cx}-${cz}`} position={[cx, 2.32, cz]} castShadow>
              <boxGeometry args={[0.24, 4.68, 0.24]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.4} metalness={0.2} />
            </mesh>
          ))
        )}
        {/* Architectural Floor Slabs */}
        {[0.05, 1.25, 2.5, 3.75, 4.72].map((y, idx) => (
          <RoundedBox key={idx} args={[4.52, 0.14, 3.92]} position={[0, y, 0.08]} radius={0.04} castShadow receiveShadow>
            <meshStandardMaterial color="#E2E8F0" roughness={0.38} metalness={0.2} />
          </RoundedBox>
        ))}
        {/* Real PBR Curtain Glass Envelope (Front & Side Glass Walls Revealing Interiors) */}
        <mesh position={[0, 2.42, 1.92]} material={architecturalGlassMat}>
          <boxGeometry args={[4.28, 4.42, 0.04]} />
        </mesh>
        <mesh position={[-2.18, 2.42, 0.08]} material={architecturalGlassMat}>
          <boxGeometry args={[0.04, 4.42, 3.68]} />
        </mesh>
        <mesh position={[2.18, 2.42, 0.08]} material={architecturalGlassMat}>
          <boxGeometry args={[0.04, 4.42, 3.68]} />
        </mesh>

        {/* Moving Atrium Glass Elevator Car */}
        <mesh ref={elevatorRef} position={[-1.35, 2.1, -1.2]}>
          <boxGeometry args={[0.72, 0.56, 0.5]} />
          <meshStandardMaterial color="#93C5FD" roughness={0.18} metalness={0.6} />
        </mesh>

        {/* Architectural Steel & Glass Entrance Portico + Animated Sliding Doors */}
        <RoundedBox args={[3.2, 0.16, 1.6]} position={[0, 1.22, 2.5]} radius={0.05} castShadow>
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.28} />
        </RoundedBox>
        <mesh position={[0, 1.25, 3.31]}>
          <boxGeometry args={[2.9, 0.06, 0.04]} />
          <meshStandardMaterial color="#E0F2FE" emissive="#BAE6FD" emissiveIntensity={0.45 * lightGain} />
        </mesh>
        <mesh ref={leftDoorRef} position={[-0.45, 0.56, 1.96]}>
          <boxGeometry args={[0.85, 1.05, 0.04]} />
          <meshPhysicalMaterial color="#93B4CC" transparent opacity={0.5} roughness={0.08} metalness={0.2} />
        </mesh>
        <mesh ref={rightDoorRef} position={[0.45, 0.56, 1.96]}>
          <boxGeometry args={[0.85, 1.05, 0.04]} />
          <meshPhysicalMaterial color="#93B4CC" transparent opacity={0.5} roughness={0.08} metalness={0.2} />
        </mesh>

        {/* Flush Concrete & Cobalt Architectural Helipad Parapet */}
        <RoundedBox args={[4.52, 0.24, 3.92]} position={[0, 4.86, 0.08]} radius={0.06}>
          <meshStandardMaterial color="#F1F5F9" roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 4.99, 0.08]}>
          <boxGeometry args={[2.65, 0.05, 2.35]} />
          <meshStandardMaterial color="#1E40AF" roughness={0.55} />
        </mesh>
        <mesh position={[0, 5.02, 0.08]}>
          <boxGeometry args={[1.5, 0.04, 0.45]} />
          <meshStandardMaterial color="#F8FAFC" />
        </mesh>
        <mesh position={[0, 5.02, 0.08]}>
          <boxGeometry args={[0.45, 0.04, 1.5]} />
          <meshStandardMaterial color="#F8FAFC" />
        </mesh>
      </group>

      {/* === 3. FLANKING 4-STOREY CONTEMPORARY GLASS WINGS + CANTILEVERED BALCONIES === */}
      {[-4.1, 4.1].map((wx, wingIdx) => (
        <group key={wx} position={[wx, 0.32, 0.1]}>
          {/* Solid Architectural Concrete Back & Inner Side Core */}
          <RoundedBox args={[3.6, 3.72, 0.24]} position={[0, 1.86, -1.62]} radius={0.05} castShadow receiveShadow>
            <meshStandardMaterial color="#E2E8F0" roughness={0.5} />
          </RoundedBox>
          <RoundedBox args={[0.24, 3.72, 3.45]} position={[wingIdx === 0 ? -1.78 : 1.78, 1.86, 0]} radius={0.04} castShadow>
            <meshStandardMaterial color="#CBD5E1" roughness={0.45} />
          </RoundedBox>
          {/* Cantilevered Concrete Floor Slabs + Glass Balcony Railings */}
          {[0.05, 1.25, 2.48, 3.68].map((y, idx) => (
            <group key={idx} position={[0, y, 0]}>
              <RoundedBox args={[3.66, 0.14, 3.72]} position={[0, 0, 0.12]} radius={0.04} castShadow receiveShadow>
                <meshStandardMaterial color="#F1F5F9" roughness={0.38} metalness={0.18} />
              </RoundedBox>
              {/* Front Glass Balcony Railing on Floors 2 & 3 */}
              {(idx === 1 || idx === 2) && (
                <group position={[0, 0.24, 1.96]}>
                  <mesh material={balconyGlassMat}>
                    <boxGeometry args={[3.5, 0.32, 0.03]} />
                  </mesh>
                  <mesh position={[0, 0.17, 0]}>
                    <boxGeometry args={[3.54, 0.035, 0.05]} />
                    <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.25} />
                  </mesh>
                </group>
              )}
            </group>
          ))}
          {/* Wing PBR Glass Curtain Walls */}
          <mesh position={[0, 1.86, 1.66]} material={architecturalGlassMat}>
            <boxGeometry args={[3.45, 3.55, 0.04]} />
          </mesh>
          <mesh position={[wingIdx === 0 ? -1.78 : 1.78, 1.86, 0]} material={architecturalGlassMat}>
            <boxGeometry args={[0.04, 3.55, 3.3]} />
          </mesh>
        </group>
      ))}

      {/* Realistic Interior Architecture Permanently Visible Through Glass */}
      <ArchitecturalInteriors lightGain={lightGain} />

      {/* Docked Emergency Ambulance Outside East Wing */}
      <AmbulanceVehicle position={[6.1, 0.56, 3.1]} timeRef={timeRef} />

      {/* Instanced Aluminum Mullions, Trees & Road Vehicles */}
      <ArchitecturalEnvelopeDetails />

      {/* === 4. INTERACTIVE RAYCAST FLOOR HIGHLIGHTS & LABELS (Clean By Default!) === */}
      {HOSPITAL_ZONES.map((zone) => {
        const isActive = drawerOpen && selectedZoneId === zone.id;
        const isHover = hoveredZoneId === zone.id;
        const highlight = isActive || isHover;

        return (
          <group
            key={zone.id}
            position={zone.position}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHoverZone(zone.id);
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              onHoverZone(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone(zone);
            }}
          >
            <mesh>
              <boxGeometry args={zone.size} />
              <meshStandardMaterial
                color={zone.accent}
                emissive={zone.accent}
                emissiveIntensity={highlight ? 0.16 * lightGain : 0}
                transparent
                opacity={highlight ? 0.1 : 0.0}
                depthWrite={false}
              />
            </mesh>

            {highlight && (
              <mesh position={[0, 0, zone.size[2] / 2 + 0.08]} material={holoMat}>
                <planeGeometry args={[zone.size[0], zone.size[1]]} />
              </mesh>
            )}

            {/* Floating badge near selected or hovered 3D bay displaying floor label + department name */}
            {(isActive || isHover) && (
              <Html
                position={[0, zone.size[1] / 2 + 0.14, 1.35]}
                center
                distanceFactor={15}
                zIndexRange={[10, 0]}
                style={{ pointerEvents: 'none' }}
              >
                <div className="whitespace-nowrap rounded-xl border border-cyan-300/60 bg-[#10182B]/95 px-3 py-1.5 text-[13px] font-semibold text-white shadow-xl">
                  <span className="mr-2 font-mono text-cyan-300">{zone.shortFloorCode}</span>
                  <span>{zone.name}</span>
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

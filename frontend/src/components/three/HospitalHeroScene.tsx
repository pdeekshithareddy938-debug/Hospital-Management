import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

function MedicalCrossEmblem() {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.55;
    }
  });
  return (
    <Float speed={2.2} rotationIntensity={0.25} floatIntensity={0.45}>
      <group ref={groupRef} position={[0, 2.35, 0]}>
        <RoundedBox args={[0.95, 0.3, 0.28]} radius={0.07} smoothness={4}>
          <meshStandardMaterial color="#06B6D4" emissive="#0284C7" emissiveIntensity={0.35} roughness={0.2} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.3, 0.95, 0.28]} radius={0.07} smoothness={4}>
          <meshStandardMaterial color="#0284C7" emissive="#7C3AED" emissiveIntensity={0.25} roughness={0.2} metalness={0.45} />
        </RoundedBox>
      </group>
    </Float>
  );
}

function SmartHospitalBuilding() {
  return (
    <group position={[0, -0.5, 0]}>
      {/* Base Campus Platform */}
      <RoundedBox args={[4.4, 0.22, 3.0]} position={[0, -0.65, 0]} radius={0.08} smoothness={4}>
        <meshStandardMaterial color="#E0F2FE" roughness={0.35} metalness={0.15} />
      </RoundedBox>
      {/* Central Clinical Tower */}
      <RoundedBox args={[1.9, 2.1, 1.4]} position={[0, 0.45, 0]} radius={0.1} smoothness={4}>
        <meshPhysicalMaterial color="#FFFFFF" roughness={0.15} metalness={0.1} transmission={0.15} thickness={0.5} />
      </RoundedBox>
      {/* Glowing Cyan Floor Ribbons */}
      {[-0.2, 0.25, 0.7, 1.15].map((y, idx) => (
        <mesh key={idx} position={[0, y, 0.71]}>
          <boxGeometry args={[1.65, 0.14, 0.04]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#38BDF8' : '#7C3AED'} emissive="#0284C7" emissiveIntensity={0.4} />
        </mesh>
      ))}
      {/* Left Diagnostics Wing */}
      <RoundedBox args={[1.1, 1.35, 1.25]} position={[-1.45, 0.08, 0.08]} radius={0.09} smoothness={4}>
        <meshStandardMaterial color="#F1F5F9" roughness={0.25} metalness={0.15} />
      </RoundedBox>
      {/* Right Surgical Wing */}
      <RoundedBox args={[1.1, 1.5, 1.25]} position={[1.45, 0.16, 0.08]} radius={0.09} smoothness={4}>
        <meshStandardMaterial color="#EFF6FF" roughness={0.25} metalness={0.15} />
      </RoundedBox>
      {/* Helipad Disc */}
      <mesh position={[1.45, 0.94, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.04, 32]} />
        <meshStandardMaterial color="#06B6D4" emissive="#0284C7" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function FloatingMedicalElements() {
  return (
    <>
      <Float speed={1.8} floatIntensity={0.7}>
        <mesh position={[-2.2, 1.55, 0.6]} rotation={[0.4, 0.2, 0.7]}>
          <capsuleGeometry args={[0.16, 0.36, 8, 16]} />
          <meshStandardMaterial color="#7C3AED" roughness={0.2} metalness={0.35} />
        </mesh>
      </Float>
      <Float speed={2.1} floatIntensity={0.8}>
        <mesh position={[2.25, 1.85, 0.5]} rotation={[-0.3, 0.5, 0.4]}>
          <capsuleGeometry args={[0.14, 0.32, 8, 16]} />
          <meshStandardMaterial color="#06B6D4" roughness={0.2} metalness={0.35} />
        </mesh>
      </Float>
      <Float speed={1.5} floatIntensity={0.6}>
        <mesh position={[-1.7, 2.2, -0.7]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial color="#38BDF8" wireframe />
        </mesh>
      </Float>
      <Float speed={2.4} floatIntensity={0.55}>
        <mesh position={[1.8, -0.1, 1.15]}>
          <torusGeometry args={[0.22, 0.07, 16, 32]} />
          <meshStandardMaterial color="#8B5CF6" roughness={0.2} metalness={0.4} />
        </mesh>
      </Float>
    </>
  );
}

export function HospitalHeroScene() {
  return (
    <div className="h-[380px] w-full rounded-3xl border border-white/70 bg-gradient-to-br from-sky-50/90 via-white/80 to-purple-50/80 shadow-glass md:h-[450px]">
      <Canvas camera={{ position: [4.2, 2.6, 5.4], fov: 42 }}>
        <ambientLight intensity={0.95} />
        <directionalLight position={[6, 8, 5]} intensity={1.3} color="#FFFFFF" />
        <pointLight position={[-4, 3, -3]} intensity={0.7} color="#06B6D4" />
        <SmartHospitalBuilding />
        <MedicalCrossEmblem />
        <FloatingMedicalElements />
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.8} maxPolarAngle={Math.PI / 2.1} minPolarAngle={Math.PI / 4} />
      </Canvas>
    </div>
  );
}

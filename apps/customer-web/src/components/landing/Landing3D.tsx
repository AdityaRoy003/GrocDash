import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, MeshReflectorMaterial, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

function detectWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

class SceneBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

/** Refined non-cartoon architectural fallback when WebGL is unavailable or reduced-motion is enabled. */
function ScooterEditorialFallback() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#09251A] via-[#0e3223] to-[#061811] rounded-3xl border border-white/10 p-8">
      <div className="text-center space-y-3">
        <div className="w-48 h-28 mx-auto rounded-2xl border border-[#A8E64C]/30 bg-gradient-to-br from-[#123C2A] to-[#09251A] flex items-center justify-center shadow-2xl">
          <div className="text-left px-4">
            <div className="h-1 w-12 bg-[#A8E64C] rounded-full mb-2" />
            <div className="text-sm font-extrabold tracking-tight text-white">GROCDASH EV</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#A8E64C]/80 mt-0.5">Hyperlocal Fleet</div>
          </div>
        </div>
        <p className="text-[11px] uppercase tracking-[0.22em] text-white/45">Interactive 3D preview disabled on low-motion mode</p>
      </div>
    </div>
  );
}

/** Sleek automotive-grade procedural PBR electric delivery scooter. */
function ElectricDeliveryScooter({
  position = [0, 0, 0],
  rotationY = 0,
  spinWheels = false,
  scrollProgress = 0,
}: {
  position?: [number, number, number];
  rotationY?: number;
  spinWheels?: boolean;
  scrollProgress?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const wheelF = useRef<THREE.Group>(null);
  const wheelR = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (groupRef.current) {
      const t = state.clock.getElapsedTime();
      const targetRot = rotationY + scrollProgress * 0.85 + Math.sin(t * 0.35) * 0.08;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRot, Math.min(1, delta * 3));
    }
    if (spinWheels && wheelF.current && wheelR.current) {
      wheelF.current.rotation.x += delta * 6.5;
      wheelR.current.rotation.x += delta * 6.5;
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Sculpted lower chassis deck */}
      <RoundedBox args={[0.56, 0.14, 1.55]} radius={0.055} smoothness={4} position={[0, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#123C2A" roughness={0.28} metalness={0.45} />
      </RoundedBox>
      {/* Brushed aluminum floorboard mat */}
      <RoundedBox args={[0.48, 0.03, 0.72]} radius={0.015} position={[0, 0.42, 0.06]}>
        <meshStandardMaterial color="#1c2420" roughness={0.75} metalness={0.2} />
      </RoundedBox>

      {/* Rear bodywork fairing */}
      <RoundedBox args={[0.54, 0.44, 0.88]} radius={0.14} smoothness={4} position={[0, 0.56, -0.44]} castShadow receiveShadow>
        <meshStandardMaterial color="#123C2A" roughness={0.24} metalness={0.55} />
      </RoundedBox>
      {/* Precision lime accent pinstripe */}
      <mesh position={[0.275, 0.58, -0.44]}>
        <boxGeometry args={[0.01, 0.035, 0.72]} />
        <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.55} roughness={0.2} />
      </mesh>
      <mesh position={[-0.275, 0.58, -0.44]}>
        <boxGeometry args={[0.01, 0.035, 0.72]} />
        <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.55} roughness={0.2} />
      </mesh>

      {/* Ergonomic matte leather saddle seat */}
      <RoundedBox args={[0.4, 0.14, 0.66]} radius={0.065} smoothness={4} position={[0, 0.82, -0.32]} castShadow>
        <meshStandardMaterial color="#1a1f1c" roughness={0.82} metalness={0.05} />
      </RoundedBox>

      {/* Sculpted front apron / fairing */}
      <RoundedBox args={[0.52, 0.78, 0.24]} radius={0.09} smoothness={4} position={[0, 0.78, 0.64]} rotation={[-0.22, 0, 0]} castShadow>
        <meshStandardMaterial color="#123C2A" roughness={0.22} metalness={0.58} />
      </RoundedBox>
      {/* Subtle front trim plate */}
      <RoundedBox args={[0.24, 0.34, 0.04]} radius={0.02} position={[0, 0.82, 0.76]} rotation={[-0.22, 0, 0]}>
        <meshStandardMaterial color="#09251A" roughness={0.3} metalness={0.65} />
      </RoundedBox>
      {/* LED projector headlight bar */}
      <RoundedBox args={[0.26, 0.06, 0.04]} radius={0.02} position={[0, 1.04, 0.73]} rotation={[-0.2, 0, 0]}>
        <meshStandardMaterial color="#F7FFE8" emissive="#E4FFBA" emissiveIntensity={2.4} toneMapped={false} />
      </RoundedBox>
      {/* Slim amber taillight bar */}
      <RoundedBox args={[0.3, 0.045, 0.03]} radius={0.015} position={[0, 0.66, -0.89]}>
        <meshStandardMaterial color="#FF4E2A" emissive="#FF3D1A" emissiveIntensity={1.8} toneMapped={false} />
      </RoundedBox>

      {/* Steering column & handlebars */}
      <mesh position={[0, 1.18, 0.56]} rotation={[-0.22, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.3, 18]} />
        <meshStandardMaterial color="#2a332f" roughness={0.4} metalness={0.85} />
      </mesh>
      <mesh position={[0, 1.29, 0.51]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.026, 0.026, 0.82, 16]} />
        <meshStandardMaterial color="#b4c0b9" roughness={0.22} metalness={0.92} />
      </mesh>
      {/* Rubber grips */}
      <mesh position={[0.38, 1.29, 0.51]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.036, 0.036, 0.16, 16]} />
        <meshStandardMaterial color="#151B18" roughness={0.9} />
      </mesh>
      <mesh position={[-0.38, 1.29, 0.51]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.036, 0.036, 0.16, 16]} />
        <meshStandardMaterial color="#151B18" roughness={0.9} />
      </mesh>
      {/* Sleek mirrors */}
      <mesh position={[0.34, 1.4, 0.51]} rotation={[0, 0, -0.25]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 10]} />
        <meshStandardMaterial color="#8c9992" roughness={0.25} metalness={0.9} />
      </mesh>
      <mesh position={[-0.34, 1.4, 0.51]} rotation={[0, 0, 0.25]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 10]} />
        <meshStandardMaterial color="#8c9992" roughness={0.25} metalness={0.9} />
      </mesh>
      <RoundedBox args={[0.14, 0.08, 0.02]} radius={0.02} position={[0.39, 1.5, 0.51]}>
        <meshStandardMaterial color="#1c2420" roughness={0.2} metalness={0.9} />
      </RoundedBox>
      <RoundedBox args={[0.14, 0.08, 0.02]} radius={0.02} position={[-0.39, 1.5, 0.51]}>
        <meshStandardMaterial color="#1c2420" roughness={0.2} metalness={0.9} />
      </RoundedBox>

      {/* Precision GrocDash Insulated Cargo Box */}
      <group position={[0, 1.07, -0.84]}>
        <mesh position={[0, -0.34, 0.12]}>
          <boxGeometry args={[0.42, 0.06, 0.36]} />
          <meshStandardMaterial color="#2a332f" roughness={0.4} metalness={0.85} />
        </mesh>
        <RoundedBox args={[0.68, 0.64, 0.62]} radius={0.06} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#0d2f20" roughness={0.26} metalness={0.35} />
        </RoundedBox>
        {/* Top lid seam */}
        <RoundedBox args={[0.7, 0.09, 0.64]} radius={0.04} position={[0, 0.29, 0]}>
          <meshStandardMaterial color="#123C2A" roughness={0.25} metalness={0.4} />
        </RoundedBox>
        {/* Lime illuminated branding strips */}
        <RoundedBox args={[0.48, 0.06, 0.02]} radius={0.01} position={[0, 0.06, -0.312]}>
          <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.65} />
        </RoundedBox>
        <RoundedBox args={[0.02, 0.06, 0.44]} radius={0.01} position={[0.342, 0.06, 0]}>
          <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.55} />
        </RoundedBox>
        <RoundedBox args={[0.02, 0.06, 0.44]} radius={0.01} position={[-0.342, 0.06, 0]}>
          <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.55} />
        </RoundedBox>
      </group>

      {/* Front suspension fork */}
      <mesh position={[0.12, 0.45, 0.72]} rotation={[-0.2, 0, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.46, 12]} />
        <meshStandardMaterial color="#b4c0b9" roughness={0.2} metalness={0.92} />
      </mesh>
      <mesh position={[-0.12, 0.45, 0.72]} rotation={[-0.2, 0, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.46, 12]} />
        <meshStandardMaterial color="#b4c0b9" roughness={0.2} metalness={0.92} />
      </mesh>

      {/* Front Wheel + Tire + Alloy Rim */}
      <group ref={wheelF} position={[0, 0.25, 0.78]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <torusGeometry args={[0.19, 0.068, 16, 36]} />
          <meshStandardMaterial color="#121614" roughness={0.92} metalness={0.05} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.145, 0.145, 0.09, 24]} />
          <meshStandardMaterial color="#8f9c95" roughness={0.24} metalness={0.9} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.06, 0.12, 16]} />
          <meshStandardMaterial color="#A8E64C" roughness={0.3} metalness={0.6} />
        </mesh>
      </group>

      {/* Rear Wheel + Tire + Alloy Rim */}
      <group ref={wheelR} position={[0, 0.25, -0.68]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <torusGeometry args={[0.19, 0.072, 16, 36]} />
          <meshStandardMaterial color="#121614" roughness={0.92} metalness={0.05} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.145, 0.145, 0.1, 24]} />
          <meshStandardMaterial color="#8f9c95" roughness={0.24} metalness={0.9} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.06, 0.13, 16]} />
          <meshStandardMaterial color="#A8E64C" roughness={0.3} metalness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/** Studio Hero Camera Rig gently reacting to scroll progress. */
function HeroCameraRig({ scrollProgress }: { scrollProgress: number }) {
  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const targetX = 2.75 + Math.sin(t * 0.22) * 0.35 - scrollProgress * 0.9;
    const targetY = 1.48 + scrollProgress * 0.35;
    const targetZ = 3.55 - scrollProgress * 0.55;
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, targetX, Math.min(1, delta * 2.2));
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetY, Math.min(1, delta * 2.2));
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, targetZ, Math.min(1, delta * 2.2));
    state.camera.lookAt(0, 0.72, -0.15);
  });
  return null;
}

export function HeroScooterScene({ scrollProgress = 0 }: { scrollProgress?: number }) {
  const reduced = useReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);

  if (!webgl || reduced) return <ScooterEditorialFallback />;

  return (
    <SceneBoundary fallback={<ScooterEditorialFallback />}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: [2.85, 1.48, 3.55], fov: 36 }}>
        <color attach="background" args={['#09251A']} />
        <fog attach="fog" args={['#09251A', 7, 17]} />
        <ambientLight intensity={0.38} />
        <spotLight position={[5, 8, 5]} angle={0.36} penumbra={0.85} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} color="#f6fff0" />
        <pointLight position={[-4, 3, -2]} intensity={1.4} color="#A8E64C" />
        <pointLight position={[3, 1.5, -4]} intensity={0.9} color="#7fe0b6" />
        <Suspense fallback={null}>
          <Environment preset="city" />
          <Sparkles count={22} scale={[7, 3.5, 5]} size={1.4} speed={0.2} color="#A8E64C" opacity={0.35} />
          <ElectricDeliveryScooter rotationY={0.42} scrollProgress={scrollProgress} />

          {/* Dark reflective studio floor */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[28, 28]} />
            <MeshReflectorMaterial
              blur={[240, 80]}
              resolution={512}
              mixBlur={0.9}
              mixStrength={22}
              roughness={0.85}
              depthScale={0.5}
              color="#0b241a"
              metalness={0.35}
              mirror={0.32}
            />
          </mesh>
          <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={7} blur={2.4} far={3} color="#020806" />
        </Suspense>
        <HeroCameraRig scrollProgress={scrollProgress} />
      </Canvas>
    </SceneBoundary>
  );
}

/** Studio Scroll Storytelling Scene — smoothly transitions camera & focal object across 4 editorial stages. */
function StoryObjects({ stage }: { stage: number }) {
  const camRef = useRef<THREE.Vector3>(new THREE.Vector3(3.1, 1.7, 3.6));
  const shelfRef = useRef<THREE.Group>(null);
  const boxRef = useRef<THREE.Group>(null);
  const scooterRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (stage === 0) camRef.current.set(0.2 + Math.sin(t * 0.3) * 0.35, 1.5, 4.1);
    else if (stage === 1) camRef.current.set(2.8, 1.55, 3.1);
    else if (stage === 2) camRef.current.set(-2.4, 1.75, 3.3);
    else camRef.current.set(0.6, 2.35, 4.8);
    state.camera.position.lerp(camRef.current, Math.min(1, delta * 2.5));
    state.camera.lookAt(0, 0.65, 0);

    if (shelfRef.current) shelfRef.current.position.y = THREE.MathUtils.lerp(shelfRef.current.position.y, stage <= 1 ? 0 : -2.6, Math.min(1, delta * 3));
    if (boxRef.current) {
      boxRef.current.rotation.y += delta * 0.25;
      boxRef.current.position.y = THREE.MathUtils.lerp(boxRef.current.position.y, stage === 2 ? 0.55 : -2.4, Math.min(1, delta * 3));
    }
    if (scooterRef.current) {
      scooterRef.current.position.y = THREE.MathUtils.lerp(scooterRef.current.position.y, stage >= 3 ? 0 : -2.8, Math.min(1, delta * 3));
    }
  });

  return (
    <group>
      {/* Architectural Store Shelf + Minimal Studio Bottles & Boxes (Stages 0–1) */}
      <group ref={shelfRef}>
        <RoundedBox args={[3.2, 0.1, 1.2]} radius={0.02} position={[0, 0.05, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#18251C" roughness={0.5} metalness={0.35} />
        </RoundedBox>
        <RoundedBox args={[3.2, 0.08, 0.9]} radius={0.02} position={[0, 0.98, -0.15]} castShadow>
          <meshStandardMaterial color="#18251C" roughness={0.5} metalness={0.35} />
        </RoundedBox>
        {/* Minimal ceramic milk bottle */}
        <mesh position={[-0.85, 0.55, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.19, 0.9, 28]} />
          <meshPhysicalMaterial color="#F8FAF6" roughness={0.22} clearcoat={0.55} />
        </mesh>
        <mesh position={[-0.85, 1.03, 0]}>
          <cylinderGeometry args={[0.11, 0.12, 0.12, 24]} />
          <meshStandardMaterial color="#123C2A" roughness={0.3} metalness={0.4} />
        </mesh>
        {/* Dark olive oil bottle */}
        <mesh position={[-0.2, 0.62, -0.05]} castShadow>
          <cylinderGeometry args={[0.14, 0.15, 1.04, 28]} />
          <meshPhysicalMaterial color="#1c4028" roughness={0.14} clearcoat={0.9} metalness={0.1} />
        </mesh>
        <mesh position={[-0.2, 1.18, -0.05]}>
          <cylinderGeometry args={[0.07, 0.08, 0.14, 20]} />
          <meshStandardMaterial color="#C8A96A" roughness={0.28} metalness={0.85} />
        </mesh>
        {/* Matte pantry canisters */}
        <RoundedBox args={[0.42, 0.68, 0.34]} radius={0.04} position={[0.48, 0.44, 0]} castShadow>
          <meshStandardMaterial color="#DCE6D6" roughness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.38, 0.52, 0.34]} radius={0.04} position={[1.05, 0.36, 0.05]} castShadow>
          <meshStandardMaterial color="#A8E64C" roughness={0.38} metalness={0.08} />
        </RoundedBox>
        {/* Upper shelf produce */}
        <mesh position={[-0.65, 1.24, -0.15]} castShadow>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial color="#2D572C" roughness={0.55} />
        </mesh>
        <mesh position={[0.05, 1.26, -0.15]} castShadow>
          <sphereGeometry args={[0.22, 24, 24]} />
          <meshStandardMaterial color="#C43D2B" roughness={0.32} />
        </mesh>
        <RoundedBox args={[0.56, 0.34, 0.4]} radius={0.08} position={[0.85, 1.2, -0.15]} castShadow>
          <meshStandardMaterial color="#D4A36A" roughness={0.78} />
        </RoundedBox>
      </group>

      {/* Precision Packed Delivery Box (Stage 2) */}
      <group ref={boxRef} position={[0, -2.4, 0]}>
        <RoundedBox args={[1.35, 1.1, 1.25]} radius={0.08} smoothness={4} castShadow>
          <meshStandardMaterial color="#0d2f20" roughness={0.28} metalness={0.35} />
        </RoundedBox>
        <RoundedBox args={[1.38, 0.14, 1.28]} radius={0.04} position={[0, 0.52, 0]}>
          <meshStandardMaterial color="#123C2A" roughness={0.25} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.8, 0.08, 0.02]} radius={0.01} position={[0, 0.08, 0.635]}>
          <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.65} />
        </RoundedBox>
      </group>

      {/* Dispatch EV Scooter (Stage 3) */}
      <group ref={scooterRef} position={[0, -2.8, 0]}>
        <ElectricDeliveryScooter rotationY={0.55} spinWheels />
      </group>

      <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={8} blur={2.4} color="#06140e" />
    </group>
  );
}

export function ScrollStory3DScene({ stage = 0 }: { stage: number }) {
  const reduced = useReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);
  if (!webgl || reduced) return <ScooterEditorialFallback />;
  return (
    <SceneBoundary fallback={<ScooterEditorialFallback />}>
      <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0.2, 1.5, 4.1], fov: 38 }}>
        <color attach="background" args={['#0c2d1f']} />
        <ambientLight intensity={0.45} />
        <spotLight position={[4, 7, 4]} angle={0.45} penumbra={0.8} intensity={2.0} castShadow />
        <pointLight position={[-3, 2, 2]} intensity={1.1} color="#A8E64C" />
        <Suspense fallback={null}>
          <Environment preset="city" />
          <StoryObjects stage={stage} />
        </Suspense>
      </Canvas>
    </SceneBoundary>
  );
}

/** Architectural Delivery Route Visualization for Landing Page Marketing Section. */
function LandingRouteScene() {
  const markerRef = useRef<THREE.Mesh>(null);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.6, 0.08, 0.5),
        new THREE.Vector3(-1.1, 0.08, -0.8),
        new THREE.Vector3(0.7, 0.08, 0.45),
        new THREE.Vector3(2.5, 0.08, -0.45),
      ]),
    []
  );
  const tubeGeo = useMemo(() => new THREE.TubeGeometry(curve, 64, 0.045, 10, false), [curve]);

  useFrame((state) => {
    const t = (state.clock.getElapsedTime() * 0.14) % 1;
    if (markerRef.current) {
      const pt = curve.getPoint(t);
      markerRef.current.position.set(pt.x, pt.y + 0.14, pt.z);
    }
  });

  return (
    <group>
      {/* Subtle architectural dark grid slab */}
      <RoundedBox args={[7.2, 0.18, 3.6]} radius={0.08} position={[0, -0.09, 0]}>
        <meshStandardMaterial color="#0b261b" roughness={0.65} metalness={0.3} />
      </RoundedBox>
      <gridHelper args={[7, 14, '#1d523a', '#133a29']} position={[0, 0.01, 0]} />

      {/* Minimal monochrome architectural massing */}
      {[
        [-1.8, 0.35, -1.1, 0.55, 0.7, 0.5],
        [-0.4, 0.5, -1.25, 0.65, 1.0, 0.55],
        [1.15, 0.28, -1.1, 0.55, 0.56, 0.5],
        [1.95, 0.42, 0.95, 0.5, 0.84, 0.5],
        [-0.85, 0.22, 1.0, 0.65, 0.44, 0.5],
      ].map(([x, y, z, w, h, d], i) => (
        <RoundedBox key={i} args={[w, h, d]} radius={0.04} position={[x, y, z]}>
          <meshStandardMaterial color="#143a2a" roughness={0.55} metalness={0.35} />
        </RoundedBox>
      ))}

      {/* Glowing lime delivery trajectory */}
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={0.85} roughness={0.2} />
      </mesh>

      {/* Store Origin Beacon */}
      <RoundedBox args={[0.42, 0.36, 0.42]} radius={0.04} position={[-2.6, 0.18, 0.5]}>
        <meshStandardMaterial color="#123C2A" roughness={0.3} metalness={0.5} />
      </RoundedBox>
      <mesh position={[-2.6, 0.52, 0.5]}>
        <sphereGeometry args={[0.11, 20, 20]} />
        <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={1.6} />
      </mesh>

      {/* Destination Beacon */}
      <RoundedBox args={[0.38, 0.3, 0.38]} radius={0.04} position={[2.5, 0.15, -0.45]}>
        <meshStandardMaterial color="#F4F6F1" roughness={0.4} />
      </RoundedBox>
      <mesh position={[2.5, 0.46, -0.45]}>
        <sphereGeometry args={[0.1, 20, 20]} />
        <meshStandardMaterial color="#FFFFFF" emissive="#A8E64C" emissiveIntensity={1.2} />
      </mesh>

      {/* Moving fleet vehicle beacon */}
      <mesh ref={markerRef}>
        <sphereGeometry args={[0.14, 24, 24]} />
        <meshStandardMaterial color="#A8E64C" emissive="#A8E64C" emissiveIntensity={2.0} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function LandingDelivery3D() {
  const reduced = useReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);
  if (!webgl || reduced) return <ScooterEditorialFallback />;
  return (
    <SceneBoundary fallback={<ScooterEditorialFallback />}>
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 3.1, 4.9], fov: 38 }}>
        <color attach="background" args={['#09251A']} />
        <ambientLight intensity={0.45} />
        <pointLight position={[0, 4, 2]} intensity={1.5} color="#A8E64C" />
        <LandingRouteScene />
      </Canvas>
    </SceneBoundary>
  );
}

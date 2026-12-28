import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const ORB_CSS = `
@keyframes gd-orb-spin-a {
  0%   { transform: rotateX(68deg) rotateY(18deg) rotateZ(0deg); }
  100% { transform: rotateX(68deg) rotateY(18deg) rotateZ(360deg); }
}
@keyframes gd-orb-spin-b {
  0%   { transform: rotateX(62deg) rotateY(-42deg) rotateZ(0deg); }
  100% { transform: rotateX(62deg) rotateY(-42deg) rotateZ(-360deg); }
}
@keyframes gd-orb-spin-c {
  0%   { transform: rotateX(34deg) rotateY(64deg) rotateZ(0deg); }
  100% { transform: rotateX(34deg) rotateY(64deg) rotateZ(360deg); }
}
@keyframes gd-orb-breathe {
  0%, 100% { transform: scale(1); filter: brightness(1); }
  50%      { transform: scale(1.07); filter: brightness(1.18); }
}
@keyframes gd-spark-twinkle {
  0%, 100% { opacity: 0.25; transform: scale(0.7); }
  50%      { opacity: 1; transform: scale(1.25); }
}
@media (prefers-reduced-motion: reduce) {
  .gd-orb-ring-a, .gd-orb-ring-b, .gd-orb-ring-c, .gd-orb-core, .gd-orb-spark {
    animation: none !important;
  }
}
`;

/**
 * Lightweight, always-running 3D CSS swirling energy orb icon (inspired by luminous neural rings).
 * Zero WebGL overhead — safe for mobile bottom nav, desktop nav, and headers at 60fps.
 */
export function AIOrbMini({ size = 28, active = false }: { size?: number; active?: boolean }) {
  const ringBorder = Math.max(1.5, Math.round(size * 0.085));
  return (
    <span
      className="relative inline-flex items-center justify-center rounded-full shrink-0 overflow-hidden"
      style={{
        width: size,
        height: size,
        background: 'radial-gradient(circle at 38% 35%, #1e1b4b 0%, #070514 68%, #02010a 100%)',
        boxShadow: active
          ? '0 0 18px rgba(139,92,246,0.85), 0 0 8px rgba(59,130,246,0.75), inset 0 0 8px rgba(168,85,247,0.45)'
          : '0 0 12px rgba(99,102,241,0.55), 0 2px 6px rgba(9,37,26,0.35)',
        perspective: `${size * 3.2}px`,
      }}
      aria-hidden="true"
    >
      <style>{ORB_CSS}</style>
      <span
        className="relative w-full h-full flex items-center justify-center gd-orb-core"
        style={{
          transformStyle: 'preserve-3d',
          animation: 'gd-orb-breathe 2.6s ease-in-out infinite',
        }}
      >
        {/* Outer electric blue/violet energy ring */}
        <span
          className="gd-orb-ring-a absolute rounded-full"
          style={{
            width: '86%',
            height: '86%',
            border: `${ringBorder}px solid transparent`,
            borderTopColor: '#c084fc',
            borderRightColor: '#60a5fa',
            borderBottomColor: '#6366f1',
            filter: 'drop-shadow(0 0 3px #8b5cf6)',
            animation: 'gd-orb-spin-a 2.9s linear infinite',
          }}
        />
        {/* Mid violet/pink ribbon */}
        <span
          className="gd-orb-ring-b absolute rounded-full"
          style={{
            width: '82%',
            height: '82%',
            border: `${ringBorder}px solid transparent`,
            borderTopColor: '#e879f9',
            borderLeftColor: '#3b82f6',
            borderBottomColor: '#a855f7',
            filter: 'drop-shadow(0 0 2px #c084fc)',
            animation: 'gd-orb-spin-b 3.4s linear infinite',
          }}
        />
        {/* Warm golden-amber accent ribbon */}
        <span
          className="gd-orb-ring-c absolute rounded-full"
          style={{
            width: '78%',
            height: '78%',
            border: `${Math.max(1.2, ringBorder * 0.85)}px solid transparent`,
            borderTopColor: '#ffb84d',
            borderRightColor: '#f472b6',
            opacity: 0.9,
            animation: 'gd-orb-spin-c 4.1s linear infinite',
          }}
        />
        {/* Tiny inner golden sparkles */}
        <span
          className="gd-orb-spark absolute rounded-full bg-[#ffd68a]"
          style={{ width: 2.5, height: 2.5, top: '58%', left: '34%', animation: 'gd-spark-twinkle 1.6s ease-in-out infinite' }}
        />
        <span
          className="gd-orb-spark absolute rounded-full bg-[#A8E64C]"
          style={{ width: 2, height: 2, top: '34%', left: '62%', animation: 'gd-spark-twinkle 2.1s ease-in-out 0.4s infinite' }}
        />
      </span>
    </span>
  );
}

// ==================== FULL THREE.JS 3D SWIRLING AI ENERGY ORB ====================
function EnergyRing({
  radius,
  tube,
  color,
  rotX,
  rotY,
  speedX,
  speedY,
  speedZ,
  multiplier,
}: {
  radius: number;
  tube: number;
  color: string;
  rotX: number;
  rotY: number;
  speedX: number;
  speedY: number;
  speedZ: number;
  multiplier: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.x += delta * speedX * multiplier;
    ref.current.rotation.y += delta * speedY * multiplier;
    ref.current.rotation.z += delta * speedZ * multiplier;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.2 * multiplier + rotX) * 0.04;
    ref.current.scale.set(pulse, pulse * 0.97, pulse);
  });

  return (
    <mesh ref={ref} rotation={[rotX, rotY, 0]}>
      <torusGeometry args={[radius, tube, 20, 96]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.78}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

function SparkleParticles({ multiplier }: { multiplier: number }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, colors } = useMemo(() => {
    const count = 64;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffd68a'),
      new THREE.Color('#a8e64c'),
      new THREE.Color('#c084fc'),
      new THREE.Color('#60a5fa'),
    ];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.72 + Math.random() * 0.58;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.86;
      pos[i * 3 + 2] = r * Math.cos(phi);
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * 0.35 * multiplier;
    ref.current.rotation.x += delta * 0.12 * multiplier;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.07}
        vertexColors
        transparent
        opacity={0.95}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

function OrbScene({ state }: { state: 'idle' | 'listening' | 'thinking' }) {
  const multiplier = state === 'listening' ? 2.2 : state === 'thinking' ? 1.85 : 1.0;
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  useFrame((clockState) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(clockState.clock.elapsedTime * 0.35) * 0.25;
      groupRef.current.position.y = Math.sin(clockState.clock.elapsedTime * 1.4) * 0.06;
    }
    if (coreRef.current) {
      const s = 1 + Math.sin(clockState.clock.elapsedTime * 2.8 * multiplier) * 0.08;
      coreRef.current.scale.set(s, s, s);
    }
  });

  return (
    <group ref={groupRef}>
      {/* Deep inner cosmic core halo */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.78, 32, 32]} />
        <meshBasicMaterial
          color={state === 'listening' ? '#38bdf8' : state === 'thinking' ? '#c084fc' : '#2563eb'}
          transparent
          opacity={0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Luminous swirling iridescent energy rings */}
      <EnergyRing radius={1.08} tube={0.038} color="#4f7cff" rotX={1.15} rotY={0.25} speedX={0.22} speedY={0.45} speedZ={0.55} multiplier={multiplier} />
      <EnergyRing radius={1.05} tube={0.032} color="#a855f7" rotX={0.78} rotY={-0.65} speedX={-0.38} speedY={0.32} speedZ={-0.48} multiplier={multiplier} />
      <EnergyRing radius={1.11} tube={0.024} color="#e879f9" rotX={1.5} rotY={0.9} speedX={0.42} speedY={-0.28} speedZ={0.36} multiplier={multiplier} />
      <EnergyRing radius={1.02} tube={0.02} color="#ffb84d" rotX={0.42} rotY={1.18} speedX={-0.26} speedY={0.52} speedZ={0.28} multiplier={multiplier} />
      <EnergyRing radius={0.97} tube={0.016} color="#a8e64c" rotX={-0.55} rotY={0.4} speedX={0.3} speedY={-0.4} speedZ={-0.25} multiplier={multiplier} />

      {/* Floating golden/lime/violet sparkle dust */}
      <SparkleParticles multiplier={multiplier} />
    </group>
  );
}

export function AIOrbStage({
  state = 'idle',
  className = 'h-32 w-32 sm:h-36 sm:w-36',
  onClick,
}: {
  state?: 'idle' | 'listening' | 'thinking';
  className?: string;
  onClick?: () => void;
}) {
  const prefersReduced = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="GrocDash AI Assistant Orb — tap to speak"
      className={`relative rounded-full overflow-hidden shrink-0 cursor-pointer focus:outline-none ${className}`}
      style={{
        background: 'radial-gradient(circle at 50% 50%, #121036 0%, #05040f 65%, #020108 100%)',
        boxShadow:
          state === 'listening'
            ? '0 0 38px rgba(56,189,248,0.65), 0 0 20px rgba(168,85,247,0.55)'
            : state === 'thinking'
            ? '0 0 34px rgba(192,132,252,0.65), 0 0 18px rgba(168,230,76,0.4)'
            : '0 0 26px rgba(99,102,241,0.45)',
      }}
    >
      {prefersReduced ? (
        <div className="h-full w-full flex items-center justify-center">
          <AIOrbMini size={86} active />
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="h-full w-full flex items-center justify-center">
              <AIOrbMini size={84} active />
            </div>
          }
        >
          <Canvas camera={{ position: [0, 0, 3.1], fov: 46 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
            <OrbScene state={state} />
          </Canvas>
        </Suspense>
      )}
    </button>
  );
}

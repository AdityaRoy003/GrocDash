import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, OrbitControls, ContactShadows, RoundedBox, Environment, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { MascotFallback, type MascotMood } from './MascotFallback';
export { MascotFallback, type MascotMood };

function detectWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

function usePrefersReducedMotion(): boolean {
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

/** Pauses WebGL frameloop updates when scene is scrolled out of view. */
function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);
  return inView;
}

class CanvasErrorBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/** Gentle mouse-pointer camera parallax inside Hero Scene (does not fight OrbitControls). */
function ParallaxRig({ children, active = true }: { children: React.ReactNode; active?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const { pointer } = useThree();
  useFrame((_, delta) => {
    if (!group.current || !active) return;
    const tx = pointer.x * 0.16;
    const ty = pointer.y * 0.09;
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, tx, Math.min(1, delta * 3.5));
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -ty, Math.min(1, delta * 3.5));
  });
  return <group ref={group}>{children}</group>;
}

// =====================================================================
// 1. GROCDASH 3D MASCOT (Anthropomorphic smiling green grocery basket
//    with yellow/amber arms, little feet, blinking eyes & overflowing bag!)
// =====================================================================

function MascotCharacterMesh({
  scale = 1,
  mood = 'idle',
  animate = true,
}: {
  scale?: number;
  mood?: MascotMood;
  animate?: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Mesh>(null);
  const rightFootRef = useRef<THREE.Mesh>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const confettiRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!animate) return;
    const t = state.clock.getElapsedTime();

    if (rootRef.current) {
      if (mood === 'celebrate') {
        rootRef.current.position.y = Math.abs(Math.sin(t * 4.2)) * 0.34;
        rootRef.current.rotation.y = Math.sin(t * 2.1) * 0.32;
        rootRef.current.rotation.z = Math.sin(t * 4.2) * 0.07;
      } else if (mood === 'loading') {
        rootRef.current.position.y = Math.abs(Math.sin(t * 5.2)) * 0.16;
        rootRef.current.rotation.y = Math.sin(t * 1.4) * 0.24;
        rootRef.current.rotation.z = Math.sin(t * 2.6) * 0.06;
      } else if (mood === 'empty') {
        rootRef.current.position.y = Math.sin(t * 1.8) * 0.08;
        rootRef.current.rotation.y = Math.sin(t * 0.8) * 0.22;
        rootRef.current.rotation.z = Math.sin(t * 1.1) * 0.08;
      } else {
        rootRef.current.position.y = Math.sin(t * 2.0) * 0.09;
        rootRef.current.rotation.y = Math.sin(t * 0.75) * 0.22;
        rootRef.current.rotation.z = Math.sin(t * 1.0) * 0.03;
      }
    }

    // Expressive yellow/amber waving arm
    if (leftArmRef.current) {
      if (mood === 'celebrate') {
        leftArmRef.current.rotation.z = 1.9 + Math.sin(t * 9) * 0.25;
      } else if (mood === 'empty') {
        leftArmRef.current.rotation.z = 0.75 + Math.sin(t * 2.4) * 0.15;
      } else {
        leftArmRef.current.rotation.z = 1.25 + Math.sin(t * 3.8) * 0.32;
      }
    }

    // Right arm gently holds the overflowing mini grocery tote
    if (rightArmRef.current) {
      rightArmRef.current.rotation.z = mood === 'celebrate' ? -0.35 + Math.sin(t * 8) * 0.16 : -0.1 + Math.sin(t * 2.2) * 0.06;
    }

    // Walk / bounce feet
    if (leftFootRef.current && rightFootRef.current) {
      const speed = mood === 'loading' ? 6.5 : mood === 'celebrate' ? 8 : 2;
      const amp = mood === 'loading' ? 0.14 : mood === 'celebrate' ? 0.12 : 0.02;
      leftFootRef.current.position.y = -0.78 + Math.max(0, Math.sin(t * speed)) * amp;
      rightFootRef.current.position.y = -0.78 + Math.max(0, -Math.sin(t * speed)) * amp;
    }

    // Periodic natural eye blink
    const blinkPhase = t % 4.2;
    const scaleY = blinkPhase > 4.02 && blinkPhase < 4.16 ? 0.14 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = scaleY;
      rightEyeRef.current.scale.y = scaleY;
    }

    // Celebration orbiting confetti stars
    if (confettiRef.current) {
      confettiRef.current.rotation.y = t * 1.1;
    }
  });

  const confettiColors = ['#FFB84D', '#A8E64C', '#E03E36', '#FFFFFF', '#FF8C24'];

  return (
    <group ref={rootRef} scale={scale}>
      {/* Wide adorable rounded Forest-Green basket outer shell */}
      <RoundedBox args={[1.92, 1.24, 1.04]} radius={0.34} smoothness={5} castShadow receiveShadow>
        <meshStandardMaterial color="#123C2A" roughness={0.34} metalness={0.08} />
      </RoundedBox>

      {/* Vibrant Lime-Green expressive inner body face */}
      <RoundedBox args={[1.64, 0.98, 0.24]} radius={0.26} smoothness={5} position={[0, 0.0, 0.44]}>
        <meshStandardMaterial color="#A8E64C" roughness={0.28} metalness={0.04} />
      </RoundedBox>

      {/* Basket top rim & slats */}
      <RoundedBox args={[2.0, 0.16, 1.1]} radius={0.07} smoothness={3} position={[0, 0.57, 0]}>
        <meshStandardMaterial color="#195038" roughness={0.38} />
      </RoundedBox>
      {[-0.54, -0.18, 0.18, 0.54].map((x) => (
        <RoundedBox key={x} args={[0.14, 0.18, 0.06]} radius={0.03} position={[x, -0.32, 0.545]}>
          <meshStandardMaterial color="#123C2A" roughness={0.4} transparent opacity={0.18} />
        </RoundedBox>
      ))}

      {/* Curved basket handle arch */}
      <mesh position={[0, 0.62, 0.08]}>
        <torusGeometry args={[0.62, 0.08, 16, 36, Math.PI]} />
        <meshStandardMaterial color="#123C2A" roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.62, 0.08]}>
        <torusGeometry args={[0.62, 0.042, 12, 36, Math.PI]} />
        <meshStandardMaterial color="#A8E64C" roughness={0.3} />
      </mesh>

      {/* Peeking fresh fruits/veggies inside basket */}
      <mesh position={[-0.38, 0.72, -0.06]} castShadow>
        <sphereGeometry args={[0.26, 20, 20]} />
        <meshStandardMaterial color="#E03E36" roughness={0.28} />
      </mesh>
      <mesh position={[0.04, 0.76, -0.08]} castShadow>
        <sphereGeometry args={[0.28, 20, 20]} />
        <meshStandardMaterial color="#FF9F29" roughness={0.34} />
      </mesh>
      <mesh position={[0.42, 0.73, -0.05]} castShadow>
        <sphereGeometry args={[0.25, 20, 20]} />
        <meshStandardMaterial color="#58B341" roughness={0.42} />
      </mesh>

      {/* Blinking expressive eyes */}
      <mesh ref={leftEyeRef} position={[-0.34, 0.12, 0.57]}>
        <sphereGeometry args={[0.125, 24, 24]} />
        <meshStandardMaterial color="#123C2A" roughness={0.18} />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.34, 0.12, 0.57]}>
        <sphereGeometry args={[0.125, 24, 24]} />
        <meshStandardMaterial color="#123C2A" roughness={0.18} />
      </mesh>
      <mesh position={[-0.3, 0.17, 0.675]}>
        <sphereGeometry args={[0.042, 12, 12]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh position={[0.38, 0.17, 0.675]}>
        <sphereGeometry args={[0.042, 12, 12]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>

      {/* Rosy amber cheek blushes */}
      <mesh position={[-0.58, -0.03, 0.56]} rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 0.75, 1]}>
        <cylinderGeometry args={[0.08, 0.08, 0.02, 16]} />
        <meshStandardMaterial color="#FFB84D" roughness={0.5} />
      </mesh>
      <mesh position={[0.58, -0.03, 0.56]} rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 0.75, 1]}>
        <cylinderGeometry args={[0.08, 0.08, 0.02, 16]} />
        <meshStandardMaterial color="#FFB84D" roughness={0.5} />
      </mesh>

      {/* Joyful smile (changes with mood) */}
      {mood === 'empty' ? (
        <mesh position={[0, -0.14, 0.57]}>
          <torusGeometry args={[0.14, 0.034, 12, 24, Math.PI]} />
          <meshStandardMaterial color="#123C2A" roughness={0.28} />
        </mesh>
      ) : (
        <mesh position={[0, -0.06, 0.57]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[mood === 'celebrate' ? 0.25 : 0.21, 0.04, 12, 28, Math.PI]} />
          <meshStandardMaterial color="#123C2A" roughness={0.28} />
        </mesh>
      )}

      {/* Left expressive yellow/amber waving arm */}
      <group ref={leftArmRef} position={[-0.94, 0.02, 0.08]}>
        <mesh position={[0, -0.26, 0]} castShadow>
          <capsuleGeometry args={[0.09, 0.44, 10, 18]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.32} />
        </mesh>
        <mesh position={[0, -0.52, 0]}>
          <sphereGeometry args={[0.125, 18, 18]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.3} />
        </mesh>
      </group>

      {/* Right yellow/amber arm carrying a mini overflowing grocery tote bag! */}
      <group ref={rightArmRef} position={[0.96, 0.02, 0.1]}>
        <mesh position={[0.14, -0.18, 0]} rotation={[0, 0, 0.6]} castShadow>
          <capsuleGeometry args={[0.09, 0.34, 10, 18]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.32} />
        </mesh>
        <mesh position={[0.3, -0.32, 0]}>
          <sphereGeometry args={[0.11, 16, 16]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.3} />
        </mesh>
        {/* Carried tote bag brimming with orange/yellow snacks & fruits */}
        <group position={[0.42, -0.58, 0.08]} rotation={[0, -0.22, -0.08]}>
          <RoundedBox args={[0.56, 0.56, 0.36]} radius={0.1} smoothness={3} castShadow>
            <meshStandardMaterial color="#FFE2A8" roughness={0.48} />
          </RoundedBox>
          <RoundedBox args={[0.32, 0.16, 0.04]} radius={0.05} position={[0, -0.02, 0.19]}>
            <meshStandardMaterial color="#123C2A" roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, -0.02, 0.215]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshStandardMaterial color="#A8E64C" />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <torusGeometry args={[0.16, 0.032, 10, 24, Math.PI]} />
            <meshStandardMaterial color="#123C2A" roughness={0.4} />
          </mesh>
          {/* Orange & snack box peeking out of tote */}
          <mesh position={[-0.12, 0.32, 0]} castShadow>
            <sphereGeometry args={[0.145, 16, 16]} />
            <meshStandardMaterial color="#FF8C24" roughness={0.32} />
          </mesh>
          <RoundedBox args={[0.2, 0.26, 0.14]} radius={0.03} position={[0.12, 0.38, -0.02]} rotation={[0, 0, -0.2]}>
            <meshStandardMaterial color="#FFB84D" roughness={0.3} />
          </RoundedBox>
          <mesh position={[0.02, 0.38, 0.08]}>
            <sphereGeometry args={[0.11, 14, 14]} />
            <meshStandardMaterial color="#E03E36" roughness={0.28} />
          </mesh>
        </group>
      </group>

      {/* Little amber feet */}
      <mesh ref={leftFootRef} position={[-0.4, -0.78, 0.08]} rotation={[Math.PI / 2, 0, 0]} scale={[1.15, 1.35, 0.8]} castShadow>
        <capsuleGeometry args={[0.13, 0.16, 8, 16]} />
        <meshStandardMaterial color="#FFB84D" roughness={0.35} />
      </mesh>
      <mesh ref={rightFootRef} position={[0.4, -0.78, 0.08]} rotation={[Math.PI / 2, 0, 0]} scale={[1.15, 1.35, 0.8]} castShadow>
        <capsuleGeometry args={[0.13, 0.16, 8, 16]} />
        <meshStandardMaterial color="#FFB84D" roughness={0.35} />
      </mesh>

      {/* Floating golden lightning badge */}
      <mesh position={[0.92, 0.96, 0.2]}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial color="#FFB84D" emissive="#FFB84D" emissiveIntensity={0.35} roughness={0.2} />
      </mesh>

      {/* Celebration orbiting confetti */}
      {mood === 'celebrate' && (
        <group ref={confettiRef}>
          {Array.from({ length: 10 }).map((_, idx) => {
            const angle = (idx / 10) * Math.PI * 2;
            const r = 1.55;
            const y = 0.2 + (idx % 3) * 0.45;
            return (
              <mesh key={idx} position={[Math.cos(angle) * r, y, Math.sin(angle) * r]} rotation={[idx, idx * 0.7, 0]}>
                <octahedronGeometry args={[0.09, 0]} />
                <meshStandardMaterial color={confettiColors[idx % confettiColors.length]} roughness={0.25} />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
}

// =====================================================================
// 2. RICH PROCEDURAL 3D FRUITS, VEGETABLES, BASKET & PACKAGED PRODUCTS
// =====================================================================

function MiniFruit({ type }: { type: 'apple' | 'orange' | 'avocado' | 'tomato' | 'carrot' | 'broccoli' | 'banana' | 'milk' | 'juice' }) {
  if (type === 'apple') {
    return (
      <group>
        <mesh castShadow>
          <sphereGeometry args={[0.36, 24, 24]} />
          <meshStandardMaterial color="#E03E36" roughness={0.26} />
        </mesh>
        <mesh position={[0, 0.36, 0]} rotation={[0, 0, -0.18]}>
          <cylinderGeometry args={[0.025, 0.035, 0.16, 10]} />
          <meshStandardMaterial color="#5C3A21" roughness={0.8} />
        </mesh>
        <mesh position={[0.11, 0.38, 0]} rotation={[0, 0, -0.5]} scale={[1.4, 0.35, 0.7]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial color="#4C9F38" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  if (type === 'orange') {
    return (
      <group>
        <mesh castShadow>
          <sphereGeometry args={[0.34, 24, 24]} />
          <meshStandardMaterial color="#FF9518" roughness={0.52} />
        </mesh>
        <mesh position={[0.06, 0.34, 0]} rotation={[0, 0, -0.45]} scale={[1.3, 0.3, 0.7]}>
          <sphereGeometry args={[0.11, 12, 12]} />
          <meshStandardMaterial color="#3B8C2E" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  if (type === 'avocado') {
    return (
      <group>
        <mesh scale={[0.85, 1.15, 0.8]} castShadow>
          <sphereGeometry args={[0.32, 24, 24]} />
          <meshStandardMaterial color="#2D572C" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0, 0.23]} scale={[0.7, 0.94, 0.2]}>
          <sphereGeometry args={[0.29, 20, 20]} />
          <meshStandardMaterial color="#C0E576" roughness={0.48} />
        </mesh>
        <mesh position={[0, -0.09, 0.28]}>
          <sphereGeometry args={[0.125, 18, 18]} />
          <meshStandardMaterial color="#7C4D2B" roughness={0.28} />
        </mesh>
      </group>
    );
  }
  if (type === 'tomato') {
    return (
      <group>
        <mesh scale={[1.08, 0.9, 1.08]} castShadow>
          <sphereGeometry args={[0.3, 22, 22]} />
          <meshStandardMaterial color="#EE3B2B" roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <coneGeometry args={[0.12, 0.08, 5]} />
          <meshStandardMaterial color="#3B8C2E" roughness={0.5} />
        </mesh>
      </group>
    );
  }
  if (type === 'carrot') {
    return (
      <group rotation={[0.2, 0.3, -0.5]}>
        <mesh castShadow>
          <coneGeometry args={[0.16, 0.72, 18]} />
          <meshStandardMaterial color="#F2721C" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.42, 0]} rotation={[0, 0, 0.25]}>
          <coneGeometry args={[0.11, 0.28, 8]} />
          <meshStandardMaterial color="#4C9F38" roughness={0.6} />
        </mesh>
      </group>
    );
  }
  if (type === 'broccoli') {
    return (
      <group>
        <mesh position={[0, -0.18, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.12, 0.34, 14]} />
          <meshStandardMaterial color="#7AB84E" roughness={0.65} />
        </mesh>
        {[
          [0, 0.08, 0, 0.2],
          [-0.14, 0.02, 0.06, 0.15],
          [0.14, 0.03, -0.04, 0.15],
          [0, 0.04, -0.14, 0.14],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} castShadow>
            <sphereGeometry args={[r, 14, 14]} />
            <meshStandardMaterial color="#2C6E2E" roughness={0.78} />
          </mesh>
        ))}
      </group>
    );
  }
  if (type === 'banana') {
    return (
      <mesh rotation={[0.2, 0.3, 0.7]} castShadow>
        <torusGeometry args={[0.38, 0.095, 14, 24, Math.PI * 0.78]} />
        <meshStandardMaterial color="#F8D23B" roughness={0.35} />
      </mesh>
    );
  }
  // milk / juice carton
  const isJuice = type === 'juice';
  return (
    <group>
      <RoundedBox args={[0.42, 0.72, 0.32]} radius={0.04} castShadow>
        <meshStandardMaterial color={isJuice ? '#FFB84D' : '#FFFFFF'} roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.435, 0.28, 0.335]} radius={0.02} position={[0, 0.0, 0]}>
        <meshStandardMaterial color={isJuice ? '#E65100' : '#123C2A'} roughness={0.38} />
      </RoundedBox>
      <mesh position={[0.08, 0.4, 0.05]}>
        <cylinderGeometry args={[0.07, 0.07, 0.08, 16]} />
        <meshStandardMaterial color="#A8E64C" roughness={0.28} />
      </mesh>
    </group>
  );
}

/** Interactive 3D Product Showcase for featured catalogue items. */
function ProductGeometry({ type = 'milk', spin = true }: { type?: string; spin?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current && spin) ref.current.rotation.y += delta * 0.65;
  });

  if (type === 'apple') {
    return (
      <group ref={ref} scale={2.1}>
        <MiniFruit type="apple" />
      </group>
    );
  }
  if (type === 'avocado') {
    return (
      <group ref={ref} scale={2.25}>
        <MiniFruit type="avocado" />
      </group>
    );
  }
  if (type === 'juice' || type === 'milk') {
    return (
      <group ref={ref} scale={2.3}>
        <MiniFruit type={type} />
      </group>
    );
  }
  if (type === 'coffee') {
    return (
      <group ref={ref}>
        <mesh castShadow>
          <cylinderGeometry args={[0.62, 0.62, 1.45, 32]} />
          <meshStandardMaterial color="#3E2723" roughness={0.25} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <cylinderGeometry args={[0.58, 0.64, 0.25, 32]} />
          <meshStandardMaterial color="#D4A017" roughness={0.28} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.635, 0.635, 0.6, 32]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  return (
    <group ref={ref}>
      <RoundedBox args={[1.25, 1.7, 0.45]} radius={0.18} smoothness={4} castShadow>
        <meshStandardMaterial color="#FFB84D" roughness={0.22} metalness={0.25} />
      </RoundedBox>
      <mesh position={[0, 0.15, 0.23]}>
        <circleGeometry args={[0.38, 28]} />
        <meshStandardMaterial color="#E03E36" roughness={0.3} />
      </mesh>
    </group>
  );
}

/** 2. Interactive 3D Homepage Hero Scene (lazy-loaded, pauses off-screen & reduced motion). */
export function HeroGroceryScene({ className = 'h-[360px] md:h-[440px] w-full' }: { className?: string }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapperRef);
  const reduced = usePrefersReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);

  if (!webgl || reduced) {
    return (
      <div className={`${className} flex items-center justify-center`}>
        <MascotFallback size="lg" mood="idle" />
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className={className}>
      <CanvasErrorBoundary fallback={<MascotFallback size="lg" mood="idle" />}>
        <Canvas
          shadows
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: [0, 0.45, 5.6], fov: 40 }}
          dpr={[1, 1.75]}
        >
          <ambientLight intensity={0.72} />
          <directionalLight position={[5, 8, 5]} intensity={1.25} castShadow shadow-mapSize={[512, 512]} />
          <pointLight position={[-4, 2, 3]} intensity={0.65} color="#A8E64C" />
          <pointLight position={[4, -1, 2]} intensity={0.45} color="#FFB84D" />
          <Suspense fallback={null}>
            <Environment preset="city" />
            <Sparkles count={24} scale={[5.6, 3.8, 3]} size={2.2} speed={0.35} color="#A8E64C" opacity={0.65} />
            <ParallaxRig active={inView}>
              {/* Centerpiece: GrocDash 3D Mascot */}
              <Float speed={1.9} rotationIntensity={0.14} floatIntensity={0.35}>
                <MascotCharacterMesh scale={0.96} mood="idle" />
              </Float>

              {/* Floating colorful 3D fruits, veggies & packaged groceries */}
              <Float speed={2.5} rotationIntensity={0.45} floatIntensity={0.75}>
                <group position={[-2.25, 0.92, -0.25]}>
                  <MiniFruit type="apple" />
                </group>
              </Float>
              <Float speed={2.2} rotationIntensity={0.5} floatIntensity={0.8}>
                <group position={[2.22, 1.0, -0.35]}>
                  <MiniFruit type="avocado" />
                </group>
              </Float>
              <Float speed={2.0} rotationIntensity={0.4} floatIntensity={0.65}>
                <group position={[-1.95, -0.92, 0.4]}>
                  <MiniFruit type="milk" />
                </group>
              </Float>
              <Float speed={2.3} rotationIntensity={0.45} floatIntensity={0.7}>
                <group position={[2.15, -0.82, 0.35]}>
                  <MiniFruit type="juice" />
                </group>
              </Float>
              <Float speed={2.7} rotationIntensity={0.6} floatIntensity={0.65}>
                <group position={[-1.25, 1.48, -0.85]} scale={0.82}>
                  <MiniFruit type="orange" />
                </group>
              </Float>
              <Float speed={2.1} rotationIntensity={0.5} floatIntensity={0.6}>
                <group position={[1.15, 1.45, -0.95]} scale={0.9}>
                  <MiniFruit type="carrot" />
                </group>
              </Float>
              <Float speed={2.4} rotationIntensity={0.45} floatIntensity={0.6}>
                <group position={[-2.62, -0.02, -0.75]} scale={0.95}>
                  <MiniFruit type="broccoli" />
                </group>
              </Float>
              <Float speed={2.25} rotationIntensity={0.55} floatIntensity={0.65}>
                <group position={[2.68, 0.08, -0.75]} scale={0.85}>
                  <MiniFruit type="banana" />
                </group>
              </Float>
              <Float speed={2.6} rotationIntensity={0.5} floatIntensity={0.55}>
                <group position={[1.45, -1.35, -0.45]} scale={0.85}>
                  <MiniFruit type="tomato" />
                </group>
              </Float>
            </ParallaxRig>
            <ContactShadows position={[0, -1.42, 0]} opacity={0.34} scale={8} blur={2.4} far={4} color="#123C2A" />
          </Suspense>
          <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 1.85} minPolarAngle={Math.PI / 2.7} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

/** Consistent 3D Mascot widget used across Empty Cart, Order Success, Promo Banners & Loading. */
export function GrocDashMascot3D({
  className = 'h-52 w-52 mx-auto',
  mood = 'idle',
}: {
  className?: string;
  mood?: MascotMood;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapperRef);
  const reduced = usePrefersReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);

  if (!webgl || reduced) return <MascotFallback className={className} size="md" mood={mood} />;

  return (
    <div ref={wrapperRef} className={className}>
      <CanvasErrorBoundary fallback={<MascotFallback className={className} mood={mood} />}>
        <Canvas frameloop={inView ? 'always' : 'demand'} camera={{ position: [0, 0.25, 4.35], fov: 40 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.82} />
          <directionalLight position={[4, 6, 5]} intensity={1.15} />
          <pointLight position={[-3, 1, 2]} intensity={0.45} color="#A8E64C" />
          <Suspense fallback={null}>
            <MascotCharacterMesh scale={0.9} mood={mood} />
            <ContactShadows position={[0, -1.05, 0]} opacity={0.26} scale={5} blur={2.2} color="#123C2A" />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

/** Interactive 3D Product Showcase for featured products only. */
export function Product3DShowcase({
  type = 'milk',
  className = 'h-72 w-full',
}: {
  type?: string;
  className?: string;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapperRef);
  const reduced = usePrefersReducedMotion();
  const webgl = useMemo(() => detectWebGL(), []);

  if (!webgl || reduced) {
    return (
      <div className={`${className} rounded-2xl bg-[#F4F6F1] flex items-center justify-center`}>
        <MascotFallback size="sm" />
      </div>
    );
  }
  return (
    <div ref={wrapperRef} className={`${className} rounded-2xl overflow-hidden bg-gradient-to-br from-[#F4F6F1] to-[#E2F1D2]`}>
      <CanvasErrorBoundary fallback={<MascotFallback size="sm" />}>
        <Canvas frameloop={inView ? 'always' : 'demand'} camera={{ position: [0, 0.5, 4.2], fov: 40 }} shadows dpr={[1, 1.75]}>
          <ambientLight intensity={0.85} />
          <directionalLight position={[5, 8, 6]} intensity={1.15} castShadow />
          <pointLight position={[-4, 1, -2]} intensity={0.4} color="#A8E64C" />
          <Suspense fallback={null}>
            <Environment preset="city" />
            <ProductGeometry type={type} />
            <ContactShadows position={[0, -1.25, 0]} opacity={0.28} scale={5} blur={2.4} />
          </Suspense>
          <OrbitControls enablePan={false} minDistance={2.5} maxDistance={6.5} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

// =====================================================================
// 3. MINIATURE 3D HYPERLOCAL DELIVERY TRACKING DIORAMA
//    With moving tangent-aligned EV scooter, dual-tone progress path,
//    dark store hub, customer home & neighborhood street details.
// =====================================================================

function LowPolyTree({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 0.32, 8]} />
        <meshStandardMaterial color="#6D4C41" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.44, 0]} castShadow>
        <coneGeometry args={[0.22, 0.48, 7]} />
        <meshStandardMaterial color="#2D6A4F" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <coneGeometry args={[0.16, 0.36, 7]} />
        <meshStandardMaterial color="#52B788" roughness={0.7} />
      </mesh>
    </group>
  );
}

function DeliveryScooter({ curve, progress }: { curve: THREE.QuadraticBezierCurve3; progress: number }) {
  const scooterRef = useRef<THREE.Group>(null);
  const wheelFRef = useRef<THREE.Mesh>(null);
  const wheelRRef = useRef<THREE.Mesh>(null);
  const smoothProgress = useRef(progress);

  useFrame((state, delta) => {
    smoothProgress.current = THREE.MathUtils.lerp(smoothProgress.current, progress, Math.min(1, delta * 2.5));
    const p = Math.max(0.03, Math.min(0.97, smoothProgress.current));
    if (scooterRef.current) {
      const pt = curve.getPoint(p);
      const tangent = curve.getTangent(p);
      const bob = progress < 1 && progress > 0.05 ? Math.sin(state.clock.getElapsedTime() * 10) * 0.015 : 0;
      scooterRef.current.position.set(pt.x, pt.y + 0.15 + bob, pt.z);
      scooterRef.current.rotation.y = Math.atan2(tangent.x, tangent.z);
    }
    if (wheelFRef.current && wheelRRef.current && progress < 1) {
      wheelFRef.current.rotation.x += delta * 12;
      wheelRRef.current.rotation.x += delta * 12;
    }
  });

  return (
    <group ref={scooterRef}>
      {/* Chassis */}
      <RoundedBox args={[0.26, 0.16, 0.62]} radius={0.05} position={[0, 0.08, 0]} castShadow>
        <meshStandardMaterial color="#123C2A" roughness={0.3} />
      </RoundedBox>
      {/* Lime front shield & handle */}
      <RoundedBox args={[0.24, 0.28, 0.1]} radius={0.04} position={[0, 0.22, 0.22]} rotation={[-0.25, 0, 0]}>
        <meshStandardMaterial color="#A8E64C" roughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.36, 0.18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 0.34, 10]} />
        <meshStandardMaterial color="#18251C" roughness={0.5} />
      </mesh>
      {/* Headlight glow */}
      <mesh position={[0, 0.24, 0.28]}>
        <sphereGeometry args={[0.05, 12, 12]} />
        <meshStandardMaterial color="#FFF3B0" emissive="#FFB84D" emissiveIntensity={1.6} />
      </mesh>
      {/* Rear insulated GrocDash delivery box */}
      <RoundedBox args={[0.3, 0.3, 0.3]} radius={0.05} position={[0, 0.3, -0.22]} castShadow>
        <meshStandardMaterial color="#A8E64C" roughness={0.28} />
      </RoundedBox>
      <RoundedBox args={[0.18, 0.1, 0.02]} radius={0.02} position={[0, 0.3, -0.375]}>
        <meshStandardMaterial color="#123C2A" />
      </RoundedBox>
      {/* Tiny rider torso & helmet */}
      <mesh position={[0, 0.32, 0.03]}>
        <capsuleGeometry args={[0.085, 0.14, 8, 12]} />
        <meshStandardMaterial color="#195038" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.5, 0.04]} castShadow>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshStandardMaterial color="#FFB84D" roughness={0.25} />
      </mesh>
      {/* Spinning wheels */}
      <mesh ref={wheelFRef} position={[0, 0.01, 0.22]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 16]} />
        <meshStandardMaterial color="#18251C" roughness={0.85} />
      </mesh>
      <mesh ref={wheelRRef} position={[0, 0.01, -0.22]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 16]} />
        <meshStandardMaterial color="#18251C" roughness={0.85} />
      </mesh>
    </group>
  );
}

function DeliveryCityScene({ progress }: { progress: number }) {
  const curve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.55, 0.02, 0.35),
        new THREE.Vector3(0, 0.02, -0.75),
        new THREE.Vector3(2.55, 0.02, 0.35)
      ),
    []
  );

  // Split curve cleanly into completed (lime) vs remaining (muted slate)
  const completedGeo = useMemo(() => {
    const pEnd = Math.max(0.05, Math.min(1, progress));
    const pts = Array.from({ length: 24 }, (_, i) => curve.getPoint((i / 23) * pEnd));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.065, 8, false);
  }, [curve, progress]);

  const fullRoadGeo = useMemo(() => new THREE.TubeGeometry(curve, 40, 0.24, 6, false), [curve]);

  const dashPositions = useMemo(
    () => Array.from({ length: 12 }, (_, i) => curve.getPoint((i + 0.5) / 12)),
    [curve]
  );

  const beaconRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!beaconRef.current) return;
    const s = 1 + Math.sin(state.clock.getElapsedTime() * 4.5) * 0.22;
    beaconRef.current.scale.set(s, s, s);
  });

  return (
    <group>
      {/* Green city island base */}
      <RoundedBox args={[7.4, 0.28, 3.6]} radius={0.14} position={[0, -0.14, 0]} receiveShadow>
        <meshStandardMaterial color="#DCECD1" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[7.4, 0.12, 3.6]} radius={0.04} position={[0, -0.32, 0]}>
        <meshStandardMaterial color="#BBD2AF" roughness={0.95} />
      </RoundedBox>

      {/* Roadway ribbon */}
      <mesh geometry={fullRoadGeo} position={[0, -0.04, 0]} scale={[1, 0.18, 1]}>
        <meshStandardMaterial color="#404D46" roughness={0.9} />
      </mesh>
      {dashPositions.map((pt, i) => (
        <mesh key={i} position={[pt.x, 0.025, pt.z]}>
          <boxGeometry args={[0.14, 0.015, 0.04]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      ))}

      {/* Completed active route progress tube (Lime Green) */}
      <mesh geometry={completedGeo} position={[0, 0.04, 0]}>
        <meshStandardMaterial color="#A8E64C" emissive="#58B341" emissiveIntensity={0.45} roughness={0.25} />
      </mesh>

      {/* Background miniature pastel buildings for hyperlocal neighborhood feel */}
      {[
        [-1.35, 0.42, -1.15, 0.65, 0.85, 0.55, '#F8F9F4'],
        [-0.5, 0.62, -1.3, 0.62, 1.24, 0.58, '#E9F2E4'],
        [0.45, 0.36, -1.25, 0.72, 0.72, 0.55, '#FFFFFF'],
        [1.4, 0.52, -1.15, 0.58, 1.04, 0.55, '#FFF3DF'],
      ].map(([x, y, z, w, h, d, c], idx) => (
        <RoundedBox key={idx} args={[w as number, h as number, d as number]} radius={0.05} position={[x as number, y as number, z as number]} castShadow>
          <meshStandardMaterial color={c as string} roughness={0.7} />
        </RoundedBox>
      ))}

      {/* Trees */}
      <LowPolyTree position={[-1.7, 0, 1.15]} />
      <LowPolyTree position={[-0.2, 0, 1.22]} />
      <LowPolyTree position={[1.1, 0, 1.18]} />
      <LowPolyTree position={[3.05, 0, -0.75]} />
      <LowPolyTree position={[-3.05, 0, -0.65]} />

      {/* GrocDash Dark Store Hub (Origin) */}
      <group position={[-2.65, 0, 0.45]}>
        <RoundedBox args={[0.92, 0.78, 0.82]} radius={0.07} position={[0, 0.39, 0]} castShadow>
          <meshStandardMaterial color="#123C2A" roughness={0.35} />
        </RoundedBox>
        {/* Lime store awning */}
        <RoundedBox args={[0.96, 0.14, 0.28]} radius={0.04} position={[0, 0.42, 0.48]} rotation={[0.3, 0, 0]}>
          <meshStandardMaterial color="#A8E64C" roughness={0.3} />
        </RoundedBox>
        {/* Roof sign */}
        <RoundedBox args={[0.64, 0.22, 0.16]} radius={0.04} position={[0, 0.88, 0]}>
          <meshStandardMaterial color="#A8E64C" emissive="#58B341" emissiveIntensity={0.25} />
        </RoundedBox>
      </group>

      {/* Customer Home (Destination) */}
      <group position={[2.65, 0, 0.45]}>
        <RoundedBox args={[0.78, 0.62, 0.72]} radius={0.06} position={[0, 0.31, 0]} castShadow>
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0.82, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.66, 0.46, 4]} />
          <meshStandardMaterial color="#FFB84D" roughness={0.35} />
        </mesh>
        <RoundedBox args={[0.2, 0.32, 0.04]} radius={0.02} position={[0, 0.17, 0.37]}>
          <meshStandardMaterial color="#123C2A" />
        </RoundedBox>
        {/* Pulsing destination arrival beacon */}
        <mesh ref={beaconRef} position={[0, 1.32, 0]}>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshStandardMaterial color="#A8E64C" emissive="#58B341" emissiveIntensity={0.7} />
        </mesh>
      </group>

      {/* Moving 3D EV Delivery Scooter */}
      <DeliveryScooter curve={curve} progress={progress} />
    </group>
  );
}

export function Delivery3DVisualizer({
  progress = 0.45,
  className = 'h-60 w-full',
  statusLabel,
  etaMinutes,
  distanceKm,
  hasLiveGps,
}: {
  progress?: number;
  className?: string;
  statusLabel?: string;
  etaMinutes?: number;
  distanceKm?: number;
  hasLiveGps?: boolean;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapperRef);
  const webgl = useMemo(() => detectWebGL(), []);
  if (!webgl) return null;

  return (
    <div
      ref={wrapperRef}
      className={`${className} relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#EAF5E1] via-[#F4F6F1] to-[#DCECD1] border border-[#123C2A]/12`}
    >
      {/* Honest tracking HUD overlay backed by live API data */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#123C2A]/90 text-[#A8E64C] text-[10px] font-extrabold backdrop-blur-sm">
          <span className={`h-2 w-2 rounded-full ${hasLiveGps ? 'bg-[#A8E64C] animate-pulse' : 'bg-[#FFB84D]'}`} />
          {statusLabel || 'In Progress'}
        </span>
        {(etaMinutes || distanceKm) && (
          <span className="px-2.5 py-1 rounded-full bg-white/90 text-[#123C2A] text-[10px] font-extrabold shadow-sm">
            {etaMinutes ? `~${etaMinutes} min` : ''}
            {etaMinutes && distanceKm ? ' • ' : ''}
            {distanceKm ? `${distanceKm} km` : ''}
          </span>
        )}
      </div>

      <CanvasErrorBoundary fallback={null}>
        <Canvas
          shadows
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: [0, 2.55, 5.8], fov: 38 }}
          dpr={[1, 1.5]}
        >
          <ambientLight intensity={0.85} />
          <directionalLight position={[5, 8, 5]} intensity={1.1} castShadow shadow-mapSize={[512, 512]} />
          <DeliveryCityScene progress={progress} />
          <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 2.25} minPolarAngle={Math.PI / 5.5} />
        </Canvas>
      </CanvasErrorBoundary>

      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-bold text-[#123C2A]/80 pointer-events-none">
        <span className="bg-white/80 px-2 py-0.5 rounded-full">🏪 Dark Store</span>
        <span className="bg-white/80 px-2 py-0.5 rounded-full">Drag to orbit</span>
        <span className="bg-white/80 px-2 py-0.5 rounded-full">🏠 Your Home</span>
      </div>
    </div>
  );
}

/** Branded 3D Loading Experience using the exact same GrocDash Mascot. */
export function GrocDashLoader3D({ message = 'Loading fresh groceries...' }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#F4F6F1] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-48 h-48">
        <GrocDashMascot3D className="h-48 w-48 mx-auto" mood="loading" />
      </div>
      <div className="text-xl font-extrabold text-[#123C2A] tracking-tight mt-1">
        Groc<span className="text-[#399918]">Dash</span>
      </div>
      <p className="mt-1 text-xs font-semibold text-[#778078]">{message}</p>
      <div className="mt-4 h-1.5 w-44 rounded-full bg-[#123C2A]/10 overflow-hidden">
        <div className="h-full w-2/3 rounded-full bg-[#A8E64C] animate-pulse" />
      </div>
    </div>
  );
}

export function GrocDashLoader({ message = 'Loading fresh groceries...' }: { message?: string }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center">
      <div className="animate-bounce">
        <MascotFallback size="sm" mood="loading" />
      </div>
      <p className="mt-3 text-sm font-semibold text-[#123C2A]">{message}</p>
      <div className="mt-3 h-1.5 w-40 rounded-full bg-[#123C2A]/10 overflow-hidden">
        <div className="h-full w-1/2 rounded-full bg-[#A8E64C] animate-[pulse_1s_ease-in-out_infinite]" />
      </div>
    </div>
  );
}

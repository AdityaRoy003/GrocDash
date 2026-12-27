import React, { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, RoundedBox } from '@react-three/drei';
import { Box, Eye, EyeOff } from 'lucide-react';
import { formatINR } from '@grocdash/shared-types';
import type * as THREE from 'three';

function GroceryToken({
  index,
  total,
  name,
  qty,
  onSelect,
  selected,
}: {
  index: number;
  total: number;
  name: string;
  qty: number;
  onSelect: () => void;
  selected: boolean;
}) {
  const meshRef = useRef<THREE.Group>(null);

  // Arrange groceries cleanly inside the basket so they clearly peek over the rim
  const pos: [number, number, number] = useMemo(() => {
    if (total === 1) return [0, 0.34, 0];
    if (total === 2) return [index === 0 ? -0.36 : 0.36, 0.34, index === 0 ? -0.05 : 0.08];
    const angle = (index / Math.max(1, Math.min(total, 6))) * Math.PI * 2 + 0.3;
    const ring = index < 6 ? 0.44 : 0.18;
    return [
      Math.cos(angle) * ring,
      0.32 + Math.floor(index / 6) * 0.24,
      Math.sin(angle) * ring * 0.62,
    ];
  }, [index, total]);

  const palette = ['#e76f51', '#ffb84d', '#2a9d8f', '#457b9d', '#a8e64c', '#f4a261', '#6d597a', '#2d6a4f'];
  const color = palette[index % palette.length];
  const lower = name.toLowerCase();
  const isBottle = /milk|juice|oil|water|cola|drink|gel|liquid|shampoo|wash|sauce/.test(lower);
  const isFruit = /apple|orange|tomato|onion|potato|banana|avocado|lemon|fruit|veg/.test(lower);

  useFrame((state) => {
    if (!meshRef.current) return;
    meshRef.current.position.y = selected
      ? pos[1] + 0.14 + Math.sin(state.clock.elapsedTime * 3) * 0.025
      : pos[1];
  });

  return (
    <group
      ref={meshRef}
      position={pos}
      rotation={[0, (index % 4) * 0.35 - 0.3, (index % 2 === 0 ? 1 : -1) * 0.08]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {isBottle ? (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[0.15, 0.17, 0.56, 22]} />
            <meshStandardMaterial color={selected ? '#A8E64C' : color} roughness={0.26} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.32, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.12, 0.12, 18]} />
            <meshStandardMaterial color="#f8faf6" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.085, 0.085, 0.06, 18]} />
            <meshStandardMaterial color="#123C2A" roughness={0.3} />
          </mesh>
        </group>
      ) : isFruit ? (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 24, 24]} />
            <meshStandardMaterial color={selected ? '#A8E64C' : color} roughness={0.42} metalness={0.02} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.02, 0.025, 0.09, 10]} />
            <meshStandardMaterial color="#4a3728" roughness={0.8} />
          </mesh>
        </group>
      ) : (
        <RoundedBox args={[0.34, 0.44, 0.24]} radius={0.04} smoothness={3} castShadow>
          <meshStandardMaterial color={selected ? '#A8E64C' : color} roughness={0.36} metalness={0.05} />
        </RoundedBox>
      )}
      {qty > 1 && (
        <mesh position={[0.15, 0.26, 0.13]}>
          <sphereGeometry args={[0.06, 14, 14]} />
          <meshStandardMaterial color="#123C2A" roughness={0.3} />
        </mesh>
      )}
    </group>
  );
}

function BasketScene({
  items,
  selectedIdx,
  onSelectIdx,
}: {
  items: any[];
  selectedIdx: number | null;
  onSelectIdx: (i: number | null) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const shown = items.slice(0, 12);

  useFrame((state) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.22) * 0.14;
  });

  return (
    <>
      <ambientLight intensity={0.68} />
      <directionalLight position={[4, 7, 5]} intensity={1.25} castShadow />
      <Environment preset="studio" />
      <group ref={groupRef} position={[0, -0.32, 0]} onClick={() => onSelectIdx(null)}>
        {/* Basket base */}
        <RoundedBox args={[1.95, 0.1, 1.32]} radius={0.03} position={[0, 0, 0]} receiveShadow castShadow>
          <meshStandardMaterial color="#0e3122" roughness={0.58} metalness={0.14} />
        </RoundedBox>

        {/* Slightly lower walls so groceries visibly peek above the rim */}
        <RoundedBox args={[1.98, 0.34, 0.08]} radius={0.03} position={[0, 0.18, 0.64]} castShadow>
          <meshStandardMaterial color="#123C2A" roughness={0.48} metalness={0.14} />
        </RoundedBox>
        <RoundedBox args={[1.98, 0.34, 0.08]} radius={0.03} position={[0, 0.18, -0.64]} castShadow>
          <meshStandardMaterial color="#123C2A" roughness={0.48} metalness={0.14} />
        </RoundedBox>
        <RoundedBox args={[0.08, 0.34, 1.34]} radius={0.03} position={[0.96, 0.18, 0]} castShadow>
          <meshStandardMaterial color="#154631" roughness={0.48} metalness={0.14} />
        </RoundedBox>
        <RoundedBox args={[0.08, 0.34, 1.34]} radius={0.03} position={[-0.96, 0.18, 0]} castShadow>
          <meshStandardMaterial color="#154631" roughness={0.48} metalness={0.14} />
        </RoundedBox>

        {/* Lime accent rim all the way around */}
        <RoundedBox args={[2.06, 0.055, 0.1]} radius={0.02} position={[0, 0.36, 0.64]}>
          <meshStandardMaterial color="#A8E64C" roughness={0.34} metalness={0.12} />
        </RoundedBox>
        <RoundedBox args={[2.06, 0.055, 0.1]} radius={0.02} position={[0, 0.36, -0.64]}>
          <meshStandardMaterial color="#A8E64C" roughness={0.34} metalness={0.12} />
        </RoundedBox>
        <RoundedBox args={[0.1, 0.055, 1.38]} radius={0.02} position={[0.96, 0.36, 0]}>
          <meshStandardMaterial color="#A8E64C" roughness={0.34} metalness={0.12} />
        </RoundedBox>
        <RoundedBox args={[0.1, 0.055, 1.38]} radius={0.02} position={[-0.96, 0.36, 0]}>
          <meshStandardMaterial color="#A8E64C" roughness={0.34} metalness={0.12} />
        </RoundedBox>

        {/* Arched handle anchored directly into left & right rim brackets */}
        <mesh position={[0, 0.36, 0]} castShadow>
          <torusGeometry args={[0.95, 0.042, 14, 48, Math.PI]} />
          <meshStandardMaterial color="#A8E64C" roughness={0.3} metalness={0.2} />
        </mesh>
        <mesh position={[-0.95, 0.36, 0]}>
          <cylinderGeometry args={[0.065, 0.065, 0.08, 16]} />
          <meshStandardMaterial color="#09251A" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0.95, 0.36, 0]}>
          <cylinderGeometry args={[0.065, 0.065, 0.08, 16]} />
          <meshStandardMaterial color="#09251A" roughness={0.4} metalness={0.2} />
        </mesh>

        {shown.map((item, idx) => (
          <GroceryToken
            key={`${item.productId}-${item.variantSku}`}
            index={idx}
            total={shown.length}
            name={item.name || ''}
            qty={item.quantity || 1}
            selected={selectedIdx === idx}
            onSelect={() => onSelectIdx(selectedIdx === idx ? null : idx)}
          />
        ))}
      </group>
      <ContactShadows position={[0, -0.4, 0]} opacity={0.35} scale={5} blur={2.3} />
      <OrbitControls enablePan={false} minDistance={2.5} maxDistance={5.8} maxPolarAngle={Math.PI / 2.1} />
    </>
  );
}

export function SmartBasket3D({
  items,
  totalPaise,
}: {
  items: any[];
  totalPaise: number;
}) {
  const prefersReduced = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const [enabled, setEnabled] = useState(!prefersReduced);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const selectedItem = selectedIdx !== null ? items[selectedIdx] : null;
  const totalUnits = items.reduce((s, i) => s + (i.quantity || 1), 0);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#F4F6F1] to-[#E5EEE3] border border-[#123C2A]/12 overflow-hidden">
      <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-[#123C2A]/8 bg-white/80 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-[#123C2A]/10 text-[#123C2A] flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-xs font-extrabold text-[#123C2A] truncate">3D Smart Basket</div>
            <div className="text-[11px] font-semibold text-[#778078] truncate">
              {totalUnits} unit{totalUnits === 1 ? '' : 's'} • {formatINR(totalPaise)}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#123C2A]/8 hover:bg-[#123C2A]/15 text-[11px] font-bold text-[#123C2A] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {enabled ? <><EyeOff className="w-3.5 h-3.5" /> 2D View</> : <><Eye className="w-3.5 h-3.5" /> 3D View</>}
        </button>
      </div>

      {enabled ? (
        <div className="relative h-56 sm:h-64 w-full">
          <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-[#778078]">Loading 3D basket…</div>}>
            <Canvas shadows camera={{ position: [2.1, 2.55, 3.1], fov: 38 }} dpr={[1, 1.5]}>
              <BasketScene items={items} selectedIdx={selectedIdx} onSelectIdx={setSelectedIdx} />
            </Canvas>
          </Suspense>
          <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[10px]">
            <span className="px-2.5 py-1 rounded-full bg-white/88 text-[#556058] font-semibold truncate">
              Drag to rotate • Tap item to inspect
            </span>
            {selectedItem && (
              <span className="px-2.5 py-1 rounded-full bg-[#123C2A] text-[#A8E64C] font-extrabold truncate max-w-[180px] shrink-0">
                {selectedItem.quantity}× {selectedItem.name}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3.5 flex gap-2.5 overflow-x-auto no-scrollbar">
          {items.map((it) => (
            <div key={`${it.productId}-${it.variantSku}`} className="shrink-0 w-24 bg-white rounded-2xl p-2 border border-[#123C2A]/8 text-center">
              <img src={it.image} alt="" className="h-12 w-12 mx-auto rounded-lg object-cover bg-[#F4F6F1]" />
              <div className="text-[10px] font-bold text-[#18251C] truncate mt-1">{it.name}</div>
              <div className="text-[10px] text-[#778078]">Qty {it.quantity}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

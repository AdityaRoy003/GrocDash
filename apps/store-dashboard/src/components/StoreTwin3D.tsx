import React, { Suspense, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import { useQuery } from '@tanstack/react-query';
import { Layers, Eye, EyeOff, Route } from 'lucide-react';
import { Badge, Card, Skeleton } from '@grocdash/ui';
import { api } from '../lib/api';

function AisleShelf({
  aisle,
  position,
  selected,
  onSelect,
}: {
  aisle: any;
  position: [number, number, number];
  selected: boolean;
  onSelect: () => void;
}) {
  const color = aisle.outOfStockCount > 0
    ? '#dc2626'
    : aisle.nearExpiryCount > 0
    ? '#f59e0b'
    : aisle.lowStockCount > 0
    ? '#fbbf24'
    : '#123C2A';

  return (
    <group position={position} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <RoundedBox args={[0.9, 1.35, 2.2]} radius={0.05} castShadow receiveShadow>
        <meshStandardMaterial color={selected ? '#A8E64C' : color} roughness={0.45} metalness={0.12} />
      </RoundedBox>
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[0.92, 0.06, 2.22]} />
        <meshStandardMaterial color="#e5eee3" roughness={0.6} />
      </mesh>
    </group>
  );
}

export function StoreTwinPanel() {
  const prefersReduced = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const [show3D, setShow3D] = useState(!prefersReduced);
  const [selectedAisleId, setSelectedAisleId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['store-digital-twin'],
    queryFn: async () => (await api.get<any>('/store/digital-twin')).data,
  });

  if (isLoading) return <Skeleton className="h-72" />;
  const aisles: any[] = data?.aisles || [];
  const activeAisle = aisles.find((a) => a.id === selectedAisleId) || aisles[0] || null;

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
              <Layers className="w-4 h-4" /> Digital Store Twin — {data?.store?.name || 'Store'}
            </h3>
            <p className="text-xs text-[#778078]">{data?.sourceNote}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="neutral">{aisles.length} aisle(s) • {data?.totalSkus || 0} SKU(s)</Badge>
            <button
              type="button"
              onClick={() => setShow3D((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#123C2A] text-[#A8E64C] text-xs font-bold cursor-pointer"
            >
              {show3D ? <><EyeOff className="w-3.5 h-3.5" /> 2D Map</> : <><Eye className="w-3.5 h-3.5" /> 3D View</>}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#123C2A]" /> Healthy</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#fbbf24]" /> Low Stock</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" /> Near Expiry (≤7d)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" /> Out of Stock</span>
        </div>

        {show3D && aisles.length > 0 ? (
          <div className="h-72 w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#eef3ec] to-[#dce8d9] border border-[#123C2A]/10">
            <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-[#778078]">Loading 3D store layout…</div>}>
              <Canvas shadows camera={{ position: [6, 6.5, 7.5], fov: 42 }} dpr={[1, 1.5]}>
                <ambientLight intensity={0.65} />
                <directionalLight position={[8, 12, 6]} intensity={1.1} castShadow />
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.7, 0]} receiveShadow>
                  <planeGeometry args={[18, 14]} />
                  <meshStandardMaterial color="#e8eee5" roughness={0.9} />
                </mesh>
                {aisles.map((aisle, idx) => {
                  const col = idx % 4;
                  const row = Math.floor(idx / 4);
                  return (
                    <AisleShelf
                      key={aisle.id}
                      aisle={aisle}
                      position={[(col - 1.5) * 2.1, 0, (row - 0.5) * 3.2]}
                      selected={activeAisle?.id === aisle.id}
                      onSelect={() => setSelectedAisleId(aisle.id)}
                    />
                  );
                })}
                <OrbitControls enablePan maxPolarAngle={Math.PI / 2.15} />
              </Canvas>
            </Suspense>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {aisles.map((aisle) => (
              <button
                key={aisle.id}
                type="button"
                onClick={() => setSelectedAisleId(aisle.id)}
                className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                  activeAisle?.id === aisle.id ? 'bg-[#123C2A] text-white border-[#123C2A]' : 'bg-[#F4F6F1] border-[#123C2A]/10'
                }`}
              >
                <div className="font-extrabold text-sm flex items-center justify-between">
                  <span>{aisle.name}</span>
                  <span className="text-[10px] opacity-75">#{aisle.orderIndex}</span>
                </div>
                <div className="text-[11px] opacity-80 mt-1">
                  {aisle.totalSkus} SKUs • {aisle.lowStockCount} low • {aisle.outOfStockCount} OOS
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      {activeAisle && (
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-extrabold text-[#123C2A] text-sm">Aisle: {activeAisle.name} ({activeAisle.totalSkus} SKUs)</h4>
            <Badge tone="lime"><Route className="w-3 h-3" /> Optimal Pick Sequence: #{activeAisle.orderIndex}</Badge>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {activeAisle.items.map((it: any) => (
              <div key={it.sku} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#18251C] truncate">{it.productName}</div>
                  <div className="text-[10px] text-[#778078]">SKU: {it.sku} • Qty: {it.availableQty}</div>
                </div>
                {it.isOutOfStock ? (
                  <Badge tone="red">OOS</Badge>
                ) : it.isNearExpiry ? (
                  <Badge tone="amber">Expiry</Badge>
                ) : it.isLowStock ? (
                  <Badge tone="amber">Low</Badge>
                ) : (
                  <Badge tone="green">OK</Badge>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

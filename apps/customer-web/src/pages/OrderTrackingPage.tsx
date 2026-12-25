import React, { Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CheckCircle2, Clock, Copy, HelpCircle, MapPin, Phone, Printer, Truck, Box } from 'lucide-react';
import { Badge, Button, Card, OrderStatusBadge, Skeleton } from '@grocdash/ui';
import { formatINR, ORDER_STATUS_LABELS, type OrderStatus } from '@grocdash/shared-types';
import { api, getSocket } from '../lib/api';
import { OrderSupportModal } from '../components/OrderSupportModal';

const Delivery3DVisualizer = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.Delivery3DVisualizer }))
);

const TIMELINE_STEPS: OrderStatus[] = [
  'PAYMENT_CONFIRMED',
  'ACCEPTED',
  'PICKING',
  'PACKED',
  'ASSIGNED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function OrderTrackingPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [show3D, setShow3D] = useState(true);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [supportItemKey, setSupportItemKey] = useState<string | null>(null);

  const { data: order, isLoading } = useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: async () => (await api.get<any>(`/orders/${id}`)).data,
  });

  useEffect(() => {
    if (!id) return;
    const socket = getSocket();
    if (!socket) return;
    socket.emit('join:order', id);
    const onUpdate = () => qc.invalidateQueries({ queryKey: ['order', id] });
    const onLoc = (payload: any) => {
      if (payload.orderId === id && payload.location) setLiveCoords(payload.location);
    };
    socket.on('order:updated', onUpdate);
    socket.on('delivery:location', onLoc);
    return () => {
      socket.emit('leave:order', id);
      socket.off('order:updated', onUpdate);
      socket.off('delivery:location', onLoc);
    };
  }, [id, qc]);

  if (isLoading) return <div className="max-w-4xl mx-auto px-4 pt-6"><Skeleton className="h-96" /></div>;
  if (!order) return <div className="max-w-4xl mx-auto px-4 py-16 text-center font-bold">Order not found.</div>;

  const currentIdx = Math.max(0, TIMELINE_STEPS.indexOf(order.status));
  const progress = order.status === 'DELIVERED' ? 1 : Math.max(0.08, currentIdx / (TIMELINE_STEPS.length - 1));

  return (
    <div className="max-w-5xl mx-auto px-4 pt-6 space-y-5">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#123C2A] hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to orders
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-extrabold text-[#123C2A]">{order.orderNumber}</h1>
                <p className="text-xs text-[#778078]">{order.storeName}</p>
              </div>
              <OrderStatusBadge status={order.status} />
            </div>

            {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#123C2A] text-white">
                <div>
                  <div className="text-xs text-[#A8E64C] font-bold">Live ETA</div>
                  <div className="text-2xl font-extrabold flex items-center gap-1.5">
                    <Clock className="w-5 h-5" /> ~{order.etaMinutes || 22} mins
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-white/70">Share with rider on arrival</div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(String(order.deliveryOtp || '')).catch(() => {});
                      setCopiedOtp(true);
                      setTimeout(() => setCopiedOtp(false), 1800);
                    }}
                    title="Copy delivery OTP"
                    className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-[0.22em] text-[#FFB84D] hover:opacity-90 cursor-pointer"
                  >
                    <span>{order.deliveryOtp}</span>
                    {copiedOtp ? <Check className="w-4 h-4 text-[#A8E64C]" /> : <Copy className="w-4 h-4 text-white/70" />}
                  </button>
                </div>
              </div>
            )}

            {/* Toggleable Optional 3D Delivery Visualization */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#18251C]">Delivery Route Visualization</span>
                <button
                  type="button"
                  onClick={() => setShow3D((v) => !v)}
                  className="text-xs font-bold text-[#123C2A] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Box className="w-3.5 h-3.5" /> {show3D ? 'Hide 3D' : 'Show 3D'}
                </button>
              </div>
              {show3D && (
                <Suspense fallback={<Skeleton className="h-64" />}>
                  <Delivery3DVisualizer
                    progress={progress}
                    className="h-64 w-full"
                    statusLabel={ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
                    etaMinutes={order.etaMinutes}
                    distanceKm={order.distanceKm}
                    hasLiveGps={Boolean(liveCoords || order.deliveryPartner?.location)}
                  />
                </Suspense>
              )}
              {(liveCoords || order.deliveryPartner?.location) && (
                <div className="mt-2 text-[11px] text-[#556058] bg-[#F4F6F1] rounded-xl px-3 py-2 flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#123C2A]" />
                  Live GPS coordinates: {(liveCoords || order.deliveryPartner.location).lat.toFixed(4)},{' '}
                  {(liveCoords || order.deliveryPartner.location).lng.toFixed(4)}
                </div>
              )}
            </div>

            {/* Step timeline */}
            <div className="space-y-3 pt-2">
              {TIMELINE_STEPS.map((step, i) => {
                const done = order.status !== 'CANCELLED' && i <= currentIdx;
                return (
                  <div key={step} className="flex items-center gap-3">
                    <div
                      className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 ${
                        done ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#778078]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <div className={`text-xs font-bold ${done ? 'text-[#123C2A]' : 'text-[#778078]'}`}>
                      {ORDER_STATUS_LABELS[step]}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {order.deliveryPartner && (
            <Card className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-[#A8E64C] text-[#123C2A] flex items-center justify-center">
                  <Truck className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#18251C]">{order.deliveryPartner.name}</div>
                  <div className="text-xs text-[#778078]">
                    {order.deliveryPartner.vehicleType} • ★ {order.deliveryPartner.rating}
                  </div>
                </div>
              </div>
              {order.deliveryPartner.phone && (
                <a
                  href={`tel:${order.deliveryPartner.phone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F6F1] text-xs font-bold text-[#123C2A]"
                >
                  <Phone className="w-3.5 h-3.5" /> Call Rider
                </a>
              )}
            </Card>
          )}
        </div>

        {/* Order items & bill */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5 space-y-3">
            <h3 className="font-extrabold text-[#18251C]">Delivery Address</h3>
            <Badge tone="neutral">{order.address.label}</Badge>
            <p className="text-xs text-[#556058]">
              {order.address.line1}, {order.address.city} — {order.address.pincode}
            </p>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-[#18251C]">Items ({order.items.length})</h3>
              <Button size="xs" variant="outline" onClick={() => setSupportItemKey('ENTIRE_ORDER')}>
                <HelpCircle className="w-3.5 h-3.5" /> Order Support
              </Button>
            </div>
            <div className="divide-y divide-[#123C2A]/6">
              {order.items.map((item: any, idx: number) => (
                <div key={idx} className="py-2 flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src={item.image} alt="" className="h-9 w-9 rounded-lg object-cover bg-[#F4F6F1]" />
                    <div className="min-w-0">
                      <div className="font-bold truncate">{item.name}</div>
                      <div className="text-[#778078]">{item.quantity} × {item.unitLabel}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSupportItemKey(String(item.variantSku || item.productId || idx))}
                      className="text-[11px] font-bold text-[#123C2A] hover:underline cursor-pointer"
                    >
                      Help
                    </button>
                    <span className="font-extrabold">{formatINR(item.lineTotalPaise)}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#123C2A]/10 flex justify-between font-extrabold text-sm text-[#123C2A]">
              <span>Grand Total</span>
              <span>{formatINR(order.pricing.grandTotalPaise)}</span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full h-9 rounded-xl border border-[#123C2A]/15 text-xs font-bold text-[#123C2A] hover:bg-[#F4F6F1] inline-flex items-center justify-center gap-1.5 cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" /> Print Order Summary
            </button>
          </Card>
        </div>
      </div>

      <OrderSupportModal
        order={supportItemKey ? order : null}
        initialItemKey={supportItemKey || undefined}
        onClose={() => setSupportItemKey(null)}
      />
    </div>
  );
}

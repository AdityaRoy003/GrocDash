import { useState } from 'react';
import { Bike, MapPin, Phone, Navigation, AlertTriangle, CheckCircle2, Package, Camera, X } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Select } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { CountdownRing, DeliveryProgress, RiderEmptyState, SlideToConfirm } from './RiderPrimitives';

export function OrdersTab({
  offered,
  active,
  completed,
  onAccept,
  onReject,
  onArrivedStore,
  onPickup,
  onComplete,
  onShareGps,
  onException,
}: {
  offered: any[];
  active: any[];
  completed: any[];
  onAccept: (id: string) => Promise<boolean | void>;
  onReject: (id: string) => Promise<void>;
  onArrivedStore: (id: string) => Promise<void>;
  onPickup: (id: string) => Promise<void>;
  onComplete: (id: string, otp: string, proofPhoto?: string) => Promise<void>;
  onShareGps: (orderId: string) => void;
  onException: (deliveryId: string, reason: string, note: string) => Promise<void>;
}) {
  const [section, setSection] = useState<'available' | 'active' | 'completed'>(active.length ? 'active' : 'available');
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});
  const [excDelivery, setExcDelivery] = useState<any>(null);
  const [excReason, setExcReason] = useState('CUSTOMER_UNAVAILABLE');
  const [excNote, setExcNote] = useState('');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 bg-white rounded-2xl p-1 border border-[#123C2A]/10 text-xs font-bold">
        {[
          { id: 'available', label: `Offers (${offered.length})` },
          { id: 'active', label: `Active (${active.length})` },
          { id: 'completed', label: `Done (${completed.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id as any)}
            className={`py-2 rounded-xl cursor-pointer transition-colors ${
              section === t.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* AVAILABLE OFFERS */}
      {section === 'available' && (
        <div className="space-y-3">
          {offered.length === 0 ? (
            <RiderEmptyState
              icon={<Bike className="w-6 h-6" />}
              title="No new offers right now"
              subtitle="Keep your status ONLINE to receive real-time delivery assignments."
            />
          ) : (
            offered.map((d) => (
              <Card key={d._id} className="p-4 space-y-3 border-l-4 border-l-[#FFB84D]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-[#123C2A]">{d.orderId?.orderNumber}</div>
                    <div className="text-[11px] text-[#778078]">{d.orderId?.items?.length || 1} item(s) • {d.distanceKm} km route</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="amber">{formatINR(d.payoutPaise + (d.incentivePaise || 0))}</Badge>
                    <CountdownRing seconds={45} createdAt={d.createdAt} />
                  </div>
                </div>
                <div className="text-xs space-y-1 bg-[#F4F6F1] rounded-xl p-3">
                  <div><strong>Pickup:</strong> {d.storeId?.name}</div>
                  <div><strong>Drop:</strong> {d.orderId?.address?.line1}, {d.orderId?.address?.pincode}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" onClick={() => onReject(d._id)}>Reject</Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      const ok = await onAccept(d._id);
                      if (ok !== false) setSection('active');
                    }}
                  >
                    Accept Offer
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ACTIVE WORKFLOW */}
      {section === 'active' && (
        <div className="space-y-4">
          {active.length === 0 ? (
            <RiderEmptyState
              icon={<Package className="w-6 h-6" />}
              title="No active deliveries"
              subtitle="Accept an offer from the Offers tab to start your step-by-step workflow."
            />
          ) : (
            active.map((d) => {
              const otp = otpMap[d._id] || '';
              return (
                <Card key={d._id} className="p-4 space-y-3.5 border-2 border-[#123C2A]">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#123C2A]">{d.orderId?.orderNumber}</span>
                    <Badge tone="lime">{formatINR(d.payoutPaise + (d.incentivePaise || 0))}</Badge>
                  </div>

                  <DeliveryProgress status={d.status} />

                  <div className="text-xs space-y-1.5 bg-[#F4F6F1] p-3 rounded-xl">
                    <div className="flex items-center gap-1.5 font-bold text-[#123C2A]">
                      <MapPin className="w-3.5 h-3.5" /> Store: {d.storeId?.name}
                    </div>
                    <div className="text-[#556058]">
                      <strong>Drop:</strong> {d.orderId?.address?.line1}, {d.orderId?.address?.pincode}
                    </div>
                    {d.orderId?.deliveryInstructions && (
                      <div className="text-[#7a4a00] font-semibold">Note: {d.orderId.deliveryInstructions}</div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {d.customerId?.phone && (
                        <a href={`tel:${d.customerId.phone}`} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#123C2A] font-bold">
                          <Phone className="w-3 h-3" /> Call Customer
                        </a>
                      )}
                      {d.storeId?.phone && (
                        <a href={`tel:${d.storeId.phone}`} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#123C2A] font-bold">
                          <Phone className="w-3 h-3" /> Call Store
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onShareGps(d.orderId?._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#123C2A] text-[#A8E64C] font-bold cursor-pointer"
                      >
                        <Navigation className="w-3 h-3" /> Share GPS
                      </button>
                    </div>
                  </div>

                  {/* Step-by-step slide-to-confirm action pills (prevents accidental pocket taps) */}
                  {d.status === 'ACCEPTED' && (
                    <SlideToConfirm label="Slide: Arrived at Store" onConfirm={() => onArrivedStore(d._id)} />
                  )}
                  {d.status === 'ARRIVED_STORE' && (
                    <SlideToConfirm label="Slide: Order Collected" tone="secondary" onConfirm={() => onPickup(d._id)} />
                  )}
                  {(d.status === 'PICKED_UP' || d.status === 'OUT_FOR_DELIVERY') && (
                    <div className="space-y-2 pt-1 border-t border-[#123C2A]/10">
                      <Input
                        placeholder="Enter 4-digit customer OTP"
                        maxLength={4}
                        value={otp}
                        onChange={(e) => setOtpMap((m) => ({ ...m, [d._id]: e.target.value.replace(/\D/g, '') }))}
                      />
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F6F1] border border-[#123C2A]/12 font-bold text-[#123C2A] cursor-pointer">
                          <Camera className="w-3.5 h-3.5" />
                          {photoMap[d._id] ? 'Change handover photo' : 'Add handover photo (optional)'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file || file.size > 400 * 1024) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  setPhotoMap((m) => ({ ...m, [d._id]: reader.result as string }));
                                }
                              };
                              reader.readAsDataURL(file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {photoMap[d._id] && (
                          <div className="relative h-10 w-10 rounded-lg overflow-hidden border border-[#123C2A]/15 shrink-0">
                            <img src={photoMap[d._id]} alt="Handover proof" className="h-full w-full object-cover" />
                            <button
                              type="button"
                              aria-label="Remove proof photo"
                              onClick={() => setPhotoMap((m) => { const n = { ...m }; delete n[d._id]; return n; })}
                              className="absolute top-0 right-0 h-4 w-4 bg-black/70 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <Button className="w-full" variant="secondary" onClick={() => onComplete(d._id, otp, photoMap[d._id])}>
                        <CheckCircle2 className="w-4 h-4" /> Verify OTP & Complete Delivery
                      </Button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setExcDelivery(d)}
                    className="w-full text-[11px] font-bold text-red-600 hover:underline inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Report Delivery Exception
                  </button>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* COMPLETED */}
      {section === 'completed' && (
        <div className="space-y-2.5">
          {completed.length === 0 ? (
            <RiderEmptyState icon={<CheckCircle2 className="w-6 h-6" />} title="No completed deliveries yet" subtitle="Completed trips will appear here with payout details." />
          ) : (
            completed.map((d) => (
              <Card key={d._id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#123C2A]">{d.orderId?.orderNumber}</div>
                  <div className="text-[#778078]">{d.storeId?.name} • {d.distanceKm} km</div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-[#123C2A]">{formatINR(d.payoutPaise + (d.incentivePaise || 0))}</div>
                  <Badge tone="green">Delivered</Badge>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      <Modal open={Boolean(excDelivery)} onClose={() => setExcDelivery(null)} title="Report Delivery Exception">
        <div className="space-y-3 text-xs">
          <Select
            label="Exception Reason"
            value={excReason}
            onChange={(val) => setExcReason(val)}
            options={[
              { value: 'CUSTOMER_UNAVAILABLE', label: 'Customer Unavailable' },
              { value: 'INCORRECT_ADDRESS', label: 'Incorrect Address' },
              { value: 'STORE_UNAVAILABLE', label: 'Store Order Unavailable' },
              { value: 'DAMAGED_PACKAGE', label: 'Damaged Package' },
              { value: 'CUSTOMER_CANCELLED', label: 'Customer Cancelled' },
              { value: 'DELIVERY_FAILURE', label: 'Delivery Failure' },
            ]}
          />
          <textarea
            rows={3}
            value={excNote}
            onChange={(e) => setExcNote(e.target.value)}
            placeholder="Describe the issue for operations support..."
            className="w-full p-3 rounded-xl border border-[#123C2A]/20"
          />
          <Button
            variant="danger"
            className="w-full"
            onClick={async () => {
              if (!excDelivery) return;
              await onException(excDelivery._id, excReason, excNote);
              setExcDelivery(null);
              setExcNote('');
            }}
          >
            Escalate to Operations
          </Button>
        </div>
      </Modal>
    </div>
  );
}

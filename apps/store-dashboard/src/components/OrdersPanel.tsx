import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, Search, CheckCircle2, AlertTriangle, Clock, ScanLine } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, Modal, OrderStatusBadge, Select, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function OrdersPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [scanSku, setScanSku] = useState('');
  const [slipOrder, setSlipOrder] = useState<any>(null);
  const [cancelOrder, setCancelOrder] = useState<any>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const { data: orders, isLoading } = useQuery({
    queryKey: ['store-orders', statusFilter],
    queryFn: async () => (await api.get<any[]>(`/store/orders?status=${statusFilter}`)).data,
  });

  async function handleBarcodeScan(e: React.FormEvent) {
    e.preventDefault();
    const code = scanSku.trim().toLowerCase();
    if (!code) return;
    for (const o of orders || []) {
      if (!['ACCEPTED', 'PICKING', 'PAYMENT_CONFIRMED'].includes(o.status)) continue;
      const match = (o.items || []).find((i: any) => !i.picked && (i.variantSku.toLowerCase() === code || i.name.toLowerCase().includes(code)));
      if (match) {
        await updateItem(o._id, match.variantSku, { picked: true });
        onNotice(`Scanned & picked: ${match.name} (${o.orderNumber})`);
        setScanSku('');
        return;
      }
    }
    onNotice(`No unpicked item matched SKU "${scanSku.trim()}"`);
    setScanSku('');
  }

  const filtered = (orders || []).filter(
    (o) =>
      !search.trim() ||
      o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      (o.customerId?.name || '').toLowerCase().includes(search.toLowerCase())
  );

  async function updateStatus(orderId: string, status: string, note?: string) {
    try {
      await api.post(`/store/orders/${orderId}/status`, { status, ...(note ? { note } : {}) });
      qc.invalidateQueries({ queryKey: ['store-orders'] });
      qc.invalidateQueries({ queryKey: ['store-analytics'] });
      onNotice(`Order updated to ${status}`);
    } catch (err: any) {
      onNotice(err.message);
    }
  }

  async function updateItem(orderId: string, variantSku: string, body: Record<string, unknown>) {
    try {
      await api.patch(`/store/orders/${orderId}/items/${variantSku}`, body);
      qc.invalidateQueries({ queryKey: ['store-orders'] });
    } catch (err: any) {
      onNotice(err.message || 'Could not update item status');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
          {['ALL', 'PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
                statusFilter === s ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'
              }`}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-56 shrink-0">
          <Search className="w-4 h-4 text-[#778078] absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#123C2A]/15 bg-white text-xs"
          />
        </div>
      </div>

      {/* Fast Barcode / SKU Scan Picker Bar */}
      <form onSubmit={handleBarcodeScan} className="flex gap-2 bg-white rounded-2xl border border-[#123C2A]/10 p-2.5">
        <div className="relative flex-1">
          <ScanLine className="w-4 h-4 text-[#123C2A] absolute left-3 top-2.5" />
          <input
            value={scanSku}
            onChange={(e) => setScanSku(e.target.value)}
            placeholder="Scan barcode / enter SKU or item name + Enter to auto-pick..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F4F6F1] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary">Pick</Button>
      </form>

      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[#778078]">No matching orders found.</Card>
      ) : (
        <div className="grid gap-4">
          {filtered.map((o: any) => {
            const pickedCount = o.items.filter((i: any) => i.picked).length;
            const ageMin = Math.max(0, Math.floor((nowMs - new Date(o.createdAt).getTime()) / 60_000));
            const isActivePrep = ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING'].includes(o.status);
            return (
              <Card key={o._id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-extrabold text-[#123C2A]">{o.orderNumber}</span>
                    <OrderStatusBadge status={o.status} />
                    <Badge tone="neutral">{pickedCount}/{o.items.length} picked</Badge>
                    <Badge tone={o.paymentMethod === 'COD' ? 'amber' : 'green'}>{o.paymentMethod}</Badge>
                    {isActivePrep && (
                      <Badge tone={ageMin >= 12 ? 'red' : ageMin >= 5 ? 'amber' : 'blue'}>
                        <Clock className="w-3 h-3" /> {ageMin}m waiting
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-[#123C2A]">{formatINR(o.pricing.grandTotalPaise)}</span>
                    <Button size="xs" variant="ghost" onClick={() => setSlipOrder(o)}>
                      <Printer className="w-3.5 h-3.5" /> Slip
                    </Button>
                  </div>
                </div>

                <div className="text-xs text-[#778078]">
                  Customer: <strong>{o.customerId?.name || 'Customer'}</strong> ({o.customerId?.phone || '—'}) • {o.address?.line1}, {o.address?.pincode}
                  {o.deliveryPartnerId?.name && <span className="ml-2 text-[#123C2A] font-semibold">• Rider: {o.deliveryPartnerId.name}</span>}
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {o.items.map((item: any) => (
                    <div key={item.variantSku} className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(item.picked)}
                          onChange={(e) => updateItem(o._id, item.variantSku, { picked: e.target.checked })}
                          className="w-4 h-4 accent-[#123C2A]"
                        />
                        <span className={item.picked ? 'line-through text-[#778078]' : 'font-bold text-[#18251C]'}>
                          {item.quantity}× {item.name}
                        </span>
                      </label>
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-[#778078] shrink-0">{item.unitLabel}</span>
                        <div className="w-28">
                          <Select
                            value={item.status || 'ACTIVE'}
                            align="right"
                            onChange={(status) => updateItem(o._id, item.variantSku, { status })}
                            options={[
                              { value: 'ACTIVE', label: 'In Stock' },
                              { value: 'OUT_OF_STOCK', label: 'Out of Stock' },
                              { value: 'SUBSTITUTED', label: 'Substituted' },
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#123C2A]/8">
                  {o.status === 'PAYMENT_CONFIRMED' && (
                    <Button size="sm" onClick={() => updateStatus(o._id, 'ACCEPTED')}>
                      <CheckCircle2 className="w-4 h-4" /> Accept Order
                    </Button>
                  )}
                  {o.status === 'ACCEPTED' && (
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(o._id, 'PICKING')}>
                      Start Picking
                    </Button>
                  )}
                  {o.status === 'PICKING' && (
                    <Button size="sm" onClick={() => updateStatus(o._id, 'PACKED')}>
                      Mark Packed & Dispatch Rider
                    </Button>
                  )}
                  {['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING'].includes(o.status) && (
                    <Button size="sm" variant="outline" className="text-red-600 ml-auto" onClick={() => setCancelOrder(o)}>
                      <AlertTriangle className="w-3.5 h-3.5" /> Reject / Cancel
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelOrder)}
        onClose={() => setCancelOrder(null)}
        title={`Reject / Cancel ${cancelOrder?.orderNumber || ''}?`}
        description="This cancels a live order and notifies the customer immediately. Provide a clear reason for audit logs."
        confirmLabel="Cancel Order"
        loading={cancelBusy}
        reasonLabel="Cancellation reason"
        reasonPlaceholder="e.g. Items out of stock / store closing early"
        onConfirm={async (reason) => {
          if (!cancelOrder) return;
          setCancelBusy(true);
          try {
            await updateStatus(cancelOrder._id, 'CANCELLED', reason || 'Cancelled by store partner');
            setCancelOrder(null);
          } finally {
            setCancelBusy(false);
          }
        }}
      />

      {/* Printable Packing Slip Modal */}
      <Modal open={Boolean(slipOrder)} onClose={() => setSlipOrder(null)} title={`Packing Slip — ${slipOrder?.orderNumber || ''}`}>
        {slipOrder && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between">
              <div>
                <div className="font-bold text-[#123C2A]">{slipOrder.customerId?.name || 'Customer'}</div>
                <div>{slipOrder.address?.line1}, {slipOrder.address?.pincode}</div>
              </div>
              <div className="text-right">
                <div>Payment: <strong>{slipOrder.paymentMethod}</strong></div>
                <div>Date: {new Date(slipOrder.createdAt).toLocaleString('en-IN')}</div>
              </div>
            </div>
            <div className="border-t border-b py-3 space-y-2">
              {slipOrder.items.map((item: any) => (
                <div key={item.variantSku} className="flex justify-between">
                  <span>{item.quantity}× {item.name} ({item.unitLabel})</span>
                  <span className="font-bold">{formatINR(item.lineTotalPaise)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between font-extrabold text-sm text-[#123C2A]">
              <span>Grand Total</span>
              <span>{formatINR(slipOrder.pricing.grandTotalPaise)}</span>
            </div>
            <Button className="w-full" onClick={() => window.print()}>Print Packing Slip</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

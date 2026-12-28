import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Download, Plus, Eye, Trash2, ShieldCheck } from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, ConfirmDialog, Input, Modal, OrderStatusBadge, Select } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function OrdersAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<any>(null);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const { data: orders } = useQuery({
    queryKey: ['admin-orders', statusFilter],
    queryFn: async () => (await api.get<any[]>(`/admin/orders${statusFilter !== 'ALL' ? `?status=${statusFilter}` : ''}`)).data,
  });

  const filtered = (orders || []).filter(
    (o) =>
      !search.trim() ||
      o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      (o.customerId?.name || '').toLowerCase().includes(search.toLowerCase())
  );

  function exportCsv() {
    const rows = [
      ['Order Number', 'Customer', 'Store', 'Total (INR)', 'Payment', 'Status', 'Created'],
      ...filtered.map((o) => [
        o.orderNumber,
        o.customerId?.name || '',
        o.storeId?.code || '',
        (o.pricing.grandTotalPaise / 100).toFixed(2),
        o.paymentMethod,
        o.status,
        new Date(o.createdAt).toISOString(),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grocdash-orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
          {['ALL', 'PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].map((s) => (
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
        <div className="flex gap-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#778078] absolute left-3 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order / customer" className="h-9 pl-8 pr-3 rounded-xl border border-[#123C2A]/15 bg-white text-xs" />
          </div>
          <Button size="xs" variant="outline" onClick={exportCsv}><Download className="w-3.5 h-3.5" /> CSV</Button>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((o: any) => (
          <Card key={o._id} className="p-4 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono font-bold text-[#123C2A]">{o.orderNumber}</div>
                <div className="text-[#778078]">{o.customerId?.name || '—'} • {o.storeId?.code || '—'}</div>
              </div>
              <OrderStatusBadge status={o.status} />
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[#123C2A]/8">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-[#123C2A]">{formatINR(o.pricing.grandTotalPaise)}</span>
                <Badge tone="neutral">{o.paymentMethod}</Badge>
              </div>
              <Button size="xs" variant="outline" onClick={() => setSelected(o)}><Eye className="w-3.5 h-3.5" /> Inspect</Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block p-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs text-left">
          <thead className="text-[#778078] border-b">
            <tr><th className="py-2 pr-3">Order</th><th>Customer</th><th>Store</th><th>Payment</th><th>Total</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((o: any) => (
              <tr key={o._id}>
                <td className="py-2.5 pr-3 font-mono font-bold text-[#123C2A]">{o.orderNumber}</td>
                <td>{o.customerId?.name || '—'}</td>
                <td>{o.storeId?.code || '—'}</td>
                <td><Badge tone="neutral">{o.paymentMethod}</Badge></td>
                <td className="font-bold">{formatINR(o.pricing.grandTotalPaise)}</td>
                <td><OrderStatusBadge status={o.status} /></td>
                <td><Button size="xs" variant="outline" onClick={() => setSelected(o)}><Eye className="w-3.5 h-3.5" /> Inspect</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} size="lg" title={`Order ${selected?.orderNumber || ''}`}>
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-3 bg-[#F4F6F1] p-4 rounded-2xl">
              <div><span className="text-[#778078]">Customer</span><div className="font-bold">{selected.customerId?.name} ({selected.customerId?.email})</div></div>
              <div><span className="text-[#778078]">Address</span><div className="font-bold">{selected.address?.line1}, {selected.address?.pincode}</div></div>
              <div><span className="text-[#778078]">Payment</span><div className="font-bold">{selected.paymentMethod} • {selected.paymentStatus}</div></div>
              <div><span className="text-[#778078]">Total / Commission</span><div className="font-bold">{formatINR(selected.pricing.grandTotalPaise)} / {formatINR(selected.pricing.commissionPaise || 0)}</div></div>
            </div>
            <div className="space-y-1.5">
              {(selected.items || []).map((i: any, idx: number) => (
                <div key={idx} className="flex justify-between p-2 rounded-lg bg-[#F4F6F1]">
                  <span>{i.quantity}× {i.name}</span><span className="font-bold">{formatINR(i.lineTotalPaise)}</span>
                </div>
              ))}
            </div>
            {!['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(selected.status) && (
              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <Button size="xs" variant="danger" onClick={() => setCancelTarget(selected)}>
                  Admin Cancel Order
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel order ${cancelTarget?.orderNumber || ''}?`}
        description="This immediately cancels the order and records an admin audit entry."
        confirmLabel="Cancel Order"
        loading={busy}
        reasonLabel="Admin reason"
        reasonPlaceholder="e.g. Duplicate order / customer requested"
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          setBusy(true);
          try {
            await api.post(`/admin/orders/${cancelTarget._id}/status`, { status: 'CANCELLED', note: reason || 'Cancelled by Admin' });
            qc.invalidateQueries({ queryKey: ['admin-orders'] });
            qc.invalidateQueries({ queryKey: ['admin-overview'] });
            setCancelTarget(null);
            setSelected(null);
            onNotice('Order cancelled by admin.');
          } catch (err) {
            onNotice(getErrorMessage(err, 'Could not cancel order'));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

export function StoresAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: stores } = useQuery({ queryKey: ['admin-stores'], queryFn: async () => (await api.get<any[]>('/admin/stores')).data });

  return (
    <div className="grid md:grid-cols-2 gap-4">
      {(stores || []).map((s: any) => (
        <Card key={s._id} className="p-5 space-y-3 text-xs">
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="font-extrabold text-sm text-[#123C2A]">{s.name}</div>
              <div className="font-mono text-[10px] text-[#778078]">{s.code} • {s.email}</div>
            </div>
            <Badge tone={s.verificationStatus === 'VERIFIED' ? 'lime' : 'amber'}>{s.verificationStatus}</Badge>
          </div>
          <div>{s.address?.line1}, {s.address?.city} — {s.address?.pincode}</div>
          <div className="flex items-center gap-3">
            <span>Prep: <strong>{s.prepTimeMinutes}m</strong></span>
            <span>Radius: <strong>{s.serviceRadiusKm} km</strong></span>
            <label className="inline-flex items-center gap-1 ml-auto">
              Comm %:
              <input
                type="number"
                defaultValue={s.commissionPercent}
                onBlur={async (e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= 0 && val <= 50 && val !== s.commissionPercent) {
                    try {
                      await api.patch(`/admin/stores/${s._id}`, { commissionPercent: val });
                      qc.invalidateQueries({ queryKey: ['admin-stores'] });
                      onNotice(`Updated commission for ${s.code} to ${val}%`);
                    } catch (err) {
                      onNotice(getErrorMessage(err, 'Could not update commission'));
                    }
                  }
                }}
                className="w-14 h-7 px-2 rounded-lg border border-[#123C2A]/20 text-xs font-bold"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t">
            <Button
              size="xs"
              variant={s.verificationStatus === 'VERIFIED' ? 'outline' : 'secondary'}
              onClick={async () => {
                try {
                  await api.patch(`/admin/stores/${s._id}`, { verificationStatus: s.verificationStatus === 'VERIFIED' ? 'SUSPENDED' : 'VERIFIED' });
                  qc.invalidateQueries({ queryKey: ['admin-stores'] });
                  onNotice(`Store ${s.code} verification toggled.`);
                } catch (err) {
                  onNotice(getErrorMessage(err, 'Could not toggle store verification'));
                }
              }}
            >
              {s.verificationStatus === 'VERIFIED' ? 'Suspend Store' : 'Verify Store'}
            </Button>
            <Button
              size="xs"
              variant={s.isActive ? 'outline' : 'primary'}
              onClick={async () => {
                try {
                  await api.patch(`/admin/stores/${s._id}`, { isActive: !s.isActive });
                  qc.invalidateQueries({ queryKey: ['admin-stores'] });
                  onNotice(`Store ${s.code} ${s.isActive ? 'paused' : 'activated'}.`);
                } catch (err) {
                  onNotice(getErrorMessage(err, 'Could not update store state'));
                }
              }}
            >
              {s.isActive ? 'Pause Active' : 'Activate'}
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function UsersAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data: users } = useQuery({
    queryKey: ['admin-users', roleFilter],
    queryFn: async () => (await api.get<any[]>(`/admin/users${roleFilter !== 'ALL' ? `?role=${roleFilter}` : ''}`)).data,
  });

  const filtered = (users || []).filter(
    (u) => !search.trim() || u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
          {['ALL', 'CUSTOMER', 'DELIVERY_PARTNER', 'STORE_MANAGER', 'STORE_STAFF', 'ADMIN'].map((r) => (
            <button key={r} type="button" onClick={() => setRoleFilter(r)} className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${roleFilter === r ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'}`}>
              {r.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="h-9 px-3 rounded-xl border border-[#123C2A]/15 bg-white text-xs w-full md:w-56" />
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((u: any) => (
          <Card key={u._id} className="p-4 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[#18251C] truncate">{u.name}</div>
                <div className="text-[#778078] truncate">{u.email}</div>
              </div>
              <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Disabled'}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{u.role}</Badge>
              {u.role === 'DELIVERY_PARTNER' && (
                <Badge tone={u.riderProfile?.verificationStatus === 'VERIFIED' ? 'lime' : 'amber'}>
                  {u.riderProfile?.verificationStatus || 'PENDING'}
                </Badge>
              )}
            </div>
            <div className="flex gap-2 pt-1 border-t border-[#123C2A]/8">
              <Button
                size="xs"
                variant="outline"
                onClick={async () => {
                  try {
                    await api.patch(`/admin/users/${u._id}/status`, { isActive: !u.isActive });
                    qc.invalidateQueries({ queryKey: ['admin-users'] });
                    onNotice(`Updated status for ${u.email}`);
                  } catch (err) {
                    onNotice(getErrorMessage(err, 'Could not update user status'));
                  }
                }}
              >
                {u.isActive ? 'Disable' : 'Enable'}
              </Button>
              {u.role === 'DELIVERY_PARTNER' && (
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await api.patch(`/admin/users/${u._id}/status`, { riderVerificationStatus: 'VERIFIED' });
                      qc.invalidateQueries({ queryKey: ['admin-users'] });
                      onNotice(`Rider ${u.name} marked VERIFIED.`);
                    } catch (err) {
                      onNotice(getErrorMessage(err, 'Could not verify rider'));
                    }
                  }}
                >
                  <ShieldCheck className="w-3 h-3" /> Verify Rider
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block p-5 overflow-x-auto">
        <table className="w-full min-w-[680px] text-xs text-left">
          <thead className="text-[#778078] border-b">
            <tr><th className="py-2 pr-3">Name</th><th>Email</th><th>Role</th><th>Status</th><th>Rider Verification</th><th>Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((u: any) => (
              <tr key={u._id}>
                <td className="py-2.5 pr-3 font-bold">{u.name}</td>
                <td>{u.email}</td>
                <td><Badge tone="neutral">{u.role}</Badge></td>
                <td><Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Disabled'}</Badge></td>
                <td>
                  {u.role === 'DELIVERY_PARTNER' ? (
                    <Badge tone={u.riderProfile?.verificationStatus === 'VERIFIED' ? 'lime' : 'amber'}>
                      {u.riderProfile?.verificationStatus || 'PENDING'}
                    </Badge>
                  ) : '—'}
                </td>
                <td className="flex gap-1.5 py-2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await api.patch(`/admin/users/${u._id}/status`, { isActive: !u.isActive });
                        qc.invalidateQueries({ queryKey: ['admin-users'] });
                        onNotice(`Updated status for ${u.email}`);
                      } catch (err) {
                        onNotice(getErrorMessage(err, 'Could not update user status'));
                      }
                    }}
                  >
                    {u.isActive ? 'Disable' : 'Enable'}
                  </Button>
                  {u.role === 'DELIVERY_PARTNER' && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={async () => {
                        try {
                          await api.patch(`/admin/users/${u._id}/status`, { riderVerificationStatus: 'VERIFIED' });
                          qc.invalidateQueries({ queryKey: ['admin-users'] });
                          onNotice(`Rider ${u.name} marked VERIFIED.`);
                        } catch (err) {
                          onNotice(getErrorMessage(err, 'Could not verify rider'));
                        }
                      }}
                    >
                      <ShieldCheck className="w-3 h-3" /> Verify
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export function ZonesAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', city: '', state: '', storeId: '', pincodes: '', baseDeliveryFeePaise: '2500', freeDeliveryThresholdPaise: '39900', surgeMultiplier: '1.0' });
  const { data: zones } = useQuery({ queryKey: ['admin-zones'], queryFn: async () => (await api.get<any[]>('/admin/zones')).data });
  const { data: stores } = useQuery({ queryKey: ['admin-stores'], queryFn: async () => (await api.get<any[]>('/admin/stores')).data });

  async function createZone(e: React.FormEvent) {
    e.preventDefault();
    try {
      const selectedStore = (stores || []).find((s: any) => s._id === form.storeId);
      await api.post('/admin/zones', {
        name: form.name.trim(),
        city: form.city.trim() || selectedStore?.address?.city || form.name.trim(),
        state: form.state.trim() || selectedStore?.address?.state || 'India',
        storeId: form.storeId || undefined,
        pincodes: form.pincodes.split(',').map((p) => p.trim()).filter(Boolean),
        center: selectedStore?.location || { lat: 12.9716, lng: 77.5946 },
        radiusKm: 6,
        baseDeliveryFeePaise: Number(form.baseDeliveryFeePaise) || 2500,
        freeDeliveryThresholdPaise: Number(form.freeDeliveryThresholdPaise) || 39900,
        surgeMultiplier: Number(form.surgeMultiplier) || 1,
      });
      setForm({ name: '', city: '', state: '', storeId: '', pincodes: '', baseDeliveryFeePaise: '2500', freeDeliveryThresholdPaise: '39900', surgeMultiplier: '1.0' });
      qc.invalidateQueries({ queryKey: ['admin-zones'] });
      qc.invalidateQueries({ queryKey: ['admin-stores'] });
      onNotice('New delivery zone created & synced!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not create delivery zone'));
    }
  }

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <Card className="lg:col-span-5 p-5 space-y-3 h-fit">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-1.5"><Plus className="w-4 h-4" /> Add Delivery Zone</h3>
        <form onSubmit={createZone} className="space-y-3">
          <Input label="Zone Name" required placeholder="e.g. Noida Sector 18" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" required placeholder="e.g. Noida" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <Input label="State" required placeholder="e.g. Uttar Pradesh" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </div>
          <Select
            label="Link Serving Store (syncs pincodes)"
            value={form.storeId}
            onChange={(val) => setForm({ ...form, storeId: val })}
            options={[
              { value: '', label: 'Auto-assign active store' },
              ...(stores || []).map((s: any) => ({ value: s._id, label: `${s.name} (${s.address?.city || ''})` })),
            ]}
          />
          <Input label="Pincodes (comma-separated)" required placeholder="201310, 201301" value={form.pincodes} onChange={(e) => setForm({ ...form, pincodes: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Base Fee (paise)" type="number" value={form.baseDeliveryFeePaise} onChange={(e) => setForm({ ...form, baseDeliveryFeePaise: e.target.value })} />
            <Input label="Free Above (paise)" type="number" value={form.freeDeliveryThresholdPaise} onChange={(e) => setForm({ ...form, freeDeliveryThresholdPaise: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Create Zone</Button>
        </form>
      </Card>
      <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4 h-fit">
        {(zones || []).map((z: any) => (
          <Card key={z._id} className="p-4 text-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-sm text-[#123C2A]">{z.name}</span>
              <Badge tone={z.isActive ? 'lime' : 'red'}>{z.isActive ? 'Active' : 'Paused'}</Badge>
            </div>
            <div>{z.city}, {z.state}</div>
            <div>Pincodes: <strong>{z.pincodes?.join(', ')}</strong></div>
            <div>Fee: {formatINR(z.baseDeliveryFeePaise)} • Free ≥ {formatINR(z.freeDeliveryThresholdPaise)} • Surge: {z.surgeMultiplier}×</div>
            <div className="flex gap-2 pt-1">
              <Button size="xs" variant="outline" onClick={async () => {
                try {
                  await api.patch(`/admin/zones/${z._id}`, { isActive: !z.isActive });
                  qc.invalidateQueries({ queryKey: ['admin-zones'] });
                  onNotice(`Zone ${z.name} updated.`);
                } catch (err) {
                  onNotice(getErrorMessage(err, 'Could not toggle zone'));
                }
              }}>
                Toggle
              </Button>
              <Button size="xs" variant="ghost" className="text-red-600 ml-auto" onClick={async () => {
                try {
                  await api.delete(`/admin/zones/${z._id}`);
                  qc.invalidateQueries({ queryKey: ['admin-zones'] });
                  onNotice(`Deleted zone ${z.name}.`);
                } catch (err) {
                  onNotice(getErrorMessage(err, 'Could not delete zone'));
                }
              }}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function LowStockPanel() {
  const { data: items } = useQuery({ queryKey: ['admin-low-stock'], queryFn: async () => (await api.get<any[]>('/admin/inventory/low-stock')).data });
  return (
    <Card className="p-5 overflow-x-auto">
      <h3 className="font-extrabold text-[#123C2A] mb-3">Cross-Store Low-Stock Alerts ({items?.length || 0})</h3>
      <table className="w-full min-w-[540px] text-xs text-left">
        <thead className="text-[#778078] border-b"><tr><th className="py-2">Store</th><th>Product</th><th>SKU</th><th>Available</th><th>Threshold</th></tr></thead>
        <tbody className="divide-y">
          {(items || []).map((row: any) => (
            <tr key={row._id}>
              <td className="py-2.5 font-mono font-bold">{row.storeId?.code || '—'}</td>
              <td className="font-bold">{row.productId?.name || '—'}</td>
              <td className="text-[#778078]">{row.variantSku}</td>
              <td><Badge tone="red">{row.availableQty}</Badge></td>
              <td>{row.lowStockThreshold}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

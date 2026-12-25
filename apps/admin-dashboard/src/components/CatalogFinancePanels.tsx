import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Send, Award, Trash2 } from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, ConfirmDialog, Input, Modal, Select } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function ProductsAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [taxOpen, setTaxOpen] = useState<'category' | 'brand' | null>(null);
  const [taxName, setTaxName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [form, setForm] = useState({ name: '', description: '', categoryId: '', brandId: '', unitLabel: '500 g', mrpRs: '100', sellRs: '85' });

  const { data: products } = useQuery({ queryKey: ['admin-products'], queryFn: async () => (await api.get<any[]>('/admin/products?limit=100')).data });
  const { data: categories } = useQuery({ queryKey: ['admin-categories'], queryFn: async () => (await api.get<any[]>('/admin/categories')).data });
  const { data: brands } = useQuery({ queryKey: ['admin-brands'], queryFn: async () => (await api.get<any[]>('/admin/brands')).data });

  const filtered = (products || []).filter((p) => !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()));

  async function createProduct(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/admin/products', {
        name: form.name,
        description: form.description || form.name,
        categoryId: form.categoryId || categories?.[0]?._id,
        brandId: form.brandId || brands?.[0]?._id,
        unitLabel: form.unitLabel,
        mrpPaise: Math.round(Number(form.mrpRs) * 100),
        sellingPricePaise: Math.round(Number(form.sellRs) * 100),
      });
      setAddOpen(false);
      setForm({ name: '', description: '', categoryId: '', brandId: '', unitLabel: '500 g', mrpRs: '100', sellRs: '85' });
      qc.invalidateQueries({ queryKey: ['admin-products'] });
      onNotice('Product created & stocked across active stores!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not create product'));
    }
  }

  async function createTaxonomy(e: React.FormEvent) {
    e.preventDefault();
    if (!taxOpen || !taxName.trim()) return;
    try {
      await api.post(taxOpen === 'category' ? '/admin/categories' : '/admin/brands', { name: taxName.trim() });
      qc.invalidateQueries({ queryKey: [taxOpen === 'category' ? 'admin-categories' : 'admin-brands'] });
      onNotice(`Added ${taxOpen}: ${taxName.trim()}`);
      setTaxName('');
      setTaxOpen(null);
    } catch (err) {
      onNotice(getErrorMessage(err, `Could not create ${taxOpen}`));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search catalog..." className="h-9 px-3 rounded-xl border border-[#123C2A]/15 bg-white text-xs w-64" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setTaxOpen('category')}><Plus className="w-3.5 h-3.5" /> Category</Button>
          <Button size="sm" variant="outline" onClick={() => setTaxOpen('brand')}><Plus className="w-3.5 h-3.5" /> Brand</Button>
          <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Product</Button>
        </div>
      </div>
      <Card className="p-5 overflow-x-auto">
        <table className="w-full min-w-[580px] text-xs text-left">
          <thead className="text-[#778078] border-b"><tr><th className="py-2 pr-3">Product</th><th>Category</th><th>Brand</th><th>MRP</th><th>Price</th><th>Actions</th></tr></thead>
          <tbody className="divide-y">
            {filtered.map((p: any) => (
              <tr key={p._id}>
                <td className="py-2.5 pr-3 font-bold">{p.name}</td>
                <td>{p.categoryId?.name}</td>
                <td>{p.brandId?.name}</td>
                <td className="line-through text-[#778078]">{formatINR(p.mrpPaise)}</td>
                <td className="font-bold text-[#123C2A]">{formatINR(p.sellingPricePaise)}</td>
                <td className="flex gap-1.5 py-2">
                  <Button
                    size="xs"
                    variant={p.isFeatured ? 'secondary' : 'outline'}
                    onClick={async () => {
                      try {
                        await api.patch(`/admin/products/${p._id}`, { isFeatured: !p.isFeatured });
                        qc.invalidateQueries({ queryKey: ['admin-products'] });
                      } catch (err) {
                        onNotice(getErrorMessage(err, 'Could not update product'));
                      }
                    }}
                  >
                    {p.isFeatured ? 'Featured' : 'Feature'}
                  </Button>
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => setDeleteTarget(p)}
                    className="text-red-500 hover:text-red-700 px-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Master Catalog Product">
        <form onSubmit={createProduct} className="space-y-3">
          <Input label="Product Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Unit Label (e.g. 1 kg, 500 ml)" required value={form.unitLabel} onChange={(e) => setForm({ ...form, unitLabel: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.categoryId || categories?.[0]?._id || ''}
              onChange={(val) => setForm({ ...form, categoryId: val })}
              options={(categories || []).map((c: any) => ({ value: c._id, label: c.name }))}
            />
            <Select
              label="Brand"
              value={form.brandId || brands?.[0]?._id || ''}
              onChange={(val) => setForm({ ...form, brandId: val })}
              options={(brands || []).map((b: any) => ({ value: b._id, label: b.name }))}
            />
            <Input label="MRP (₹)" type="number" required value={form.mrpRs} onChange={(e) => setForm({ ...form, mrpRs: e.target.value })} />
            <Input label="Selling Price (₹)" type="number" required value={form.sellRs} onChange={(e) => setForm({ ...form, sellRs: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Create & Stock Across Stores</Button>
        </form>
      </Modal>
      <Modal open={Boolean(taxOpen)} onClose={() => setTaxOpen(null)} title={taxOpen === 'category' ? 'Create Category' : 'Create Brand'} size="sm">
        <form onSubmit={createTaxonomy} className="space-y-3">
          <Input label={taxOpen === 'category' ? 'Category Name' : 'Brand Name'} required value={taxName} onChange={(e) => setTaxName(e.target.value)} />
          <Button type="submit" className="w-full">Save {taxOpen === 'category' ? 'Category' : 'Brand'}</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove "${deleteTarget?.name || ''}"?`}
        description="This soft-deletes the product from the customer storefront while keeping past order history intact."
        confirmLabel="Remove Product"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await api.delete(`/admin/products/${deleteTarget._id}`);
            qc.invalidateQueries({ queryKey: ['admin-products'] });
            onNotice(`Removed ${deleteTarget.name} from catalog.`);
          } catch (err) {
            onNotice(getErrorMessage(err, 'Could not remove product'));
          } finally {
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}

export function PaymentsPayoutsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [sub, setSub] = useState<'payments' | 'payouts' | 'refunds'>('payments');
  const { data: payments } = useQuery({ queryKey: ['admin-payments'], enabled: sub === 'payments', queryFn: async () => (await api.get<any[]>('/admin/payments')).data });
  const { data: payouts } = useQuery({ queryKey: ['admin-rider-payouts'], enabled: sub === 'payouts', queryFn: async () => (await api.get<any[]>('/admin/rider-payouts')).data });
  const { data: refunds } = useQuery({ queryKey: ['admin-refunds'], enabled: sub === 'refunds', queryFn: async () => (await api.get<any[]>('/admin/refunds')).data });

  return (
    <div className="space-y-4">
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-2 pb-0.5">
        {(['payments', 'payouts', 'refunds'] as const).map((t) => (
          <Button key={t} size="sm" className="shrink-0" variant={sub === t ? 'primary' : 'outline'} onClick={() => setSub(t)}>
            {t === 'payments' ? 'Customer Payments' : t === 'payouts' ? 'Rider Payouts' : 'Refunds'}
          </Button>
        ))}
      </div>

      {sub === 'payments' && (
        <>
          <div className="md:hidden space-y-2.5">
            {(payments || []).map((p: any) => (
              <Card key={p._id} className="p-4 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-bold text-[#123C2A]">{p.orderId?.orderNumber || '—'}</div>
                  <div className="text-[#778078] truncate">{p.customerId?.name || '—'} • {p.method}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold">{formatINR(p.amountPaise)}</div>
                  <Badge tone={p.status === 'CAPTURED' ? 'lime' : 'amber'}>{p.status}</Badge>
                </div>
              </Card>
            ))}
          </div>
          <Card className="hidden md:block p-5 overflow-x-auto">
            <table className="w-full min-w-[580px] text-xs text-left">
              <thead className="text-[#778078] border-b"><tr><th className="py-2">Order</th><th>Customer</th><th>Method</th><th>Provider</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody className="divide-y">
                {(payments || []).map((p: any) => (
                  <tr key={p._id}>
                    <td className="py-2.5 font-mono font-bold">{p.orderId?.orderNumber || '—'}</td>
                    <td>{p.customerId?.name || '—'}</td>
                    <td>{p.method}</td>
                    <td>{p.provider}</td>
                    <td className="font-bold">{formatINR(p.amountPaise)}</td>
                    <td><Badge tone={p.status === 'CAPTURED' ? 'lime' : 'amber'}>{p.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      {sub === 'payouts' && (
        <>
          <div className="md:hidden space-y-2.5">
            {!payouts?.length ? <Card className="p-6 text-center text-xs text-[#778078]">No rider payouts generated yet.</Card> : payouts.map((p: any) => (
              <Card key={p._id} className="p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-[#123C2A]">{p.referenceId}</div>
                    <div className="text-[#778078]">{p.riderId?.name || '—'} • {p.orderId?.orderNumber || '—'}</div>
                  </div>
                  <Badge tone={p.status === 'COMPLETED' ? 'lime' : 'amber'}>{p.status}</Badge>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#123C2A]/8">
                  <span className="font-extrabold">{formatINR(p.amountPaise)}</span>
                  {p.status !== 'COMPLETED' && (
                    <Button size="xs" variant="secondary" onClick={async () => {
                      try {
                        await api.patch(`/admin/rider-payouts/${p._id}`, { status: 'COMPLETED' });
                        qc.invalidateQueries({ queryKey: ['admin-rider-payouts'] });
                        onNotice('Rider payout marked completed!');
                      } catch (err) {
                        onNotice(getErrorMessage(err, 'Could not mark payout completed'));
                      }
                    }}>
                      Mark Paid
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
          <Card className="hidden md:block p-5 overflow-x-auto">
            {!payouts?.length ? <p className="text-xs text-[#778078] py-6 text-center">No rider payouts generated yet.</p> : (
              <table className="w-full min-w-[580px] text-xs text-left">
                <thead className="text-[#778078] border-b"><tr><th className="py-2">Ref ID</th><th>Rider</th><th>Order</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                <tbody className="divide-y">
                  {payouts.map((p: any) => (
                    <tr key={p._id}>
                      <td className="py-2.5 font-mono font-bold">{p.referenceId}</td>
                      <td>{p.riderId?.name || '—'}</td>
                      <td>{p.orderId?.orderNumber || '—'}</td>
                      <td className="font-bold">{formatINR(p.amountPaise)}</td>
                      <td><Badge tone={p.status === 'COMPLETED' ? 'lime' : 'amber'}>{p.status}</Badge></td>
                      <td>
                        {p.status !== 'COMPLETED' && (
                          <Button size="xs" variant="secondary" onClick={async () => {
                            try {
                              await api.patch(`/admin/rider-payouts/${p._id}`, { status: 'COMPLETED' });
                              qc.invalidateQueries({ queryKey: ['admin-rider-payouts'] });
                              onNotice('Rider payout marked completed!');
                            } catch (err) {
                              onNotice(getErrorMessage(err, 'Could not mark payout completed'));
                            }
                          }}>
                            Mark Paid
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}

      {sub === 'refunds' && (
        <Card className="p-5 space-y-2">
          {!refunds?.length ? <p className="text-xs text-[#778078]">No refund requests.</p> : refunds.map((r: any) => (
            <div key={r._id} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs">
              <div><strong>{r.orderId?.orderNumber}</strong> • {r.reason}</div>
              <div className="flex items-center gap-2">
                <span className="font-bold">{formatINR(r.amountPaise)}</span>
                {r.status === 'PENDING' ? (
                  <Button size="xs" onClick={async () => {
                    try {
                      await api.post(`/admin/refunds/${r._id}/process`);
                      qc.invalidateQueries({ queryKey: ['admin-refunds'] });
                      onNotice('Refund credited to wallet.');
                    } catch (err) {
                      onNotice(getErrorMessage(err, 'Could not process refund'));
                    }
                  }}>
                    Process to Wallet
                  </Button>
                ) : <Badge tone="green">{r.status}</Badge>}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export function IncentivesAdminPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: '', description: '', targetDeliveries: '10', rewardRs: '300', period: 'DAILY' });
  const { data: list } = useQuery({ queryKey: ['admin-incentives'], queryFn: async () => (await api.get<any[]>('/admin/incentives')).data });

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card className="p-5 space-y-3 h-fit">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Award className="w-4 h-4" /> Create Rider Incentive</h3>
        <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Input label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <Input label="Target Trips" type="number" value={form.targetDeliveries} onChange={(e) => setForm({ ...form, targetDeliveries: e.target.value })} />
          <Input label="Reward (₹)" type="number" value={form.rewardRs} onChange={(e) => setForm({ ...form, rewardRs: e.target.value })} />
          <Select
            label="Period"
            value={form.period}
            onChange={(val) => setForm({ ...form, period: val })}
            options={[
              { value: 'DAILY', label: 'DAILY' },
              { value: 'WEEKLY', label: 'WEEKLY' },
            ]}
          />
        </div>
        <Button onClick={async () => {
          try {
            await api.post('/admin/incentives', {
              title: form.title,
              description: form.description,
              targetDeliveries: Number(form.targetDeliveries),
              rewardPaise: Math.round(Number(form.rewardRs) * 100),
              period: form.period,
            });
            setForm({ title: '', description: '', targetDeliveries: '10', rewardRs: '300', period: 'DAILY' });
            qc.invalidateQueries({ queryKey: ['admin-incentives'] });
            onNotice('Incentive published to Rider App!');
          } catch (err) {
            onNotice(getErrorMessage(err, 'Could not publish incentive'));
          }
        }}>Publish Incentive</Button>
      </Card>
      <div className="space-y-2.5">
        {(list || []).map((inc: any) => (
          <Card key={inc._id} className="p-4 flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-[#123C2A]">{inc.title}</div>
              <div className="text-[#778078]">{inc.targetDeliveries} trips ({inc.period}) • {formatINR(inc.rewardPaise)}</div>
            </div>
            <Button size="xs" variant={inc.isActive ? 'secondary' : 'outline'} onClick={async () => {
              try {
                await api.patch(`/admin/incentives/${inc._id}`, { isActive: !inc.isActive });
                qc.invalidateQueries({ queryKey: ['admin-incentives'] });
              } catch (err) {
                onNotice(getErrorMessage(err, 'Could not toggle incentive'));
              }
            }}>
              {inc.isActive ? 'Active' : 'Paused'}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function BroadcastPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const [form, setForm] = useState({ title: '', message: '', targetRole: 'CUSTOMER' });
  const [sending, setSending] = useState(false);

  return (
    <Card className="p-6 max-w-xl space-y-4">
      <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Send className="w-4 h-4" /> Send Broadcast Notification</h3>
      <Select
        label="Audience"
        value={form.targetRole}
        onChange={(val) => setForm({ ...form, targetRole: val })}
        options={[
          { value: 'CUSTOMER', label: 'All Customers' },
          { value: 'DELIVERY_PARTNER', label: 'All Delivery Partners' },
          { value: 'STORE_MANAGER', label: 'All Store Managers' },
        ]}
      />
      <Input label="Notification Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <textarea rows={3} placeholder="Write announcement..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-xs" />
      <Button
        loading={sending}
        disabled={!form.title || !form.message}
        onClick={async () => {
          setSending(true);
          try {
            const res = await api.post<any>('/admin/notifications/broadcast', form);
            setForm({ ...form, title: '', message: '' });
            onNotice(`Broadcast delivered to ${res.data.sentCount} user(s)!`);
          } catch (err) {
            onNotice(getErrorMessage(err, 'Broadcast failed'));
          } finally {
            setSending(false);
          }
        }}
      >
        Send Broadcast Now
      </Button>
    </Card>
  );
}

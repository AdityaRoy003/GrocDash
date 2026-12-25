import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck, Plus, CheckCircle2, Sparkles, History, ArrowRight, Trash2, Send } from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, Input, Modal, Select, Skeleton, StatCard, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function SuppliersPOPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [sub, setSub] = useState<'pos' | 'suppliers'>('pos');
  const [supModal, setSupModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', contactName: '', phone: '', email: '', gstNumber: '', paymentTerms: 'Net 15' });
  const [poForm, setPoForm] = useState({ supplierId: '', productId: '', variantSku: '', qty: '20', unitCostRs: '', batchNumber: '', expiryDate: '' });
  const [busy, setBusy] = useState(false);

  const { data: suppliers, isLoading: supLoading } = useQuery({ queryKey: ['store-suppliers'], queryFn: async () => (await api.get<any[]>('/store/suppliers')).data });
  const { data: pos, isLoading: poLoading } = useQuery({ queryKey: ['store-pos'], queryFn: async () => (await api.get<any[]>('/store/purchase-orders')).data });
  const { data: invData } = useQuery({ queryKey: ['store-inventory', false], queryFn: async () => (await api.get<any>('/store/inventory?limit=100')).data });
  const invItems: any[] = invData?.items || [];

  async function createSupplier(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/store/suppliers', supForm);
      setSupModal(false);
      setSupForm({ name: '', contactName: '', phone: '', email: '', gstNumber: '', paymentTerms: 'Net 15' });
      qc.invalidateQueries({ queryKey: ['store-suppliers'] });
      onNotice('Supplier added!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not add supplier'));
    } finally {
      setBusy(false);
    }
  }

  async function createPO(e: React.FormEvent) {
    e.preventDefault();
    const chosen = invItems.find((r) => `${r.productId?._id}:${r.variantSku}` === poForm.variantSku) || invItems[0];
    if (!chosen) return onNotice('Stock a product first before creating a purchase order.');
    setBusy(true);
    try {
      await api.post('/store/purchase-orders', {
        supplierId: poForm.supplierId || suppliers?.[0]?._id,
        items: [
          {
            productId: chosen.productId._id,
            variantSku: chosen.variantSku,
            qty: Number(poForm.qty) || 20,
            unitCostPaise: poForm.unitCostRs ? Math.round(Number(poForm.unitCostRs) * 100) : Math.round(chosen.sellingPricePaise * 0.78),
            batchNumber: poForm.batchNumber || undefined,
            expiryDate: poForm.expiryDate || undefined,
          },
        ],
      });
      setPoModal(false);
      setPoForm({ supplierId: '', productId: '', variantSku: '', qty: '20', unitCostRs: '', batchNumber: '', expiryDate: '' });
      qc.invalidateQueries({ queryKey: ['store-pos'] });
      onNotice('Purchase order created!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not create PO'));
    } finally {
      setBusy(false);
    }
  }

  async function receivePO(poId: string) {
    try {
      await api.post(`/store/purchase-orders/${poId}/receive`, {});
      qc.invalidateQueries({ queryKey: ['store-pos'] });
      qc.invalidateQueries({ queryKey: ['store-inventory'] });
      qc.invalidateQueries({ queryKey: ['store-batches'] });
      qc.invalidateQueries({ queryKey: ['store-movements'] });
      onNotice('Stock received! Inventory, batches & movement ledger updated.');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not receive PO'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button size="sm" variant={sub === 'pos' ? 'primary' : 'outline'} onClick={() => setSub('pos')}>Purchase Orders ({pos?.length ?? 0})</Button>
          <Button size="sm" variant={sub === 'suppliers' ? 'primary' : 'outline'} onClick={() => setSub('suppliers')}>Suppliers ({suppliers?.length ?? 0})</Button>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setSupModal(true)}><Plus className="w-3.5 h-3.5" /> Supplier</Button>
          <Button size="sm" disabled={!suppliers?.length} onClick={() => setPoModal(true)}><Plus className="w-3.5 h-3.5" /> Create PO</Button>
        </div>
      </div>

      {sub === 'pos' ? (
        poLoading ? <Skeleton className="h-44" /> : !pos?.length ? (
          <Card className="p-8 text-center text-xs text-[#778078]">
            {suppliers?.length ? 'No purchase orders yet. Click "Create PO" to restock from a supplier.' : 'Add a supplier first, then create Purchase Orders to track stock receiving.'}
          </Card>
        ) : (
          <div className="grid gap-3">
            {pos.map((po: any) => (
              <Card key={po._id} className="p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-[#123C2A]">{po.poNumber}</span>
                    <Badge tone={po.status === 'RECEIVED' ? 'lime' : po.status === 'CANCELLED' ? 'red' : 'amber'}>{po.status}</Badge>
                  </div>
                  <span className="font-extrabold text-[#123C2A]">{formatINR(po.totalCostPaise)}</span>
                </div>
                <div className="text-[#556058]">
                  Supplier: <strong>{po.supplierId?.name || 'Supplier'}</strong> • {po.items?.map((i: any) => `${i.qty}× ${i.name}`).join(', ')}
                </div>
                {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
                  <Button size="xs" variant="secondary" onClick={() => receivePO(po._id)}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Receive Stock & Update Inventory
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )
      ) : supLoading ? <Skeleton className="h-44" /> : !suppliers?.length ? (
        <Card className="p-8 text-center text-xs text-[#778078]">No suppliers added yet.</Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-3.5">
          {suppliers.map((s: any) => (
            <Card key={s._id} className="p-4 text-xs space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-extrabold text-sm text-[#123C2A] flex items-center gap-1.5"><Truck className="w-4 h-4" /> {s.name}</div>
                  <div className="text-[#778078]">{s.contactName || '—'} • {s.phone || s.email || 'No contact'}</div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${s.name}`}
                  onClick={async () => {
                    await api.delete(`/store/suppliers/${s._id}`);
                    qc.invalidateQueries({ queryKey: ['store-suppliers'] });
                    onNotice(`Removed supplier ${s.name}`);
                  }}
                  className="text-red-500 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <Badge tone="neutral">{s.paymentTerms}</Badge>
                {s.gstNumber && <Badge tone="green">GST: {s.gstNumber}</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={supModal} onClose={() => setSupModal(false)} title="Add Store Supplier">
        <form onSubmit={createSupplier} className="space-y-3">
          <Input label="Supplier Name" required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Contact Person" value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} />
            <Input label="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
            <Input label="GST Number" value={supForm.gstNumber} onChange={(e) => setSupForm({ ...supForm, gstNumber: e.target.value.toUpperCase() })} />
          </div>
          <Input label="Payment Terms" value={supForm.paymentTerms} onChange={(e) => setSupForm({ ...supForm, paymentTerms: e.target.value })} />
          <Button type="submit" className="w-full" loading={busy}>Save Supplier</Button>
        </form>
      </Modal>

      <Modal open={poModal} onClose={() => setPoModal(false)} title="Create Purchase Order">
        <form onSubmit={createPO} className="space-y-3">
          <Select
            label="Supplier"
            value={poForm.supplierId || suppliers?.[0]?._id || ''}
            onChange={(val) => setPoForm({ ...poForm, supplierId: val })}
            options={(suppliers || []).map((s: any) => ({ value: s._id, label: s.name }))}
          />
          <Select
            label="Product / SKU"
            value={poForm.variantSku || (invItems[0] ? `${invItems[0].productId?._id}:${invItems[0].variantSku}` : '')}
            onChange={(val) => setPoForm({ ...poForm, variantSku: val })}
            options={invItems.map((r: any) => ({ value: `${r.productId?._id}:${r.variantSku}`, label: `${r.productId?.name} (${r.variantSku})` }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Order Qty" type="number" required value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} />
            <Input label="Unit Cost (₹, opt)" type="number" value={poForm.unitCostRs} onChange={(e) => setPoForm({ ...poForm, unitCostRs: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Batch # (opt)" value={poForm.batchNumber} onChange={(e) => setPoForm({ ...poForm, batchNumber: e.target.value })} />
            <Input label="Expiry Date (opt)" type="date" value={poForm.expiryDate} onChange={(e) => setPoForm({ ...poForm, expiryDate: e.target.value })} />
          </div>
          <Button type="submit" className="w-full" loading={busy}>Create Purchase Order</Button>
        </form>
      </Modal>
    </div>
  );
}

export function AIInventoryPanel({ onJump }: { onJump: (tab: string) => void }) {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['store-ai-inventory', asked],
    queryFn: async () => (await api.get<any>(`/store/ai-inventory${asked ? `?q=${encodeURIComponent(asked)}` : ''}`)).data,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  const s = data?.summary || {};

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-3">
        <h2 className="font-extrabold text-[#123C2A] text-sm flex items-center gap-2"><Sparkles className="w-4 h-4" /> AI Store Inventory Assistant</h2>
        <form onSubmit={(e) => { e.preventDefault(); setAsked(question.trim()); }} className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder='Ask: "Which products are running low?", "Expiring next week?", "Inventory value?"'
            className="flex-1 h-10 px-3.5 rounded-xl border border-[#123C2A]/15 text-xs bg-[#F4F6F1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
          />
          <Button type="submit" size="sm"><Send className="w-3.5 h-3.5" /> Ask</Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {['Which products are running low?', 'Expiring next week?', 'What is my inventory value?', 'Slow moving products?'].map((q) => (
            <button key={q} type="button" onClick={() => { setQuestion(q); setAsked(q); }} className="px-2.5 py-1 rounded-full bg-[#F4F6F1] hover:bg-[#A8E64C]/30 text-[11px] font-semibold text-[#123C2A] cursor-pointer">
              {q}
            </button>
          ))}
        </div>
        {data?.answer && <StatusBanner tone="green">{data.answer}</StatusBanner>}
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Inventory Value" value={formatINR(s.totalValuePaise ?? 0)} sublabel={`${s.totalSkus ?? 0} SKUs`} accent="green" />
        <StatCard label="Low / Out of Stock" value={`${s.lowStockCount ?? 0} / ${s.outOfStockCount ?? 0}`} accent="red" />
        <StatCard label="Expiring ≤ 14d" value={s.expiringSoonCount ?? 0} accent="amber" />
        <StatCard label="Slow-Moving SKUs" value={s.slowMovingCount ?? 0} accent="lime" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-[#123C2A] text-sm">Reorder Suggestions (30d Velocity)</h3>
            <Button size="xs" variant="outline" onClick={() => onJump('suppliers')}>Create PO <ArrowRight className="w-3.5 h-3.5" /></Button>
          </div>
          {!(data?.reorderSuggestions || []).length ? (
            <p className="text-xs text-[#778078] py-4">All SKUs are comfortably stocked.</p>
          ) : (
            data.reorderSuggestions.map((r: any) => (
              <div key={r.variantSku} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold truncate">{r.name}</div>
                  <div className="text-[#778078]">Have: {r.availableQty} • Sold 30d: {r.soldLast30d}</div>
                </div>
                <Badge tone="amber">Order {r.suggestedQty}</Badge>
              </div>
            ))
          )}
        </Card>

        <Card className="p-4 sm:p-5 space-y-2.5">
          <h3 className="font-extrabold text-[#123C2A] text-sm">Slow-Moving Stock (≤1 sold in 30d)</h3>
          {!(data?.slowMoving || []).length ? (
            <p className="text-xs text-[#778078] py-4">No slow-moving SKUs detected.</p>
          ) : (
            data.slowMoving.map((r: any) => (
              <div key={r.variantSku} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold truncate">{r.name}</div>
                  <div className="text-[#778078]">{r.variantSku}</div>
                </div>
                <Badge tone="neutral">{r.availableQty} in stock</Badge>
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}

export function AuditMovementsPanel() {
  const [sub, setSub] = useState<'movements' | 'audit'>('movements');
  const { data: movements } = useQuery({ queryKey: ['store-movements'], enabled: sub === 'movements', queryFn: async () => (await api.get<any[]>('/store/stock-movements')).data });
  const { data: logs } = useQuery({ queryKey: ['store-audit-logs'], enabled: sub === 'audit', queryFn: async () => (await api.get<any[]>('/store/audit-logs')).data });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button size="sm" variant={sub === 'movements' ? 'primary' : 'outline'} onClick={() => setSub('movements')}>Stock Movement Ledger</Button>
        <Button size="sm" variant={sub === 'audit' ? 'primary' : 'outline'} onClick={() => setSub('audit')}>Store Audit Logs</Button>
      </div>

      {sub === 'movements' ? (
        <Card className="p-4 sm:p-5 space-y-2 max-h-[540px] overflow-y-auto">
          {!(movements || []).length ? (
            <p className="text-xs text-[#778078] py-6 text-center">No stock movements logged yet. Adjust stock, create a batch, or receive a PO.</p>
          ) : (
            movements!.map((m: any) => (
              <div key={m._id} className="p-3 rounded-xl bg-[#F4F6F1] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#123C2A]">{m.productId?.name || m.variantSku} <Badge tone="neutral" className="ml-1">{m.type}</Badge></div>
                  <div className="text-[#778078]">{m.reason} • {m.actorEmail || 'staff'}</div>
                </div>
                <div className="text-right">
                  <div className={`font-extrabold ${m.delta >= 0 ? 'text-[#1f6a45]' : 'text-red-600'}`}>{m.delta >= 0 ? `+${m.delta}` : m.delta}</div>
                  <div className="text-[10px] text-[#778078]">Bal: {m.qtyAfter}</div>
                </div>
              </div>
            ))
          )}
        </Card>
      ) : (
        <Card className="p-4 sm:p-5 space-y-2 max-h-[540px] overflow-y-auto">
          {!(logs || []).length ? (
            <p className="text-xs text-[#778078] py-6 text-center"><History className="w-5 h-5 mx-auto mb-1 opacity-50" />No audit entries yet.</p>
          ) : (
            logs!.map((l: any) => (
              <div key={l._id} className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs flex flex-wrap justify-between gap-2">
                <span><strong>{l.action}</strong> on {l.entity} ({l.actorRole || 'staff'})</span>
                <span className="text-[#778078]">{new Date(l.createdAt).toLocaleString('en-IN')}</span>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}

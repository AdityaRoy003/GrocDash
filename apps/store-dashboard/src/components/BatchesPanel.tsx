import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, ConfirmDialog, Input, Modal, Select } from '@grocdash/ui';
import { api } from '../lib/api';

export function BatchesPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'expired' | '7d' | '14d' | '30d'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [writeoffTarget, setWriteoffTarget] = useState<any>(null);
  const [form, setForm] = useState({ variantKey: '', batchNumber: '', quantity: '20', expiryDate: '', costRs: '' });

  const { data: batches } = useQuery({
    queryKey: ['store-batches'],
    queryFn: async () => (await api.get<any[]>('/store/batches')).data,
  });

  const { data: invData } = useQuery({
    queryKey: ['store-inventory', false],
    enabled: createOpen,
    queryFn: async () => (await api.get<any>('/store/inventory?limit=100')).data,
  });
  const invItems: any[] = invData?.items || [];

  // FEFO: earliest non-expired batch per SKU gets PICK FIRST badge
  const fefoWinner = new Set<string>();
  const seenSku = new Set<string>();
  for (const b of batches || []) {
    const daysLeft = b.expiryDate ? Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400_000) : 9999;
    if (b.remainingQty > 0 && daysLeft > 0 && !seenSku.has(b.variantSku)) {
      seenSku.add(b.variantSku);
      fefoWinner.add(String(b._id));
    }
  }

  const filtered = (batches || []).filter((b) => {
    const daysLeft = b.expiryDate ? Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400_000) : null;
    if (filter === 'expired') return daysLeft !== null && daysLeft <= 0;
    if (filter === '7d') return daysLeft !== null && daysLeft > 0 && daysLeft <= 7;
    if (filter === '14d') return daysLeft !== null && daysLeft > 0 && daysLeft <= 14;
    if (filter === '30d') return daysLeft !== null && daysLeft > 0 && daysLeft <= 30;
    return true;
  });

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    const chosen = invItems.find((r) => `${r.productId?._id}:${r.variantSku}` === form.variantKey) || invItems[0];
    if (!chosen) return onNotice('Stock a product first.');
    try {
      await api.post('/store/batches', {
        productId: chosen.productId._id,
        variantSku: chosen.variantSku,
        batchNumber: form.batchNumber,
        quantity: Number(form.quantity) || 10,
        expiryDate: form.expiryDate || undefined,
        costPricePaise: form.costRs ? Math.round(Number(form.costRs) * 100) : 0,
      });
      setCreateOpen(false);
      setForm({ variantKey: '', batchNumber: '', quantity: '20', expiryDate: '', costRs: '' });
      qc.invalidateQueries({ queryKey: ['store-batches'] });
      qc.invalidateQueries({ queryKey: ['store-inventory'] });
      onNotice('Batch created & stock incremented!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not create batch'));
    }
  }

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-extrabold text-[#123C2A] flex items-center gap-2">
            <CalendarClock className="w-5 h-5" /> FEFO Batch & Expiry Tracker
          </h2>
          <p className="text-[11px] text-[#778078]">First Expired, First Out — earliest valid batch is marked PICK FIRST.</p>
        </div>
        <Button size="xs" onClick={() => setCreateOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Batch</Button>
      </div>

      <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
        {[
          { id: 'all', label: 'All Batches' },
          { id: 'expired', label: 'Expired' },
          { id: '7d', label: '≤ 7 days' },
          { id: '14d', label: '≤ 14 days' },
          { id: '30d', label: '≤ 30 days' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
              filter === f.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!filtered.length ? (
        <p className="text-xs text-[#778078] py-8 text-center">No batches match this filter.</p>
      ) : (
        <>
          <div className="md:hidden space-y-2.5">
            {filtered.map((b: any) => {
              const daysLeft = b.expiryDate ? Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400_000) : null;
              const tone = daysLeft === null ? 'neutral' : daysLeft <= 0 || daysLeft <= 7 ? 'red' : daysLeft <= 14 ? 'amber' : 'green';
              return (
                <div key={b._id} className="p-3.5 rounded-2xl bg-[#F4F6F1] text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#123C2A] flex items-center gap-1.5">
                        {b.batchNumber}
                        {fefoWinner.has(String(b._id)) && <Badge tone="lime">PICK FIRST</Badge>}
                      </div>
                      <div className="font-bold mt-0.5">{b.productId?.name || b.variantSku}</div>
                    </div>
                    <Badge tone={tone}>{daysLeft === null ? 'No expiry' : daysLeft <= 0 ? 'EXPIRED' : `${daysLeft}d left`}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Qty: <strong>{b.remainingQty}/{b.quantity}</strong></span>
                    {b.remainingQty > 0 && (
                      <Button size="xs" variant="outline" className="text-red-600" onClick={() => setWriteoffTarget(b)}>
                        <Trash2 className="w-3 h-3" /> Write-off
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[600px] text-xs text-left">
              <thead className="text-[#778078] border-b">
                <tr><th className="py-2 pr-3">Batch #</th><th className="py-2 pr-3">Product / SKU</th><th className="py-2 pr-3">Remaining</th><th className="py-2 pr-3">Expiry / FEFO</th><th className="py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((b: any) => {
                  const daysLeft = b.expiryDate ? Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400_000) : null;
                  const tone = daysLeft === null ? 'neutral' : daysLeft <= 0 || daysLeft <= 7 ? 'red' : daysLeft <= 14 ? 'amber' : 'green';
                  return (
                    <tr key={b._id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#123C2A]">{b.batchNumber}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold">{b.productId?.name || b.variantSku}</div>
                        <div className="text-[10px] text-[#778078]">{b.variantSku}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-bold">{b.remainingQty} / {b.quantity}</td>
                      <td className="py-2.5 pr-3 flex items-center gap-1.5">
                        <Badge tone={tone}>{daysLeft === null ? 'No expiry' : daysLeft <= 0 ? 'EXPIRED' : `${daysLeft}d left`}</Badge>
                        {fefoWinner.has(String(b._id)) && <Badge tone="lime">PICK FIRST</Badge>}
                      </td>
                      <td className="py-2.5">
                        {b.remainingQty > 0 && (
                          <Button size="xs" variant="outline" className="text-red-600" onClick={() => setWriteoffTarget(b)}>
                            <Trash2 className="w-3 h-3" /> Write-off
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Receive New Batch (FEFO)">
        <form onSubmit={createBatch} className="space-y-3">
          <Select
            label="Product / SKU"
            value={form.variantKey || (invItems[0] ? `${invItems[0].productId?._id}:${invItems[0].variantSku}` : '')}
            onChange={(val) => setForm({ ...form, variantKey: val })}
            options={invItems.map((r: any) => ({ value: `${r.productId?._id}:${r.variantSku}`, label: `${r.productId?.name} (${r.variantSku})` }))}
          />
          <Input label="Batch Number" required placeholder="BCH-2026-01" value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <Input label="Expiry Date" type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Save Batch & Add Stock</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(writeoffTarget)}
        onClose={() => setWriteoffTarget(null)}
        title={`Write off batch ${writeoffTarget?.batchNumber || ''}?`}
        description="Deducts remaining expired/damaged units from store inventory and records the stock movement."
        confirmLabel="Confirm Write-off"
        reasonLabel="Reason"
        reasonPlaceholder="Expired / damaged packaging"
        onConfirm={async (reason) => {
          if (!writeoffTarget) return;
          try {
            const qty = Math.min(writeoffTarget.remainingQty, writeoffTarget.remainingQty);
            await api.post(`/store/batches/${writeoffTarget._id}/writeoff`, { qty, reason: reason || 'Expired / wastage write-off' });
            qc.invalidateQueries({ queryKey: ['store-batches'] });
            qc.invalidateQueries({ queryKey: ['store-inventory'] });
            qc.invalidateQueries({ queryKey: ['store-movements'] });
            onNotice(`Wrote off ${qty} unit(s) from batch ${writeoffTarget.batchNumber}.`);
          } catch (err) {
            onNotice(getErrorMessage(err, 'Could not write off batch'));
          } finally {
            setWriteoffTarget(null);
          }
        }}
      />
    </Card>
  );
}

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Skeleton } from '@grocdash/ui';
import { api } from '../lib/api';

export function StockTransfersPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [toStoreId, setToStoreId] = useState('');
  const [sku, setSku] = useState('');
  const [qty, setQty] = useState('10');
  const [notes, setNotes] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['store-transfers'],
    queryFn: async () => (await api.get<any>('/store/transfers')).data,
  });

  const { data: inv } = useQuery({
    queryKey: ['store-inventory-transfer-pick'],
    queryFn: async () => (await api.get<any>('/store/inventory?limit=50')).data,
  });

  async function createTransfer(e: React.FormEvent) {
    e.preventDefault();
    const row = (inv?.items || []).find((r: any) => r.variantSku === sku);
    if (!toStoreId || !row) return onNotice('Select a destination store and SKU.');
    await api.post('/store/transfers', {
      toStoreId,
      notes,
      items: [{ productId: row.productId?._id || row.productId, variantSku: row.variantSku, productName: row.productId?.name || row.variantSku, quantity: Number(qty) || 1 }],
    });
    setNotes('');
    qc.invalidateQueries({ queryKey: ['store-transfers'] });
    onNotice('Stock transfer requested!');
  }

  if (isLoading) return <Skeleton className="h-48" />;
  const stores = data?.stores || [];
  const transfers = data?.transfers || [];

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <ArrowLeftRight className="w-4 h-4" /> Multi-Store Stock Transfer
        </h3>
        <form onSubmit={createTransfer} className="grid sm:grid-cols-4 gap-2 items-end text-xs">
          <Select
            label="Destination Store"
            value={toStoreId}
            onChange={setToStoreId}
            options={[{ value: '', label: 'Select store…' }, ...stores.map((s: any) => ({ value: s._id, label: `${s.name} (${s.code})` }))]}
          />
          <Select
            label="Product SKU"
            value={sku}
            onChange={setSku}
            options={[{ value: '', label: 'Select SKU…' }, ...(inv?.items || []).map((r: any) => ({ value: r.variantSku, label: `${r.productId?.name || r.variantSku} (${r.availableQty})` }))]}
          />
          <Input label="Qty" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
          <Button type="submit" size="sm">Request Transfer</Button>
        </form>
      </Card>

      <Card className="p-5 space-y-2.5 text-xs">
        <h4 className="font-extrabold text-[#123C2A]">Transfer History ({transfers.length})</h4>
        {transfers.length === 0 ? (
          <p className="text-[#778078] py-4 text-center">No inter-store stock transfers yet.</p>
        ) : (
          transfers.map((t: any) => (
            <div key={t._id} className="p-3 rounded-xl bg-[#F4F6F1] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#123C2A]">{t.transferNumber}: {t.fromStoreId?.name} → {t.toStoreId?.name}</div>
                <div className="text-[11px] text-[#556058]">
                  {(t.items || []).map((i: any) => `${i.quantity}× ${i.productName}`).join(', ')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={t.status === 'RECEIVED' ? 'green' : t.status === 'DISPATCHED' ? 'amber' : 'neutral'}>{t.status}</Badge>
                {t.status === 'REQUESTED' && (
                  <Button size="xs" onClick={async () => { await api.patch(`/store/transfers/${t._id}/status`, { status: 'DISPATCHED' }); qc.invalidateQueries({ queryKey: ['store-transfers'] }); }}>
                    Dispatch
                  </Button>
                )}
                {t.status === 'DISPATCHED' && (
                  <Button size="xs" variant="secondary" onClick={async () => { await api.patch(`/store/transfers/${t._id}/status`, { status: 'RECEIVED' }); qc.invalidateQueries({ queryKey: ['store-transfers'] }); }}>
                    Confirm Receipt
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

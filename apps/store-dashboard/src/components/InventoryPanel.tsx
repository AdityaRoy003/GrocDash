import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, AlertTriangle, Download } from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, Input, Modal } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function InventoryPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [adjustItem, setAdjustItem] = useState<any>(null);
  const [adjustForm, setAdjustForm] = useState({ delta: '20', sellingPriceRs: '', mrpRs: '', lowStockThreshold: '8', batchNumber: '', expiryDate: '' });
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');

  const { data: invData } = useQuery({
    queryKey: ['store-inventory', onlyLow],
    queryFn: async () => (await api.get<any>(`/store/inventory?limit=100${onlyLow ? '&lowStock=true' : ''}`)).data,
  });

  const { data: catalog } = useQuery({
    queryKey: ['store-catalog-avail', catalogSearch],
    enabled: catalogOpen,
    queryFn: async () => (await api.get<any[]>(`/store/catalog/available?q=${encodeURIComponent(catalogSearch)}`)).data,
  });

  const rows = (invData?.items || []).filter(
    (r: any) =>
      !search.trim() ||
      (r.productId?.name || '').toLowerCase().includes(search.toLowerCase()) ||
      r.variantSku.toLowerCase().includes(search.toLowerCase()) ||
      (r.aisle || '').toLowerCase().includes(search.toLowerCase())
  );

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustItem) return;
    try {
      await api.post('/store/inventory/adjust', {
        productId: adjustItem.productId._id,
        variantSku: adjustItem.variantSku,
        delta: Number(adjustForm.delta) || 0,
        sellingPricePaise: adjustForm.sellingPriceRs ? Math.round(Number(adjustForm.sellingPriceRs) * 100) : undefined,
        mrpPaise: adjustForm.mrpRs ? Math.round(Number(adjustForm.mrpRs) * 100) : undefined,
        lowStockThreshold: Number(adjustForm.lowStockThreshold) || 8,
        batchNumber: adjustForm.batchNumber || undefined,
        expiryDate: adjustForm.expiryDate || undefined,
        reason: 'Manual store adjustment',
      });
      setAdjustItem(null);
      qc.invalidateQueries({ queryKey: ['store-inventory'] });
      qc.invalidateQueries({ queryKey: ['store-batches'] });
      qc.invalidateQueries({ queryKey: ['store-movements'] });
      qc.invalidateQueries({ queryKey: ['store-analytics'] });
      onNotice('Inventory updated & price-drop alerts checked.');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not adjust inventory'));
    }
  }

  async function addFromCatalog(product: any, variant: any) {
    try {
      await api.post('/store/inventory/add-product', {
        productId: product._id,
        variantSku: variant.sku,
        availableQty: 25,
        sellingPricePaise: variant.sellingPricePaise,
        mrpPaise: variant.mrpPaise,
        aisle: 'A1',
      });
      qc.invalidateQueries({ queryKey: ['store-inventory'] });
      qc.invalidateQueries({ queryKey: ['store-catalog-avail'] });
      onNotice(`Added ${product.name} (${variant.label}) to your store!`);
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not add product'));
    }
  }

  async function toggleAvailable(row: any) {
    try {
      await api.patch(`/store/inventory/${row._id}/toggle`, { isAvailable: !row.isAvailable });
      qc.invalidateQueries({ queryKey: ['store-inventory'] });
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not toggle visibility'));
    }
  }

  function exportCsv() {
    const csvRows = [
      ['Product', 'SKU', 'Aisle', 'Available', 'Reserved', 'MRP (INR)', 'Selling Price (INR)', 'Visible'],
      ...rows.map((r: any) => [
        `"${(r.productId?.name || '').replace(/"/g, '""')}"`,
        r.variantSku,
        r.aisle || 'A1',
        r.availableQty,
        r.reservedQty,
        (r.mrpPaise / 100).toFixed(2),
        (r.sellingPricePaise / 100).toFixed(2),
        r.isAvailable ? 'LIVE' : 'HIDDEN',
      ]),
    ];
    const blob = new Blob([csvRows.map((x) => x.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grocdash-store-inventory.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-extrabold text-[#123C2A]">Store-Specific Inventory ({rows.length} SKUs)</h2>
          <p className="text-[11px] text-[#778078]">Lowering selling price automatically notifies watching customers.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#778078] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, aisle"
              className="h-9 pl-8 pr-3 rounded-xl border border-[#123C2A]/15 text-xs"
            />
          </div>
          <Button size="xs" variant={onlyLow ? 'accent' : 'outline'} onClick={() => setOnlyLow((v) => !v)}>
            <AlertTriangle className="w-3.5 h-3.5" /> Low Stock
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={async () => {
              try {
                const lowRows = (invData?.items || []).filter((r: any) => r.availableQty <= (r.lowStockThreshold || 8));
                if (!lowRows.length) return onNotice('All SKUs are healthy — no low-stock items to reorder.');
                const supRes = await api.get<any[]>('/store/suppliers');
                const supplier = supRes.data?.[0];
                if (!supplier) return onNotice('Add a supplier in Suppliers & POs first to create a draft PO.');
                await api.post('/store/purchase-orders', {
                  supplierId: supplier._id,
                  notes: 'Auto-drafted from Low Stock Alerts',
                  items: lowRows.slice(0, 15).map((r: any) => ({
                    productId: r.productId?._id || r.productId,
                    variantSku: r.variantSku,
                    productName: r.productId?.name || r.variantSku,
                    orderedQty: Math.max(15, (r.lowStockThreshold || 8) * 3 - r.availableQty),
                    unitCostPaise: Math.round((r.sellingPricePaise || 5000) * 0.78),
                  })),
                });
                qc.invalidateQueries({ queryKey: ['store-pos'] });
                onNotice(`Draft PO created for ${Math.min(15, lowRows.length)} low-stock SKU(s) with ${supplier.name}.`);
              } catch (err) {
                onNotice(getErrorMessage(err, 'Could not draft purchase order'));
              }
            }}
          >
            Draft PO
          </Button>
          <Button size="xs" variant="outline" onClick={exportCsv}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
          <Button size="xs" onClick={() => setCatalogOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add Product
          </Button>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-2.5">
        {rows.map((row: any) => {
          const isLow = row.availableQty <= row.lowStockThreshold;
          return (
            <div key={row._id} className="p-3.5 rounded-2xl bg-[#F4F6F1] space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#18251C] truncate">{row.productId?.name}</div>
                  <div className="text-[11px] text-[#778078]">{row.variantSku} • Aisle {row.aisle || 'A1'}</div>
                </div>
                <Badge tone={isLow ? 'red' : 'green'}>{row.availableQty} left</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="line-through text-[#778078] mr-1.5">{formatINR(row.mrpPaise)}</span>
                  <span className="font-extrabold text-[#123C2A]">{formatINR(row.sellingPricePaise)}</span>
                  <span className="text-[10px] text-[#778078] ml-1.5">(Res: {row.reservedQty})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleAvailable(row)}
                    className={`px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                      row.isAvailable ? 'bg-[#A8E64C]/35 text-[#123C2A]' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {row.isAvailable ? 'LIVE' : 'OFF'}
                  </button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setAdjustItem(row);
                      setAdjustForm({
                        delta: '20',
                        sellingPriceRs: String(Math.round(row.sellingPricePaise / 100)),
                        mrpRs: String(Math.round(row.mrpPaise / 100)),
                        lowStockThreshold: String(row.lowStockThreshold || 8),
                        batchNumber: '',
                        expiryDate: '',
                      });
                    }}
                  >
                    Adjust
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-[#778078] border-b border-[#123C2A]/10">
            <tr>
              <th className="py-2 pr-3">Product / SKU</th>
              <th className="py-2 pr-3">Aisle</th>
              <th className="py-2 pr-3">Stock</th>
              <th className="py-2 pr-3">Reserved</th>
              <th className="py-2 pr-3">MRP / Price</th>
              <th className="py-2 pr-3">Visible</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#123C2A]/6">
            {rows.map((row: any) => {
              const isLow = row.availableQty <= row.lowStockThreshold;
              return (
                <tr key={row._id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-[#18251C]">{row.productId?.name}</div>
                    <div className="text-[11px] text-[#778078]">{row.variantSku}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-semibold">{row.aisle || 'A1'}</td>
                  <td className="py-2.5 pr-3"><Badge tone={isLow ? 'red' : 'green'}>{row.availableQty}</Badge></td>
                  <td className="py-2.5 pr-3 text-[#778078]">{row.reservedQty}</td>
                  <td className="py-2.5 pr-3">
                    <span className="line-through text-[#778078] mr-1">{formatINR(row.mrpPaise)}</span>
                    <span className="font-bold text-[#123C2A]">{formatINR(row.sellingPricePaise)}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => toggleAvailable(row)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                        row.isAvailable ? 'bg-[#A8E64C]/35 text-[#123C2A]' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {row.isAvailable ? 'LIVE' : 'HIDDEN'}
                    </button>
                  </td>
                  <td className="py-2.5">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setAdjustItem(row);
                        setAdjustForm({
                          delta: '20',
                          sellingPriceRs: String(Math.round(row.sellingPricePaise / 100)),
                          mrpRs: String(Math.round(row.mrpPaise / 100)),
                          lowStockThreshold: String(row.lowStockThreshold || 8),
                          batchNumber: '',
                          expiryDate: '',
                        });
                      }}
                    >
                      Adjust
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Adjust Stock / Price Modal */}
      <Modal open={Boolean(adjustItem)} onClose={() => setAdjustItem(null)} title={`Adjust Stock — ${adjustItem?.productId?.name || ''}`}>
        <form onSubmit={submitAdjustment} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity Delta (+/-)" type="number" value={adjustForm.delta} onChange={(e) => setAdjustForm({ ...adjustForm, delta: e.target.value })} />
            <Input label="Low-Stock Threshold" type="number" value={adjustForm.lowStockThreshold} onChange={(e) => setAdjustForm({ ...adjustForm, lowStockThreshold: e.target.value })} />
            <Input label="MRP (₹)" type="number" value={adjustForm.mrpRs} onChange={(e) => setAdjustForm({ ...adjustForm, mrpRs: e.target.value })} />
            <Input label="Selling Price (₹)" type="number" value={adjustForm.sellingPriceRs} onChange={(e) => setAdjustForm({ ...adjustForm, sellingPriceRs: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Batch Number (optional)" value={adjustForm.batchNumber} onChange={(e) => setAdjustForm({ ...adjustForm, batchNumber: e.target.value })} />
            <Input label="Expiry Date (optional)" type="date" value={adjustForm.expiryDate} onChange={(e) => setAdjustForm({ ...adjustForm, expiryDate: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Save Inventory Update</Button>
        </form>
      </Modal>

      {/* Add Product From Master Catalog */}
      <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} size="lg" title="Add Products from Master Catalog">
        <div className="space-y-3">
          <Input placeholder="Search master GrocDash catalog..." value={catalogSearch} onChange={(e) => setCatalogSearch(e.target.value)} />
          <div className="max-h-96 overflow-y-auto divide-y divide-[#123C2A]/8">
            {(catalog || []).map((p: any) => (
              <div key={p._id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={p.image} alt="" className="h-10 w-10 rounded-lg bg-[#F4F6F1] object-cover" />
                  <div className="min-w-0">
                    <div className="font-bold truncate">{p.name}</div>
                    <div className="text-[11px] text-[#778078]">{p.brand} • {p.category}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.variants.map((v: any) => (
                    <Button
                      key={v.sku}
                      size="xs"
                      variant={v.alreadyStocked ? 'outline' : 'secondary'}
                      disabled={v.alreadyStocked}
                      onClick={() => addFromCatalog(p, v)}
                    >
                      {v.alreadyStocked ? `${v.label} (Added)` : `+ ${v.label} (${formatINR(v.sellingPricePaise)})`}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </Card>
  );
}

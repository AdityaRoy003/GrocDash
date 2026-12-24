import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Trash2 } from 'lucide-react';
import { Badge, Button, Card } from '@grocdash/ui';
import { api } from '../lib/api';

export function BatchesPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: batches } = useQuery({
    queryKey: ['store-batches'],
    queryFn: async () => (await api.get<any[]>('/store/batches')).data,
  });

  async function writeOff(batchId: string, qty: number) {
    await api.post(`/store/batches/${batchId}/writeoff`, { qty, reason: 'Expired / wastage write-off' });
    qc.invalidateQueries({ queryKey: ['store-batches'] });
    qc.invalidateQueries({ queryKey: ['store-inventory'] });
    onNotice(`Wrote off ${qty} unit(s) from batch.`);
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-extrabold text-[#123C2A] flex items-center gap-2">
            <CalendarClock className="w-5 h-5" /> Batch & Expiry Tracker
          </h2>
          <p className="text-[11px] text-[#778078]">Monitor shelf life across stock batches and log expired/damaged write-offs.</p>
        </div>
      </div>

      {!batches?.length ? (
        <p className="text-xs text-[#778078] py-8 text-center">No batches recorded yet. Add a batch number when adjusting stock in Inventory.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#778078] border-b">
              <tr><th className="py-2 pr-3">Batch #</th><th className="py-2 pr-3">Product / SKU</th><th className="py-2 pr-3">Remaining</th><th className="py-2 pr-3">Expiry</th><th className="py-2">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {batches.map((b: any) => {
                const daysLeft = b.expiryDate ? Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400_000) : null;
                const tone = daysLeft === null ? 'neutral' : daysLeft <= 0 ? 'red' : daysLeft <= 7 ? 'red' : daysLeft <= 14 ? 'amber' : 'green';
                return (
                  <tr key={b._id}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#123C2A]">{b.batchNumber}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold">{b.productId?.name || b.variantSku}</div>
                      <div className="text-[10px] text-[#778078]">{b.variantSku}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-bold">{b.remainingQty} / {b.quantity}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={tone}>
                        {daysLeft === null ? 'No expiry' : daysLeft <= 0 ? 'EXPIRED' : `${daysLeft}d left`}
                      </Badge>
                    </td>
                    <td className="py-2.5">
                      {b.remainingQty > 0 && (
                        <Button size="xs" variant="outline" className="text-red-600" onClick={() => writeOff(b._id, Math.min(b.remainingQty, 5))}>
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
      )}
    </Card>
  );
}

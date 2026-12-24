import { Clock, Star, CheckCircle2, TrendingUp } from 'lucide-react';
import { Badge, Card } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { PerformanceCard } from './RiderPrimitives';

export function ActivityTab({ activity }: { activity: any }) {
  const m = activity?.metrics || {};
  const deliveries = activity?.deliveries || [];
  const shifts = activity?.shifts || [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <PerformanceCard label="Completed Trips" value={m.completedDeliveries ?? 0} icon={<CheckCircle2 className="w-4 h-4" />} highlight />
        <PerformanceCard label="Acceptance Rate" value={`${m.acceptanceRate ?? 100}%`} sub={`Rejections: ${m.rejectionRate ?? 0}%`} icon={<TrendingUp className="w-4 h-4" />} />
        <PerformanceCard label="Customer Rating" value={`★ ${m.rating ?? 4.8}`} icon={<Star className="w-4 h-4 text-[#FFB84D]" />} />
        <PerformanceCard label="Avg Trip Time" value={m.avgMinutes ? `${m.avgMinutes}m` : '—'} icon={<Clock className="w-4 h-4" />} />
      </div>

      {/* Shift history */}
      <Card className="p-4 space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#123C2A]">Recent Shift Logs</h3>
        {shifts.length === 0 ? (
          <p className="text-xs text-[#778078]">No shift activity recorded yet. Toggle ONLINE to start a shift.</p>
        ) : (
          <div className="divide-y divide-[#123C2A]/6">
            {shifts.slice(0, 6).map((sh: any) => (
              <div key={sh._id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <Badge tone={sh.status === 'ONLINE' ? 'lime' : 'amber'}>{sh.status}</Badge>
                  <div className="text-[10px] text-[#778078] mt-0.5">{new Date(sh.startedAt).toLocaleString('en-IN')}</div>
                </div>
                <span className="font-bold text-[#123C2A]">{sh.endedAt ? `${sh.durationMinutes} min` : 'Active'}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Delivery history */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Delivery History ({deliveries.length})</h3>
        {deliveries.length === 0 ? (
          <Card className="p-5 text-center text-xs text-[#778078]">No delivery history yet.</Card>
        ) : (
          deliveries.map((d: any) => (
            <Card key={d._id} className="p-3.5 flex items-center justify-between text-xs">
              <div className="min-w-0">
                <div className="font-bold text-[#123C2A] truncate">{d.orderId?.orderNumber || 'Order'}</div>
                <div className="text-[11px] text-[#778078] truncate">{d.storeId?.name} • {d.distanceKm} km</div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-extrabold text-[#123C2A]">{formatINR(d.payoutPaise + (d.incentivePaise || 0))}</div>
                <Badge tone={d.status === 'DELIVERED' ? 'green' : 'neutral'}>{d.status}</Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

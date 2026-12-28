import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Building2, Power } from 'lucide-react';
import { Badge, Button, Card, Skeleton, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function RiskAndB2BPanel({ currentRole, onNotice }: { currentRole: string; onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: risk, isLoading } = useQuery({
    queryKey: ['admin-risk-alerts'],
    queryFn: async () => (await api.get<any>('/admin/risk-alerts')).data,
  });
  const { data: b2b } = useQuery({
    queryKey: ['admin-b2b'],
    queryFn: async () => (await api.get<any[]>('/admin/b2b/accounts')).data,
  });

  async function setFlag(flag: 'maintenanceMode' | 'pauseOrderAcceptance', value: boolean) {
    try {
      await api.patch('/admin/platform/flags', { [flag]: value });
      onNotice(`Platform flag ${flag} set to ${value ? 'ON' : 'OFF'} (audited).`);
    } catch (err: any) {
      onNotice(err.message || 'Only SUPER_ADMIN can toggle emergency platform flags.');
    }
  }

  if (isLoading) return <Skeleton className="h-56" />;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3 text-xs">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <ShieldAlert className="w-4 h-4 text-amber-600" /> Fraud & Risk Intelligence (Human Review Only)
        </h3>
        <StatusBanner tone="amber">{risk?.policyNote}</StatusBanner>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-[#F4F6F1]">
            <div className="font-bold text-[#123C2A] mb-1">Repeat Cancellations (30d): {risk?.repeatCancels?.length ?? 0}</div>
            {(risk?.repeatCancels || []).slice(0, 5).map((r: any) => (
              <div key={r.userId} className="text-[11px]">{r.name} — {r.count} cancelled</div>
            ))}
          </div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">
            <div className="font-bold text-[#123C2A] mb-1">Repeat Refunds (30d): {risk?.repeatRefunds?.length ?? 0}</div>
            {(risk?.repeatRefunds || []).slice(0, 5).map((r: any) => (
              <div key={r.userId} className="text-[11px]">{r.name} — {r.count} ({formatINR(r.amountPaise)})</div>
            ))}
          </div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">
            <div className="font-bold text-[#123C2A] mb-1">Large COD Orders (≥₹3,000): {risk?.largeCodOrders?.length ?? 0}</div>
            {(risk?.largeCodOrders || []).slice(0, 5).map((o: any) => (
              <div key={o._id} className="text-[11px]">{o.orderNumber} — {formatINR(o.pricing.grandTotalPaise)}</div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-3 text-xs">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <Building2 className="w-4 h-4" /> B2B Marketplace Verification Queue ({b2b?.length ?? 0})
        </h3>
        {!(b2b || []).length ? (
          <p className="text-[#778078] py-4 text-center">No B2B account applications yet.</p>
        ) : (
          b2b!.map((a: any) => (
            <div key={a._id} className="p-3 rounded-xl bg-[#F4F6F1] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#123C2A]">{a.businessName} ({a.businessType})</div>
                <div className="text-[11px] text-[#556058]">{a.contactName} • {a.phone} • GST: {a.gstNumber || 'N/A'} • {a.city}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={a.verificationStatus === 'VERIFIED' ? 'green' : a.verificationStatus === 'REJECTED' ? 'red' : 'amber'}>
                  {a.verificationStatus}
                </Badge>
                {a.verificationStatus === 'PENDING' && (
                  <>
                    <Button size="xs" onClick={async () => { await api.patch(`/admin/b2b/accounts/${a._id}`, { verificationStatus: 'VERIFIED' }); qc.invalidateQueries({ queryKey: ['admin-b2b'] }); }}>Approve</Button>
                    <Button size="xs" variant="outline" onClick={async () => { await api.patch(`/admin/b2b/accounts/${a._id}`, { verificationStatus: 'REJECTED' }); qc.invalidateQueries({ queryKey: ['admin-b2b'] }); }}>Reject</Button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </Card>

      {currentRole === 'SUPER_ADMIN' && (
        <Card className="p-5 space-y-3 text-xs">
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
            <Power className="w-4 h-4 text-red-600" /> Emergency Platform Controls
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button size="xs" variant="outline" onClick={() => setFlag('pauseOrderAcceptance', true)}>Pause Orders Globally</Button>
            <Button size="xs" variant="secondary" onClick={() => setFlag('pauseOrderAcceptance', false)}>Resume Orders</Button>
            <Button size="xs" variant="outline" onClick={() => setFlag('maintenanceMode', true)}>Enable Maintenance</Button>
            <Button size="xs" onClick={() => setFlag('maintenanceMode', false)}>Exit Maintenance</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Radio,
  Sparkles,
  Download,
  Printer,
  ShieldCheck,
  ShieldAlert,
  Clock,
  MapPin,
  ArrowRight,
  Bike,
  UserX,
  RefreshCw,
} from 'lucide-react';
import { getErrorMessage } from '@grocdash/api-client';
import { Badge, Button, Card, ConfirmDialog, Modal, OrderStatusBadge, Select, Skeleton, StatCard } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

export function LiveOpsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [assignOrder, setAssignOrder] = useState<any>(null);
  const [selectedRiderId, setSelectedRiderId] = useState('');
  const [busy, setBusy] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-live-ops'],
    refetchInterval: 20_000,
    queryFn: async () => (await api.get<any>('/admin/live-ops')).data,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  const s = data?.summary || {};
  const orders: any[] = data?.orders || [];
  const riders: any[] = data?.riders || [];

  async function assignRider() {
    if (!assignOrder || !selectedRiderId) return;
    setBusy(true);
    try {
      await api.post(`/admin/orders/${assignOrder._id}/assign-rider`, { riderId: selectedRiderId });
      setAssignOrder(null);
      setSelectedRiderId('');
      qc.invalidateQueries({ queryKey: ['admin-live-ops'] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      onNotice('Rider assigned & notified!');
    } catch (err) {
      onNotice(getErrorMessage(err, 'Could not assign rider'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#778078]">
          <span className="h-2 w-2 rounded-full bg-[#399918] animate-pulse" />
          Live MongoDB snapshot • Auto-refreshes every 20s • Real GPS only (never simulated)
        </div>
        <Button size="xs" variant="outline" loading={isFetching} onClick={() => refetch()}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Active Orders" value={s.activeOrders ?? 0} icon={<Radio className="w-5 h-5" />} accent="green" />
        <StatCard label="Unassigned" value={s.unassigned ?? 0} accent="amber" />
        <StatCard label="Delayed (>45m)" value={s.delayed ?? 0} icon={<Clock className="w-5 h-5" />} accent="red" />
        <StatCard label="Riders Online / Busy" value={`${s.ridersOnline ?? 0} / ${s.ridersBusy ?? 0}`} sublabel={`Offline: ${s.ridersOffline ?? 0}`} icon={<Bike className="w-5 h-5" />} accent="lime" />
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 p-4 sm:p-5 space-y-3">
          <h3 className="font-extrabold text-[#123C2A] text-sm">Active Fulfillment Queue ({orders.length})</h3>
          {orders.length === 0 ? (
            <p className="text-xs text-[#778078] py-8 text-center">All clear — no active orders right now.</p>
          ) : (
            <div className="space-y-2.5">
              {orders.map((o) => (
                <div key={o._id} className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${o.isDelayed ? 'border-red-300 bg-red-50/40' : 'border-[#123C2A]/10 bg-[#F4F6F1]/60'}`}>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[#123C2A]">{o.orderNumber}</span>
                      <OrderStatusBadge status={o.status} />
                      <Badge tone={o.isDelayed ? 'red' : o.waitMinutes >= 20 ? 'amber' : 'blue'}>{o.waitMinutes}m</Badge>
                    </div>
                    <div className="text-[#556058]">
                      <strong>{o.storeId?.code || 'Store'}</strong> → {o.customerId?.name || 'Customer'} • Rider: <strong>{o.deliveryPartnerId?.name || 'Unassigned'}</strong>
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant={o.deliveryPartnerId ? 'outline' : 'secondary'}
                    onClick={() => {
                      setAssignOrder(o);
                      setSelectedRiderId(o.deliveryPartnerId?._id || riders[0]?._id || '');
                    }}
                  >
                    <Bike className="w-3.5 h-3.5" /> {o.deliveryPartnerId ? 'Reassign' : 'Assign Rider'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-4 p-4 sm:p-5 space-y-3 h-fit">
          <h3 className="font-extrabold text-[#123C2A] text-sm">Fleet Status ({riders.length})</h3>
          {riders.length === 0 ? (
            <p className="text-xs text-[#778078]">No active riders provisioned.</p>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {riders.map((r) => (
                <div key={r._id} className="p-3 rounded-xl bg-[#F4F6F1] text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{r.name}</span>
                    <Badge tone={r.isBusy ? 'amber' : r.isOnline ? 'lime' : 'neutral'}>
                      {r.isBusy ? 'On Delivery' : r.isOnline ? 'Available' : 'Offline'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[#778078] flex items-center justify-between">
                    <span>{r.vehicleType} • {r.verificationStatus}</span>
                    {r.currentLocation?.lat ? (
                      <span className="inline-flex items-center gap-0.5 text-[#123C2A] font-mono">
                        <MapPin className="w-3 h-3" /> {Number(r.currentLocation.lat).toFixed(2)},{Number(r.currentLocation.lng).toFixed(2)}
                      </span>
                    ) : (
                      <span>No GPS fix</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal open={Boolean(assignOrder)} onClose={() => setAssignOrder(null)} title={`Assign Rider — ${assignOrder?.orderNumber || ''}`} size="sm">
        <div className="space-y-4">
          <Select
            label="Select Active Delivery Partner"
            value={selectedRiderId}
            onChange={setSelectedRiderId}
            options={riders.map((r) => ({
              value: r._id,
              label: `${r.name} (${r.isBusy ? 'Busy' : r.isOnline ? 'Online' : 'Offline'})`,
            }))}
          />
          <Button className="w-full" loading={busy} disabled={!selectedRiderId} onClick={assignRider}>
            Confirm Assignment
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export function AIInsightsPanel({ onJump }: { onJump: (tab: string) => void }) {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-ai-insights'],
    queryFn: async () => (await api.get<any>('/admin/ai-insights')).data,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>;

  const insights: any[] = data?.insights || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#778078] flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#123C2A]" /> Evidence-backed insights computed directly from live MongoDB collections. Human review required before punitive actions.
        </p>
        <Button size="xs" variant="outline" loading={isFetching} onClick={() => refetch()}>
          <RefreshCw className="w-3.5 h-3.5" /> Re-scan
        </Button>
      </div>

      {insights.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <ShieldCheck className="w-10 h-10 text-[#399918] mx-auto" />
          <div className="font-extrabold text-[#123C2A]">No anomalies detected</div>
          <p className="text-xs text-[#778078]">Operations, inventory, refunds, and risk metrics look healthy.</p>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {insights.map((ins) => (
            <Card key={ins.id} className="p-5 space-y-2.5 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <Badge tone={ins.severity === 'HIGH' ? 'red' : ins.severity === 'MEDIUM' ? 'amber' : 'lime'}>
                  {ins.severity} • {ins.category}
                </Badge>
              </div>
              <h3 className="font-extrabold text-sm text-[#123C2A]">{ins.title}</h3>
              <p className="text-xs text-[#556058]"><strong>Evidence:</strong> {ins.evidence}</p>
              <p className="text-xs text-[#556058]"><strong>Impact:</strong> {ins.impact}</p>
              <p className="text-xs text-[#1f6a45] font-medium"><strong>Action:</strong> {ins.recommendation}</p>
              <div className="pt-2 mt-auto">
                <Button size="xs" variant="outline" onClick={() => onJump(ins.targetTab)}>
                  Investigate <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function FinanceSummaryPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-finance-summary'],
    queryFn: async () => (await api.get<any>('/admin/finance/summary')).data,
  });

  if (isLoading) return <div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;

  const f = data || {};

  function exportCsv() {
    const rows = [
      ['Metric', 'Amount (INR)'],
      ['GMV', ((f.gmvPaise || 0) / 100).toFixed(2)],
      ['Platform Commission', ((f.commissionPaise || 0) / 100).toFixed(2)],
      ['Platform Fees', ((f.platformFeePaise || 0) / 100).toFixed(2)],
      ['Delivery Fees', ((f.deliveryFeePaise || 0) / 100).toFixed(2)],
      ['GST / Tax', ((f.taxPaise || 0) / 100).toFixed(2)],
      ['Net Platform Revenue', ((f.netRevenuePaise || 0) / 100).toFixed(2)],
      ['Estimated Store Payable', ((f.storePayablePaise || 0) / 100).toFixed(2)],
      ['Rider Payouts Completed', ((f.completedPayoutsPaise || 0) / 100).toFixed(2)],
      ['Rider Payouts Pending', ((f.pendingPayoutsPaise || 0) / 100).toFixed(2)],
      ['Refunds Processed', ((f.processedRefundsPaise || 0) / 100).toFixed(2)],
      ['Refunds Pending', ((f.pendingRefundsPaise || 0) / 100).toFixed(2)],
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grocdash-financial-summary.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#778078]">Traceable integer-paise reconciliation computed from MongoDB Orders, Refunds & Rider Payouts.</p>
        <div className="flex gap-2">
          <Button size="xs" variant="outline" onClick={exportCsv}><Download className="w-3.5 h-3.5" /> Export CSV</Button>
          <Button size="xs" variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Total GMV" value={formatINR(f.gmvPaise ?? 0)} sublabel={`${f.totalValidOrders ?? 0} valid orders`} accent="green" />
        <StatCard label="Net Platform Revenue" value={formatINR(f.netRevenuePaise ?? 0)} sublabel={`Comm: ${formatINR(f.commissionPaise ?? 0)}`} accent="lime" />
        <StatCard label="Store Payable (Est.)" value={formatINR(f.storePayablePaise ?? 0)} accent="amber" />
        <StatCard label="Rider Payouts Pending" value={formatINR(f.pendingPayoutsPaise ?? 0)} sublabel={`Paid: ${formatINR(f.completedPayoutsPaise ?? 0)}`} accent="amber" />
      </div>

      <Card className="p-5 divide-y divide-[#123C2A]/8 text-xs">
        {[
          ['Delivery Fee Collected', formatINR(f.deliveryFeePaise ?? 0, true)],
          ['Platform Handling Fees', formatINR(f.platformFeePaise ?? 0, true)],
          ['Taxes (GST)', formatINR(f.taxPaise ?? 0, true)],
          ['Refunds Processed', formatINR(f.processedRefundsPaise ?? 0, true)],
          ['Refunds Pending Approval', formatINR(f.pendingRefundsPaise ?? 0, true)],
          ['Failed Payment Attempts', String(f.failedPaymentsCount ?? 0)],
        ].map(([k, v]) => (
          <div key={k} className="py-3 flex justify-between gap-2">
            <span className="text-[#556058] font-medium">{k}</span>
            <span className="font-extrabold text-[#123C2A]">{v}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

const RBAC_MATRIX = [
  { role: 'SUPER_ADMIN', access: 'Full platform control including Platform Config, session revocation, finance, recruitment & audit logs.' },
  { role: 'ADMIN', access: 'Orders, Stores, Users, Recruitment, Inventory, Finance, Coupons, Zones, Support & Broadcasts (Config is read-only).' },
  { role: 'SUPPORT_AGENT', access: 'Read-only overview/orders/tickets + ticket replies & customer communication.' },
  { role: 'STORE_MANAGER', access: 'Single assigned store: orders, picking/packing, inventory, batches, analytics & store staff management.' },
  { role: 'STORE_STAFF', access: 'Assigned store operations: picking, packing & stock adjustments (no staff/settings mutation).' },
  { role: 'DELIVERY_PARTNER', access: 'Mobile Rider App: availability, assigned deliveries, GPS updates, OTP completion, earnings & docs.' },
  { role: 'CUSTOMER', access: 'Customer storefront, cart, checkout, AI shopping, Group Cart, orders, addresses & support tickets.' },
];

export function RolesPermissionsPanel() {
  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center gap-2 text-xs text-[#778078]">
        <ShieldCheck className="w-4 h-4 text-[#123C2A]" /> Backend-enforced RBAC (`authorize(...)` middleware validates every protected API endpoint).
      </div>
      <div className="divide-y divide-[#123C2A]/8">
        {RBAC_MATRIX.map((row) => (
          <div key={row.role} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <div className="w-44 shrink-0"><Badge tone={row.role === 'SUPER_ADMIN' ? 'lime' : 'green'}>{row.role}</Badge></div>
            <div className="text-[#556058]">{row.access}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function SecurityCenterPanel({ currentRole, onNotice }: { currentRole: string; onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [revokeUser, setRevokeUser] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-security'],
    queryFn: async () => (await api.get<any>('/admin/security/overview')).data,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <StatCard label="Privileged Accounts" value={data?.adminUsers?.length ?? 0} sublabel={`MFA enabled: ${data?.mfaAdoptedCount ?? 0}`} icon={<ShieldCheck className="w-5 h-5" />} accent="green" />
        <StatCard label="Active Sessions" value={data?.activeSessionsCount ?? 0} sublabel={`Recent logins: ${data?.recentLogins?.length ?? 0}`} accent="lime" />
        <StatCard label="Failed Auth (24h)" value={data?.failedLogins24h ?? 0} sublabel={`All-time: ${data?.failedLogins ?? 0}`} icon={<ShieldAlert className="w-5 h-5" />} accent="red" />
        <StatCard label="Locked Accounts" value={data?.lockedAccounts ?? 0} accent="amber" />
        <StatCard label="Token Reuse Alerts" value={data?.tokenReuseAlerts ?? 0} accent="red" />
        <StatCard label="Audit Security Events" value={data?.sensitiveActions?.length ?? 0} sublabel="Live MongoDB AuditLog" accent="green" />
      </div>

      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A] text-sm">Privileged Accounts & Session Control</h3>
        <div className="divide-y divide-[#123C2A]/8">
          {(data?.adminUsers || []).map((u: any) => (
            <div key={u._id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-[#18251C]">{u.name} <Badge tone="neutral" className="ml-1">{u.role}</Badge></div>
                <div className="text-[#778078]">{u.email}</div>
              </div>
              {currentRole === 'SUPER_ADMIN' && (
                <Button size="xs" variant="outline" className="text-red-600" onClick={() => setRevokeUser(u)}>
                  <UserX className="w-3.5 h-3.5" /> Revoke Sessions
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-2">
        <h3 className="font-extrabold text-[#123C2A] text-sm">Recent Sensitive Actions</h3>
        {(data?.sensitiveActions || []).length === 0 ? (
          <p className="text-xs text-[#778078]">No sensitive events logged yet.</p>
        ) : (
          data.sensitiveActions.map((a: any) => (
            <div key={a._id} className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs flex flex-wrap justify-between gap-2">
              <span><strong>{a.action}</strong> on {a.entity} by {a.actorEmail || a.actorRole}</span>
              <span className="text-[#778078]">{new Date(a.createdAt).toLocaleString('en-IN')}</span>
            </div>
          ))
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(revokeUser)}
        onClose={() => setRevokeUser(null)}
        title={`Revoke all sessions for ${revokeUser?.email || ''}?`}
        description="Clears all active refresh tokens immediately and logs the event to Audit Logs."
        confirmLabel="Revoke Sessions"
        loading={busy}
        onConfirm={async () => {
          if (!revokeUser) return;
          setBusy(true);
          try {
            await api.post(`/admin/security/revoke-sessions/${revokeUser._id}`);
            qc.invalidateQueries({ queryKey: ['admin-security'] });
            onNotice(`Revoked active sessions for ${revokeUser.email}`);
            setRevokeUser(null);
          } catch (err) {
            onNotice(getErrorMessage(err, 'Could not revoke sessions'));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

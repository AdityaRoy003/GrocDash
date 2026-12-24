import { Download, Award, Banknote } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Badge, Button, Card } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';

export function EarningsTab({
  earnings,
  incentives,
  range,
  onRangeChange,
}: {
  earnings: any;
  incentives: any[];
  range: 'today' | 'week' | 'month';
  onRangeChange: (r: 'today' | 'week' | 'month') => void;
}) {
  const s = earnings?.summary || {};
  const payouts = earnings?.payouts || [];

  function downloadCsv() {
    const rows = [
      ['Reference ID', 'Period', 'Base Pay (INR)', 'Distance Pay (INR)', 'Incentive (INR)', 'Total (INR)', 'Status'],
      ...payouts.map((p: any) => [
        p.referenceId,
        p.periodLabel,
        (p.basePayPaise / 100).toFixed(2),
        (p.distancePayPaise / 100).toFixed(2),
        (p.incentivePaise / 100).toFixed(2),
        (p.amountPaise / 100).toFixed(2),
        p.status,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grocdash-rider-earnings-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* Range filter */}
      <div className="grid grid-cols-3 bg-white rounded-2xl p-1 border border-[#123C2A]/10 text-xs font-bold">
        {(['today', 'week', 'month'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onRangeChange(r)}
            className={`py-2 rounded-xl capitalize cursor-pointer ${range === r ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'}`}
          >
            {r === 'today' ? 'Today' : r === 'week' ? 'This Week' : 'This Month'}
          </button>
        ))}
      </div>

      {/* Hero earnings card */}
      <Card className="p-5 bg-[#123C2A] text-white space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#A8E64C]">Period Earnings</div>
            <div className="text-3xl font-extrabold mt-0.5">{formatINR(s.totalPaise ?? 0)}</div>
            <div className="text-[11px] text-white/65 mt-0.5">
              {s.completedCount ?? 0} deliveries • Lifetime: {formatINR(s.lifetimePaise ?? 0)}
            </div>
          </div>
          <Button size="xs" variant="secondary" onClick={downloadCsv}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs">
          <div><div className="text-white/60 text-[10px]">Base Pay</div><div className="font-bold">{formatINR(s.basePayPaise ?? 0)}</div></div>
          <div><div className="text-white/60 text-[10px]">Distance</div><div className="font-bold">{formatINR(s.distancePayPaise ?? 0)}</div></div>
          <div><div className="text-white/60 text-[10px]">Incentives</div><div className="font-bold text-[#A8E64C]">{formatINR(s.incentivePaise ?? 0)}</div></div>
        </div>
      </Card>

      {/* Chart */}
      <Card className="p-4">
        <div className="text-xs font-extrabold text-[#123C2A] mb-3">Earnings Trend (₹)</div>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={earnings?.chart || []}>
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} width={34} />
              <Tooltip />
              <Bar dataKey="earnings" fill="#123C2A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Incentives & Targets */}
      <div className="space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#778078] flex items-center gap-1.5">
          <Award className="w-4 h-4 text-[#123C2A]" /> Incentives & Rewards
        </div>
        {(incentives || []).map((inc) => {
          const pct = Math.min(100, Math.round((inc.progress / Math.max(1, inc.targetDeliveries)) * 100));
          return (
            <Card key={inc._id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[#123C2A]">{inc.title}</div>
                  <div className="text-[11px] text-[#778078]">{inc.description}</div>
                </div>
                <Badge tone={inc.eligible ? 'lime' : 'amber'}>{formatINR(inc.rewardPaise)}</Badge>
              </div>
              <div className="h-2 rounded-full bg-[#123C2A]/10 overflow-hidden">
                <div className="h-full bg-[#123C2A] rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex justify-between text-[10px] font-semibold text-[#556058]">
                <span>{inc.progress} / {inc.targetDeliveries} deliveries</span>
                <span>{inc.eligible ? 'Eligible!' : `${inc.remaining} left`}</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Bank account summary & Payout ledger */}
      {earnings?.bankMasked && (
        <Card className="p-4 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <Banknote className="w-5 h-5 text-[#123C2A]" />
            <div>
              <div className="font-bold">{earnings.bankMasked.bankName || 'Settlement Bank'}</div>
              <div className="font-mono text-[#778078]">{earnings.bankMasked.accountNumberMasked} • {earnings.bankMasked.ifscCode}</div>
            </div>
          </div>
          <Badge tone="green">Linked</Badge>
        </Card>
      )}

      <div className="space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Payout Ledger ({payouts.length})</div>
        {payouts.length === 0 ? (
          <Card className="p-5 text-center text-xs text-[#778078]">Complete deliveries to build your payout ledger.</Card>
        ) : (
          payouts.map((p: any) => (
            <Card key={p._id} className="p-3.5 flex items-center justify-between text-xs">
              <div>
                <div className="font-mono font-bold text-[#123C2A]">{p.referenceId}</div>
                <div className="text-[11px] text-[#778078]">{p.periodLabel} • Base {formatINR(p.basePayPaise)} + Dist {formatINR(p.distancePayPaise)}</div>
              </div>
              <div className="text-right">
                <div className="font-extrabold text-[#123C2A]">{formatINR(p.amountPaise)}</div>
                <Badge tone={p.status === 'COMPLETED' ? 'lime' : 'amber'}>{p.status}</Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

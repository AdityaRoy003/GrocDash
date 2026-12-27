import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  Send,
  Globe,
  TrendingUp,
  FlaskConical,
  Activity,
  Leaf,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select, Skeleton, StatCard, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';

// ==================== MODULE 10: AI BUSINESS COPILOT ====================
export function AICopilotPanel() {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  async function ask(q?: string) {
    const text = (q ?? question).trim();
    if (!text) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post<any>('/admin/copilot/query', { question: text });
      setResult(res.data);
      setQuestion('');
    } catch (err: any) {
      setError(err.message || 'Copilot query failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <div>
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> AI Business Copilot (Read-Only & Audit-Logged)
          </h3>
          <p className="text-xs text-[#778078] mt-0.5">
            Queries strictly whitelisted live MongoDB aggregations. Cannot modify payouts, refunds, prices, accounts, or inventory.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            'Which stores had the highest sales this month?',
            'Which city has the highest cancellation rate?',
            'How many deliveries were delayed today?',
            'Show stores with repeated inventory shortages',
            'Which products have the highest wastage?',
            'Show rider performance trends',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => ask(prompt)}
              className="px-3 py-1.5 rounded-full bg-[#F4F6F1] hover:bg-[#A8E64C]/30 border border-[#123C2A]/10 text-[11px] font-bold text-[#123C2A] cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
          className="flex gap-2"
        >
          <Input
            placeholder="Ask a business question about GrocDash..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" loading={busy}><Send className="w-3.5 h-3.5" /> Ask</Button>
        </form>
        {error && <StatusBanner tone="red">{error}</StatusBanner>}
      </Card>

      {result && (
        <Card className="p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="lime">{result.intent}</Badge>
            <span className="text-[11px] text-[#778078]">{new Date(result.generatedAt).toLocaleString('en-IN')}</span>
          </div>
          <p className="text-sm font-bold text-[#123C2A]">{result.answer}</p>
          {result.rows?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#123C2A]/12 text-[11px] text-[#778078]">
                    {result.columns.map((c: string) => (
                      <th key={c} className="py-2 pr-4 font-bold">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#123C2A]/6">
                  {result.rows.map((r: any, idx: number) => (
                    <tr key={idx}>
                      {result.columns.map((c: string) => (
                        <td key={c} className="py-2 pr-4 font-semibold text-[#18251C]">{String(r[c] ?? '—')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="text-[10px] text-[#778078] pt-1 border-t border-[#123C2A]/8">{result.sourceNote}</div>
        </Card>
      )}
    </div>
  );
}

// ==================== MODULE 11: MULTI-CITY EXPANSION ====================
export function MultiCityPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [deliveryFeePaise, setDeliveryFeePaise] = useState('2500');
  const [commissionPercent, setCommissionPercent] = useState('8');

  const { data: cities, isLoading } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: async () => (await api.get<any[]>('/admin/cities')).data,
  });

  async function saveCity(e: React.FormEvent) {
    e.preventDefault();
    if (!city.trim() || !state.trim()) return;
    await api.post('/admin/cities', {
      city: city.trim(),
      state: state.trim(),
      deliveryFeePaise: Number(deliveryFeePaise) || 2500,
      commissionPercent: Number(commissionPercent) || 8,
    });
    setCity('');
    setState('');
    qc.invalidateQueries({ queryKey: ['admin-cities'] });
    onNotice('City configuration saved and audited.');
  }

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <Globe className="w-4 h-4" /> Add / Update City Commercial Config
        </h3>
        <form onSubmit={saveCity} className="grid sm:grid-cols-5 gap-2 items-end">
          <Input label="City" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Mumbai" />
          <Input label="State" required value={state} onChange={(e) => setState(e.target.value)} placeholder="Maharashtra" />
          <Input label="Delivery Fee (paise)" type="number" value={deliveryFeePaise} onChange={(e) => setDeliveryFeePaise(e.target.value)} />
          <Input label="Commission (%)" type="number" value={commissionPercent} onChange={(e) => setCommissionPercent(e.target.value)} />
          <Button type="submit" size="sm">Save City</Button>
        </form>
      </Card>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(cities || []).map((c: any) => (
            <Card key={c.city} className="p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-[#123C2A] text-sm">{c.city}</div>
                  <div className="text-[11px] text-[#778078]">{c.state}</div>
                </div>
                <Badge tone={c.isActive ? 'green' : 'red'}>{c.isActive ? 'ACTIVE' : 'PAUSED'}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 rounded-xl bg-[#F4F6F1]">Stores: <strong>{c.activeStores}/{c.stores}</strong></div>
                <div className="p-2 rounded-xl bg-[#F4F6F1]">Orders: <strong>{c.orders}</strong></div>
                <div className="p-2 rounded-xl bg-[#F4F6F1]">GMV: <strong>{formatINR(c.gmvPaise)}</strong></div>
                <div className="p-2 rounded-xl bg-[#F4F6F1]">Comm: <strong>{c.commissionPercent}%</strong></div>
              </div>
              <div className="text-[10px] text-[#778078]">
                Fee: {formatINR(c.deliveryFeePaise)} • Free above {formatINR(c.freeDeliveryThresholdPaise)} • Hours: {c.operatingHours?.open}–{c.operatingHours?.close}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== MODULE 12: UNIT ECONOMICS ====================
export function UnitEconomicsPanel() {
  const [days, setDays] = useState('30');
  const { data, isLoading } = useQuery({
    queryKey: ['admin-unit-economics', days],
    queryFn: async () => (await api.get<any>(`/admin/unit-economics?days=${days}`)).data,
  });

  if (isLoading || !data) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
          <TrendingUp className="w-4 h-4" /> Unit Economics & Contribution Margin
        </h3>
        <div className="w-40">
          <Select
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: 'Last 7 Days' },
              { value: '30', label: 'Last 30 Days' },
              { value: '90', label: 'Last 90 Days' },
            ]}
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Gross Merchandise Value" value={formatINR(data.gmvPaise)} sublabel={`${data.orderCount} orders • AOV ${formatINR(data.aovPaise)}`} />
        <StatCard label="Net Platform Revenue" value={formatINR(data.netPlatformRevenuePaise)} sublabel="Commission + Delivery + Platform fee" />
        <StatCard label="Rider & Refund Costs" value={formatINR(data.riderCostPaise + data.refundsPaise)} sublabel={`Rider ${formatINR(data.riderCostPaise)} • Refunds ${formatINR(data.refundsPaise)}`} />
        <StatCard label="Contribution Margin" value={formatINR(data.contributionMarginPaise)} sublabel={`${formatINR(data.contributionPerOrderPaise)} per order`} />
      </div>

      <Card className="p-5 space-y-2 text-xs">
        <div className="grid sm:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-[#F4F6F1]">Platform Commission: <strong>{formatINR(data.commissionPaise)}</strong></div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">Delivery Revenue: <strong>{formatINR(data.deliveryRevenuePaise)}</strong></div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">Platform Fee: <strong>{formatINR(data.platformFeePaise)}</strong></div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">Coupon Discounts: <strong>-{formatINR(data.couponDiscountPaise)}</strong></div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">Est. Gateway Fee (1.8%): <strong>-{formatINR(data.estPaymentGatewayFeePaise)}</strong></div>
          <div className="p-3 rounded-xl bg-[#F4F6F1]">GST Collected: <strong>{formatINR(data.taxCollectedPaise)}</strong></div>
        </div>
        <StatusBanner tone="amber">{data.accountingNote}</StatusBanner>
      </Card>
    </div>
  );
}

// ==================== MODULE 13: EXPERIMENTATION & A/B TESTING ====================
export function ExperimentsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [surface, setSurface] = useState('HOME');

  const { data: exps } = useQuery({
    queryKey: ['admin-experiments'],
    queryFn: async () => (await api.get<any[]>('/admin/experiments')).data,
  });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim() || !name.trim()) return;
    await api.post('/admin/experiments', {
      key: key.trim(),
      name: name.trim(),
      surface,
      variants: [
        { name: 'control', allocation: 50 },
        { name: 'variant_b', allocation: 50 },
      ],
    });
    setKey('');
    setName('');
    qc.invalidateQueries({ queryKey: ['admin-experiments'] });
    onNotice('Experiment created in DRAFT state.');
  }

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <FlaskConical className="w-4 h-4" /> Create A/B Experiment (UI/Layout Only — Zero Price Inconsistency)
        </h3>
        <form onSubmit={create} className="grid sm:grid-cols-4 gap-2 items-end">
          <Input label="Key" required placeholder="home_banner_v2" value={key} onChange={(e) => setKey(e.target.value)} />
          <Input label="Name" required placeholder="Compact Home Deals" value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label="Surface"
            value={surface}
            onChange={setSurface}
            options={[
              { value: 'HOME', label: 'Home Layout' },
              { value: 'PRODUCT_CARD', label: 'Product Card' },
              { value: 'SEARCH', label: 'Search UX' },
              { value: 'RECOMMENDATIONS', label: 'Recommendations' },
            ]}
          />
          <Button type="submit" size="sm">Create 50/50 Test</Button>
        </form>
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        {(exps || []).map((exp: any) => (
          <Card key={exp._id} className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-[#123C2A]">{exp.name}</div>
                <div className="text-[11px] text-[#778078]">{exp.key} • {exp.surface}</div>
              </div>
              <Badge tone={exp.status === 'RUNNING' ? 'green' : exp.status === 'PAUSED' ? 'amber' : 'neutral'}>{exp.status}</Badge>
            </div>
            <div className="flex gap-2">
              {exp.variants?.map((v: any) => (
                <div key={v.name} className="flex-1 p-2 rounded-xl bg-[#F4F6F1]">
                  <strong>{v.name}</strong> ({v.allocation}%)
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              {exp.status !== 'RUNNING' && (
                <Button size="xs" onClick={async () => { await api.patch(`/admin/experiments/${exp._id}`, { status: 'RUNNING' }); qc.invalidateQueries({ queryKey: ['admin-experiments'] }); }}>
                  Start
                </Button>
              )}
              {exp.status === 'RUNNING' && (
                <Button size="xs" variant="outline" onClick={async () => { await api.patch(`/admin/experiments/${exp._id}`, { status: 'PAUSED' }); qc.invalidateQueries({ queryKey: ['admin-experiments'] }); }}>
                  Pause
                </Button>
              )}
              {exp.status !== 'COMPLETED' && (
                <Button size="xs" variant="ghost" onClick={async () => { await api.patch(`/admin/experiments/${exp._id}`, { status: 'COMPLETED' }); qc.invalidateQueries({ queryKey: ['admin-experiments'] }); }}>
                  Complete
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ==================== MODULE 14: PLATFORM HEALTH & OBSERVABILITY ====================
export function PlatformHealthPanel() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-health-metrics'],
    refetchInterval: 15_000,
    queryFn: async () => (await api.get<any>('/admin/health/metrics')).data,
  });

  if (isLoading || !data) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
          <Activity className="w-4 h-4" /> Platform Health & Observability
        </h3>
        <Button size="xs" variant="outline" onClick={() => refetch()}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Database" value={data.database.status.toUpperCase()} sublabel={data.database.pingMs !== null ? `Ping: ${data.database.pingMs} ms` : 'Unavailable'} />
        <StatCard label="API Latency (p95)" value={`${data.requests.latencyMs.p95} ms`} sublabel={`Avg ${data.requests.latencyMs.avg} ms • p50 ${data.requests.latencyMs.p50} ms`} />
        <StatCard label="Error Rate (5xx)" value={`${data.requests.errorRatePercent}%`} sublabel={`${data.requests.status5xx} 5xx / ${data.requests.total} req`} />
        <StatCard label="Live Sockets / Heap" value={`${data.sockets.connectedClients} clients`} sublabel={`Heap ${data.memoryMb.heapUsed}/${data.memoryMb.heapTotal} MB • Uptime ${data.uptimeSeconds}s`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2 text-xs">
          <h4 className="font-extrabold text-[#123C2A]">Background Job Health</h4>
          {(data.jobs || []).length === 0 ? (
            <p className="text-[#778078]">No job executions recorded yet since server startup.</p>
          ) : (
            data.jobs.map((j: any) => (
              <div key={j.name} className="p-2.5 rounded-xl bg-[#F4F6F1] flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#18251C]">{j.name}</div>
                  <div className="text-[10px] text-[#778078]">Runs: {j.runCount} • Errors: {j.errorCount}</div>
                </div>
                <Badge tone={j.errorCount > 0 ? 'amber' : 'green'}>{j.errorCount > 0 ? 'WARN' : 'OK'}</Badge>
              </div>
            ))
          )}
        </Card>

        <Card className="p-4 space-y-2 text-xs">
          <h4 className="font-extrabold text-[#123C2A]">Recent Sanitized 5xx Errors</h4>
          {(data.recentErrors || []).length === 0 ? (
            <p className="text-[#1f6a45] font-semibold">Zero 5xx server errors recorded since startup.</p>
          ) : (
            data.recentErrors.map((e: any, i: number) => (
              <div key={i} className="p-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200">
                <strong>{e.method} {e.route}</strong> — {e.message}
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}

// ==================== MODULE 4 & 5: ECO ANALYTICS & QUALITY REPORTS ====================
export function EcoAndQualityPanel() {
  const qc = useQueryClient();
  const { data: eco } = useQuery({
    queryKey: ['admin-eco-analytics'],
    queryFn: async () => (await api.get<any>('/admin/eco-analytics')).data,
  });
  const { data: reports } = useQuery({
    queryKey: ['admin-quality-reports'],
    queryFn: async () => (await api.get<any[]>('/admin/quality-reports')).data,
  });

  return (
    <div className="space-y-4">
      {eco && (
        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
            <Leaf className="w-4 h-4 text-[#1f6a45]" /> Eco Delivery Intelligence
          </h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <StatCard label="Completed Deliveries" value={eco.totalDeliveries} sublabel={`Total ${eco.totalDistanceKm} km`} />
            <StatCard label="Avg Delivery Distance" value={`${eco.avgDistanceKm} km`} />
            <StatCard label="EV Fleet Share" value={`${eco.evFleetPercent}%`} sublabel={`${eco.evRiders}/${eco.totalActiveRiders} riders`} />
            <StatCard label="Est. CO₂ Saved" value={`${eco.estCo2SavedKg} kg`} sublabel="Conservative benchmark" />
          </div>
          <p className="text-[11px] text-[#778078]">{eco.methodology}</p>
        </Card>
      )}

      <Card className="p-5 space-y-3 text-xs">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <ShieldCheck className="w-4 h-4" /> Freshness & Quality Incident Queue ({reports?.length ?? 0})
        </h3>
        {!(reports || []).length ? (
          <p className="text-[#778078] py-4 text-center">No customer quality or expiry reports submitted.</p>
        ) : (
          reports!.map((r: any) => (
            <div key={r._id} className="p-3 rounded-xl bg-[#F4F6F1] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#123C2A]">{r.reportNumber} • {r.type} {r.productName ? `— ${r.productName}` : ''}</div>
                <div className="text-[11px] text-[#556058]">{r.description}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={r.status === 'RESOLVED' ? 'green' : 'amber'}>{r.status}</Badge>
                {r.status !== 'RESOLVED' && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={async () => {
                      await api.patch(`/admin/quality-reports/${r._id}`, { status: 'RESOLVED', resolutionNote: 'Reviewed by operations' });
                      qc.invalidateQueries({ queryKey: ['admin-quality-reports'] });
                    }}
                  >
                    Resolve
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

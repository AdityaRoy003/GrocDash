import React, { Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Store,
  Users,
  ShoppingBag,
  Tag,
  ShieldAlert,
  Settings,
  LogOut,
  FileText,
  IndianRupee,
  MapPin,
  Package,
  Bike,
  AlertTriangle,
  Award,
  Megaphone,
  Menu,
  X,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar } from 'recharts';
import { getErrorMessage } from '@grocdash/api-client';
import { GrocDashLogo, Badge, Button, Card, ErrorBoundary, Input, Skeleton, SplashLoader, StatCard, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, disconnectSocket, getSocket, setUnauthorizedHandler } from './lib/api';

const RecruitmentPanel = React.lazy(() => import('./components/RecruitmentPanel').then((m) => ({ default: m.RecruitmentPanel })));
const OrdersAdminPanel = React.lazy(() => import('./components/OpsPanels').then((m) => ({ default: m.OrdersAdminPanel })));
const StoresAdminPanel = React.lazy(() => import('./components/OpsPanels').then((m) => ({ default: m.StoresAdminPanel })));
const UsersAdminPanel = React.lazy(() => import('./components/OpsPanels').then((m) => ({ default: m.UsersAdminPanel })));
const ZonesAdminPanel = React.lazy(() => import('./components/OpsPanels').then((m) => ({ default: m.ZonesAdminPanel })));
const LowStockPanel = React.lazy(() => import('./components/OpsPanels').then((m) => ({ default: m.LowStockPanel })));
const ProductsAdminPanel = React.lazy(() => import('./components/CatalogFinancePanels').then((m) => ({ default: m.ProductsAdminPanel })));
const PaymentsPayoutsPanel = React.lazy(() => import('./components/CatalogFinancePanels').then((m) => ({ default: m.PaymentsPayoutsPanel })));
const IncentivesAdminPanel = React.lazy(() => import('./components/CatalogFinancePanels').then((m) => ({ default: m.IncentivesAdminPanel })));
const BroadcastPanel = React.lazy(() => import('./components/CatalogFinancePanels').then((m) => ({ default: m.BroadcastPanel })));

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } });

function AdminLogin({ onLogin }: { onLogin: (u: any) => void }) {
  const [email, setEmail] = useState('superadmin@grocdash.in');
  const [password, setPassword] = useState('Password@123');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr('');
    try {
      const res = await api.post<any>('/auth/login', { email, password });
      api.setTokens(res.data.accessToken, res.data.refreshToken);
      onLogin(res.data.user);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#0d2d1f]">
      <Card className="w-full max-w-md p-8 space-y-5">
        <GrocDashLogo size="lg" subtitle="Super Admin Control" className="mx-auto" />
        {err && <StatusBanner tone="red">{err}</StatusBanner>}
        <form onSubmit={submit} className="space-y-3">
          <Input label="Admin Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={loading}>Sign In to Admin Console</Button>
        </form>
        <div className="text-[11px] text-[#778078] bg-[#F4F6F1] p-3 rounded-xl">
          SUPER_ADMIN: <strong>superadmin@grocdash.in</strong> / <strong>Password@123</strong><br />
          ADMIN: <strong>admin@grocdash.in</strong> / <strong>Password@123</strong>
        </div>
      </Card>
    </div>
  );
}

type AdminTab =
  | 'overview'
  | 'recruitment'
  | 'orders'
  | 'stores'
  | 'users'
  | 'products'
  | 'payments'
  | 'incentives'
  | 'coupons'
  | 'zones'
  | 'lowstock'
  | 'broadcasts'
  | 'tickets'
  | 'audit'
  | 'config';

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'recruitment',
  'orders',
  'stores',
  'users',
  'products',
  'payments',
  'incentives',
  'coupons',
  'zones',
  'lowstock',
  'broadcasts',
  'tickets',
  'audit',
  'config',
];

function getInitialAdminTab(): AdminTab {
  const t = new URLSearchParams(window.location.search).get('tab') as AdminTab;
  return VALID_ADMIN_TABS.includes(t) ? t : 'overview';
}

function AdminConsole({ user, onLogout }: { user: any; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [tab, setTabState] = useState<AdminTab>(getInitialAdminTab);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [couponForm, setCouponForm] = useState({ code: '', description: '', discountType: 'PERCENT', discountValue: '10', minOrderPaise: '29900', expiresAt: '2027-06-30' });
  const [configDraft, setConfigDraft] = useState<any>(null);

  function setTab(next: AdminTab) {
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.toString());
  }

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const { data: overview } = useQuery({ queryKey: ['admin-overview'], queryFn: async () => (await api.get<any>('/admin/overview')).data });
  const { data: coupons } = useQuery({ queryKey: ['admin-coupons'], enabled: tab === 'coupons', queryFn: async () => (await api.get<any[]>('/admin/coupons')).data });
  const { data: tickets } = useQuery({ queryKey: ['admin-tickets'], enabled: tab === 'tickets', queryFn: async () => (await api.get<any[]>('/admin/tickets')).data });
  const { data: logs } = useQuery({ queryKey: ['admin-audit'], enabled: tab === 'audit', queryFn: async () => (await api.get<any[]>('/admin/audit-logs')).data });
  const { data: config } = useQuery({
    queryKey: ['admin-config'],
    enabled: tab === 'config',
    queryFn: async () => {
      const data = (await api.get<any>('/admin/config')).data;
      setConfigDraft(data);
      return data;
    },
  });

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onTick = () => queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    const onNotif = (p: any) => setNotice(`${p.title}: ${p.message}`);
    socket.on('admin:metrics_tick', onTick);
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('admin:metrics_tick', onTick);
      socket.off('notification:new', onNotif);
    };
  }, [queryClient]);

  const k = overview?.kpis || {};

  const navItems: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview & KPIs', icon: LayoutDashboard },
    { id: 'recruitment', label: 'Partner Recruitment', icon: Bike },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'stores', label: 'Stores', icon: Store },
    { id: 'users', label: 'Customers & Riders', icon: Users },
    { id: 'products', label: 'Products Catalog', icon: Package },
    { id: 'payments', label: 'Payments & Payouts', icon: IndianRupee },
    { id: 'incentives', label: 'Rider Incentives', icon: Award },
    { id: 'coupons', label: 'Coupons & Offers', icon: Tag },
    { id: 'zones', label: 'Delivery Zones', icon: MapPin },
    { id: 'lowstock', label: 'Low-Stock Alerts', icon: AlertTriangle },
    { id: 'broadcasts', label: 'Broadcasts', icon: Megaphone },
    { id: 'tickets', label: 'Support Tickets', icon: FileText },
    { id: 'audit', label: 'Audit Logs', icon: ShieldAlert },
    { id: 'config', label: 'Platform Config', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-[#F4F6F1]">
      <aside className="w-64 bg-[#123C2A] text-white hidden lg:flex flex-col p-5 shrink-0">
        <GrocDashLogo variant="dark" subtitle="Enterprise Admin" />
        <div className="mt-6 space-y-1 flex-1 overflow-y-auto pr-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                tab === item.id ? 'bg-[#A8E64C] text-[#123C2A]' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.id === 'lowstock' && k.lowStockAlerts > 0 && (
                <span className="ml-auto px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">{k.lowStockAlerts}</span>
              )}
            </button>
          ))}
        </div>
        <div className="pt-4 border-t border-white/15 text-xs space-y-1">
          <div className="font-bold">{user.name}</div>
          <Badge tone="lime">{user.role}</Badge>
          <button onClick={onLogout} className="block pt-2 text-[#FFB84D] hover:underline inline-flex items-center gap-1 cursor-pointer">
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/50 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenu(false);
          }}
        >
          <div className="w-64 max-w-[82vw] bg-[#123C2A] text-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <GrocDashLogo variant="dark" size="sm" subtitle="Admin" />
              <button onClick={() => setMobileMenu(false)} aria-label="Close navigation menu" className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-1 flex-1 overflow-y-auto pr-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setTab(item.id); setMobileMenu(false); }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    tab === item.id ? 'bg-[#A8E64C] text-[#123C2A]' : 'text-white/80'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'lowstock' && k.lowStockAlerts > 0 && (
                    <span className="ml-auto px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">{k.lowStockAlerts}</span>
                  )}
                </button>
              ))}
            </div>
            <div className="pt-4 mt-3 border-t border-white/15 text-xs space-y-1.5">
              <div className="font-bold truncate">{user.name}</div>
              <Badge tone="lime">{user.role}</Badge>
              <button
                type="button"
                onClick={() => { setMobileMenu(false); onLogout(); }}
                className="block pt-2 text-[#FFB84D] hover:underline inline-flex items-center gap-1.5 font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 p-4 md:p-8 space-y-6 overflow-x-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenu(true)} className="lg:hidden h-10 w-10 rounded-xl bg-white border flex items-center justify-center cursor-pointer">
              <Menu className="w-5 h-5 text-[#123C2A]" />
            </button>
            <div>
              <h1 className="text-2xl font-extrabold text-[#123C2A] capitalize">
                {tab === 'overview' ? 'Platform Overview' : navItems.find((n) => n.id === tab)?.label || tab}
              </h1>
              <p className="text-xs text-[#778078]">Live MongoDB metrics • zero hardcoded dashboard numbers</p>
            </div>
          </div>
          <Badge tone="green">● Live • Bengaluru Launch</Badge>
        </div>

        {notice && (
          <StatusBanner tone="green">
            {notice}
            <button onClick={() => setNotice('')} className="ml-auto font-bold underline cursor-pointer">Dismiss</button>
          </StatusBanner>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Gross Merchandise Value" value={formatINR(k.gmvPaise ?? 0)} icon={<IndianRupee className="w-5 h-5" />} accent="green" />
              <StatCard label="Net Revenue (Comm+Fee)" value={formatINR(k.netRevenuePaise ?? 0)} icon={<LayoutDashboard className="w-5 h-5" />} accent="lime" />
              <StatCard label="Total Orders" value={k.totalOrders ?? 0} sublabel={`AOV: ${formatINR(k.avgOrderValuePaise ?? 0)} • Cancel: ${k.cancellationRatePercent ?? 0}%`} icon={<ShoppingBag className="w-5 h-5" />} accent="green" />
              <StatCard label="Active Stores / Riders" value={`${k.activeStores ?? 0} / ${k.activeRiders ?? 0}`} icon={<Store className="w-5 h-5" />} accent="lime" />
              <StatCard label="Customers" value={k.totalCustomers ?? 0} sublabel={`Repeat: ${k.repeatRatePercent ?? 0}%`} accent="green" />
              <StatCard label="Pending Orders" value={k.pendingOrders ?? 0} accent="amber" />
              <StatCard label="Pending Refunds" value={k.pendingRefunds ?? 0} accent="red" />
              <button type="button" onClick={() => setTab('lowstock')} className="text-left cursor-pointer">
                <StatCard label="Low-Stock Alerts →" value={k.lowStockAlerts ?? 0} sublabel="Click to inspect SKUs" accent="red" />
              </button>
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <Card className="p-5">
                <h3 className="font-extrabold text-[#123C2A] mb-4">14-Day GMV Trend (₹)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={(overview?.revenueTrend || []).map((d: any) => ({ ...d, gmv: Math.round(d.gmvPaise / 100) }))}>
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="gmv" stroke="#123C2A" fill="#A8E64C" fillOpacity={0.35} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-extrabold text-[#123C2A] mb-4">Store Performance (Orders)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview?.storePerformance || []}>
                      <XAxis dataKey="storeName" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="orders" fill="#123C2A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <Card className="p-5">
                <h3 className="font-extrabold text-[#123C2A] mb-4">Catalog Category Mix</h3>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview?.categoryBreakdown || []}>
                      <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="productCount" fill="#A8E64C" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-5 space-y-2.5">
                <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-[#FFB84D]" /> Risk & Fraud Monitoring</h3>
                {!overview?.fraudFlags?.length ? (
                  <p className="text-xs text-[#778078] py-6 text-center">No high-risk order flags right now.</p>
                ) : (
                  overview.fraudFlags.map((f: any) => (
                    <div key={f.orderId} className="flex justify-between text-xs p-2.5 rounded-xl bg-amber-50">
                      <span><strong>{f.orderNumber}</strong> — {f.reason}</span>
                      <span className="font-bold">{formatINR(f.amountPaise)}</span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        )}

        <Suspense fallback={<div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>}>
          {tab === 'recruitment' && <RecruitmentPanel onNotice={setNotice} />}
          {tab === 'orders' && <OrdersAdminPanel onNotice={setNotice} />}
          {tab === 'stores' && <StoresAdminPanel onNotice={setNotice} />}
          {tab === 'users' && <UsersAdminPanel onNotice={setNotice} />}
          {tab === 'products' && <ProductsAdminPanel onNotice={setNotice} />}
          {tab === 'payments' && <PaymentsPayoutsPanel onNotice={setNotice} />}
          {tab === 'incentives' && <IncentivesAdminPanel onNotice={setNotice} />}
          {tab === 'zones' && <ZonesAdminPanel onNotice={setNotice} />}
          {tab === 'lowstock' && <LowStockPanel />}
          {tab === 'broadcasts' && <BroadcastPanel onNotice={setNotice} />}
        </Suspense>

        {tab === 'coupons' && (
          <div className="grid lg:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3 h-fit">
              <h3 className="font-extrabold text-[#123C2A]">Create Coupon</h3>
              <Input label="Code" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} />
              <Input label="Description" value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Value (paise for FLAT or %)" type="number" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} />
                <Input label="Expires At" type="date" value={couponForm.expiresAt} onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })} />
              </div>
              <Button
                onClick={async () => {
                  try {
                    await api.post('/admin/coupons', {
                      ...couponForm,
                      discountValue: Number(couponForm.discountValue),
                      minOrderPaise: Number(couponForm.minOrderPaise),
                      perUserLimit: 3,
                    });
                    queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
                    setNotice('Coupon created!');
                  } catch (err) {
                    setNotice(getErrorMessage(err, 'Could not create coupon'));
                  }
                }}
              >
                Create Coupon
              </Button>
            </Card>
            <Card className="p-5 space-y-2">
              {(coupons || []).map((c: any) => (
                <div key={c._id} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs">
                  <div><strong className="text-[#123C2A]">{c.code}</strong><div>{c.description}</div></div>
                  <Button
                    size="xs"
                    variant={c.isActive ? 'secondary' : 'outline'}
                    onClick={async () => {
                      await api.patch(`/admin/coupons/${c._id}`, { isActive: !c.isActive });
                      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
                    }}
                  >
                    {c.isActive ? `${c.usedCount} used • ON` : 'OFF'}
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {tab === 'tickets' && (
          <div className="space-y-3">
            {(tickets || []).length === 0 ? <Card className="p-8 text-center text-xs text-[#778078]">No support tickets yet.</Card> : tickets!.map((t: any) => (
              <Card key={t._id} className="p-4 text-xs space-y-2">
                <div className="flex justify-between"><strong>{t.ticketNumber}: {t.subject}</strong><Badge tone={t.priority === 'HIGH' ? 'red' : 'amber'}>{t.status}</Badge></div>
                <div>From: {t.userId?.name} ({t.userId?.email})</div>
                <div className="flex gap-2">
                  <Button size="xs" variant="outline" onClick={async () => {
                    await api.post(`/admin/tickets/${t._id}/reply`, { text: 'We are reviewing your request and will update shortly.', status: 'IN_PROGRESS' });
                    queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
                  }}>Acknowledge</Button>
                  <Button size="xs" variant="secondary" onClick={async () => {
                    await api.post(`/admin/tickets/${t._id}/reply`, { text: 'Issue resolved. Thank you for reaching out!', status: 'RESOLVED' });
                    queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
                  }}>Mark Resolved</Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'audit' && (
          <Card className="p-5 space-y-2 max-h-[600px] overflow-y-auto">
            {(logs || []).map((l: any) => (
              <div key={l._id} className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs flex justify-between gap-2">
                <span><strong>{l.action}</strong> on {l.entity} ({l.actorRole || 'system'})</span>
                <span className="text-[#778078] shrink-0">{new Date(l.createdAt).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </Card>
        )}

        {tab === 'config' && (configDraft || config) && (
          <Card className="p-6 max-w-xl space-y-4">
            {user.role !== 'SUPER_ADMIN' && (
              <StatusBanner tone="amber">Read-only view: Only SUPER_ADMIN can mutate critical platform settings.</StatusBanner>
            )}
            <Input label="City Name" value={(configDraft || config).cityName} onChange={(e) => setConfigDraft({ ...(configDraft || config), cityName: e.target.value })} />
            <Input label="Default Commission (%)" type="number" value={(configDraft || config).defaultCommissionPercent} onChange={(e) => setConfigDraft({ ...(configDraft || config), defaultCommissionPercent: Number(e.target.value) })} />
            <Input label="Free Delivery Threshold (paise)" type="number" value={(configDraft || config).freeDeliveryThresholdPaise} onChange={(e) => setConfigDraft({ ...(configDraft || config), freeDeliveryThresholdPaise: Number(e.target.value) })} />
            <Input label="Default Delivery Fee (paise)" type="number" value={(configDraft || config).defaultDeliveryFeePaise} onChange={(e) => setConfigDraft({ ...(configDraft || config), defaultDeliveryFeePaise: Number(e.target.value) })} />
            <Input label="Rider Base Payout (paise)" type="number" value={(configDraft || config).riderBasePayoutPaise ?? 3500} onChange={(e) => setConfigDraft({ ...(configDraft || config), riderBasePayoutPaise: Number(e.target.value) })} />
            {user.role === 'SUPER_ADMIN' && (
              <Button onClick={async () => {
                try {
                  await api.patch('/admin/config', configDraft);
                  setNotice('Platform configuration updated and audited!');
                } catch (err) {
                  setNotice(getErrorMessage(err, 'Could not save platform configuration'));
                }
              }}>
                Save Platform Configuration
              </Button>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      api.clearTokens();
      disconnectSocket();
      setUser(null);
    });
    if (!api.getToken()) return setChecked(true);
    api.get<any>('/auth/me').then((r) => setUser(r.data)).catch(() => api.clearTokens()).finally(() => setChecked(true));
  }, []);

  if (!checked) return <SplashLoader subtitle="Enterprise Admin" />;
  if (!user) return <ErrorBoundary fallbackTitle="Admin login error"><AdminLogin onLogin={setUser} /></ErrorBoundary>;

  return (
    <ErrorBoundary fallbackTitle="Admin Console ran into an error">
      <QueryClientProvider client={qc}>
        <AdminConsole
          user={user}
          onLogout={() => {
            api.clearTokens();
            disconnectSocket();
            setUser(null);
          }}
        />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

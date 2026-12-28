import React, { Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  ClipboardList,
  Boxes,
  CalendarClock,
  BarChart3,
  Users,
  Bell,
  Settings,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Package,
  TrendingUp,
  Power,
  Download,
  Volume2,
  VolumeX,
  Menu,
  X,
  Truck,
  Sparkles,
  History,
  Moon,
  Sun,
  Layers,
  ArrowLeftRight,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { GrocDashLogo, Badge, Button, Card, ConfirmDialog, ErrorBoundary, FloatingToast, Input, Skeleton, SplashLoader, StatCard, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, CUSTOMER_WEB_URL, disconnectSocket, getSocket, setUnauthorizedHandler } from './lib/api';
import { OrdersPanel } from './components/OrdersPanel';
import { InventoryPanel } from './components/InventoryPanel';
import { BatchesPanel } from './components/BatchesPanel';
import { StaffPanel, NotificationsPanel, SettingsPanel } from './components/StaffSettingsPanels';

const SuppliersPOPanel = React.lazy(() => import('./components/StoreOpsPanels').then((m) => ({ default: m.SuppliersPOPanel })));
const AIInventoryPanel = React.lazy(() => import('./components/StoreOpsPanels').then((m) => ({ default: m.AIInventoryPanel })));
const StoreTwinPanel = React.lazy(() => import('./components/StoreTwin3D').then((m) => ({ default: m.StoreTwinPanel })));
const StockTransfersPanel = React.lazy(() => import('./components/StockTransfersPanel').then((m) => ({ default: m.StockTransfersPanel })));

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

function playOrderChime() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.frequency.value = 784;
    osc.connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.frequency.value = 1046; }, 120);
    setTimeout(() => { osc.stop(); ctx.close(); }, 280);
  } catch {
    // ignore autoplay restriction
  }
}

function StoreLogin({ onLogin }: { onLogin: (user: any) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F4F6F1]">
      <Card className="w-full max-w-md p-8 space-y-5">
        <GrocDashLogo size="lg" subtitle="Store Partner Portal" className="mx-auto" />
        <p className="text-xs text-center text-[#778078]">Manage dark store orders, picking, packing, batches & live inventory.</p>
        {err && <StatusBanner tone="red">{err}</StatusBanner>}
        <form onSubmit={submit} className="space-y-3">
          <Input label="Store Manager / Staff Email" type="email" placeholder="owner@yourstore.in" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password" type="password" placeholder="Enter your password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={loading}>Sign In to Store Portal</Button>
        </form>
        <div className="text-[11px] text-[#778078] bg-[#F4F6F1] p-3 rounded-xl flex items-center justify-between gap-2">
          <div>Demo: <strong>store@grocdash.in</strong></div>
          <button
            type="button"
            onClick={() => { setEmail('store@grocdash.in'); setPassword('Password@123'); }}
            className="font-bold text-[#123C2A] underline shrink-0 cursor-pointer"
          >
            Fill Demo
          </button>
        </div>
        <div className="text-center text-[11px] text-[#778078]">
          Want to list your local store?{' '}
          <a href={CUSTOMER_WEB_URL} className="font-bold text-[#123C2A] underline">Submit Partnership Enquiry →</a>
        </div>
      </Card>
    </div>
  );
}

const AuditMovementsPanel = React.lazy(() => import('./components/StoreOpsPanels').then((m) => ({ default: m.AuditMovementsPanel })));
const VALID_STORE_TABS = ['overview', 'orders', 'inventory', 'batches', 'twin', 'transfers', 'suppliers', 'ai', 'analytics', 'employees', 'notifications', 'audit', 'settings'] as const;
type StoreTab = (typeof VALID_STORE_TABS)[number];

function getInitialStoreTab(): StoreTab {
  const t = new URLSearchParams(window.location.search).get('tab');
  return VALID_STORE_TABS.includes(t as StoreTab) ? (t as StoreTab) : 'overview';
}

function DashboardShell({ user, onLogout }: { user: any; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [tab, setTabState] = useState<StoreTab>(getInitialStoreTab);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [kioskMode, setKioskMode] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('grocdash_store_dark') === 'true'; } catch { return false; }
  });
  const [storeToggleOpen, setStoreToggleOpen] = useState(false);
  const [liveAlert, setLiveAlert] = useState('');

  useEffect(() => {
    try { localStorage.setItem('grocdash_store_dark', String(darkMode)); } catch { /* ignore */ }
  }, [darkMode]);

  function setTab(next: StoreTab) {
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.toString());
  }

  const { data: profile } = useQuery({ queryKey: ['store-profile'], queryFn: async () => (await api.get<any>('/store/profile')).data });
  const { data: analytics, isLoading: analyticsLoading } = useQuery({ queryKey: ['store-analytics'], queryFn: async () => (await api.get<any>('/store/analytics')).data });
  const { data: notifData } = useQuery({ queryKey: ['store-notifications'], queryFn: async () => (await api.get<any>('/store/notifications')).data });

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNewOrder = (payload: any) => {
      if (soundEnabled) playOrderChime();
      setLiveAlert(`New order ${payload.orderNumber} (${formatINR(payload.grandTotalPaise)}) received!`);
      queryClient.invalidateQueries({ queryKey: ['store-orders'] });
      queryClient.invalidateQueries({ queryKey: ['store-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['store-notifications'] });
    };
    const onLowStock = () => {
      queryClient.invalidateQueries({ queryKey: ['store-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['store-analytics'] });
    };
    socket.on('store:new_order', onNewOrder);
    socket.on('inventory:low_stock', onLowStock);
    return () => {
      socket.off('store:new_order', onNewOrder);
      socket.off('inventory:low_stock', onLowStock);
    };
  }, [queryClient, soundEnabled]);

  function exportSalesCsv() {
    const rows = [
      ['Date', 'Orders', 'Revenue (INR)'],
      ...(analytics?.dailySales || []).map((d: any) => [d.date, d.orders, (d.revenuePaise / 100).toFixed(2)]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grocdash-store-${profile?.code || 'sales'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function toggleStoreOpen(reason?: string) {
    if (!profile) return;
    await api.patch('/store/status', { isActive: !profile.isActive, ...(reason ? { reason } : {}) });
    queryClient.invalidateQueries({ queryKey: ['store-profile'] });
    setStoreToggleOpen(false);
    setLiveAlert(profile.isActive ? 'Store paused — customers will not place new orders.' : 'Store is now LIVE and accepting orders!');
  }

  const navItems: Array<{ id: StoreTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Packing', icon: ClipboardList },
    { id: 'inventory', label: 'Inventory & Pricing', icon: Boxes },
    { id: 'batches', label: 'Batches & Expiry', icon: CalendarClock },
    { id: 'twin', label: 'Digital Twin 3D', icon: Layers },
    { id: 'transfers', label: 'Stock Transfers', icon: ArrowLeftRight },
    { id: 'suppliers', label: 'Suppliers & POs', icon: Truck },
    { id: 'ai', label: 'AI Inventory', icon: Sparkles },
    { id: 'analytics', label: 'Sales Analytics', icon: BarChart3 },
    { id: 'employees', label: 'Staff & Shifts', icon: Users },
    { id: 'notifications', label: 'Alerts', icon: Bell },
    { id: 'audit', label: 'Stock & Audit', icon: History },
    { id: 'settings', label: 'Store Profile', icon: Settings },
  ];

  const unread = notifData?.unreadCount ?? 0;

  return (
    <div className={`min-h-screen flex transition-colors ${darkMode ? 'store-dark bg-[#0b1912]' : 'bg-[#F4F6F1]'}`}>
      {/* Desktop Sidebar */}
      {!kioskMode && (
      <aside className="w-64 bg-[#123C2A] text-white hidden md:flex flex-col p-5 shrink-0">
        <GrocDashLogo variant="dark" subtitle="Store Console" />
        <div className="mt-6 space-y-1 flex-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                tab === item.id ? 'bg-[#A8E64C] text-[#123C2A]' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-3"><item.icon className="w-4 h-4" /> {item.label}</span>
              {item.id === 'notifications' && unread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold">{unread}</span>
              )}
            </button>
          ))}
        </div>
        <div className="pt-4 border-t border-white/15 space-y-2 text-xs">
          <div className="font-bold truncate">{user.name}</div>
          <Badge tone="lime">{user.role}</Badge>
          <button onClick={onLogout} className="block pt-1 inline-flex items-center gap-1.5 text-[#FFB84D] hover:underline cursor-pointer">
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/50 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenu(false);
          }}
        >
          <div className="w-64 max-w-[82vw] bg-[#123C2A] text-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <GrocDashLogo variant="dark" size="sm" subtitle="Store Console" />
              <button onClick={() => setMobileMenu(false)} className="text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-1 flex-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setTab(item.id); setMobileMenu(false); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                    tab === item.id ? 'bg-[#A8E64C] text-[#123C2A]' : 'text-white/80'
                  }`}
                >
                  <item.icon className="w-4 h-4" /> {item.label}
                </button>
              ))}
            </div>
            <button onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs text-[#FFB84D] pt-4 border-t border-white/15 cursor-pointer">
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <FloatingToast message={liveAlert} onClose={() => setLiveAlert('')} />
      <main className="flex-1 p-4 md:p-8 space-y-6 overflow-x-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenu(true)} className="md:hidden h-10 w-10 rounded-xl bg-white border flex items-center justify-center cursor-pointer">
              <Menu className="w-5 h-5 text-[#123C2A]" />
            </button>
            <div>
              <h1 className="text-2xl font-extrabold text-[#123C2A]">{profile?.name || 'GrocDash Store'}</h1>
              <p className="text-xs text-[#778078]">
                Code: {profile?.code} • Prep: {profile?.prepTimeMinutes}m • Radius: {profile?.serviceRadiusKm} km • SKUs: {analytics?.summary?.totalSkus ?? 0}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => { setKioskMode((v) => !v); if (!kioskMode) setTab('orders'); }}
              title="Toggle High-Contrast Packing Kiosk Mode"
              className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                kioskMode ? 'bg-[#123C2A] text-[#A8E64C] border-[#123C2A]' : 'bg-white text-[#123C2A] border-[#123C2A]/12'
              }`}
            >
              <span>{kioskMode ? 'Exit Focus Mode' : 'Focus / Kiosk'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title="Toggle new-order chime"
              className="h-9 px-3 rounded-xl bg-white border border-[#123C2A]/12 text-xs font-bold text-[#123C2A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#399918]" /> : <VolumeX className="w-4 h-4 text-[#778078]" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Chime ON' : 'Muted'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label="Toggle dark mode"
              className="h-9 w-9 rounded-xl bg-white border border-[#123C2A]/12 flex items-center justify-center text-[#123C2A] cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#FFB84D]" /> : <Moon className="w-4 h-4" />}
            </button>
            <Button size="xs" variant={profile?.isActive ? 'secondary' : 'danger'} onClick={() => setStoreToggleOpen(true)}>
              <Power className="w-3.5 h-3.5" /> {profile?.isActive ? 'STORE OPEN' : 'STORE PAUSED'}
            </Button>
          </div>
        </header>

        {/* Alerts now surface globally via FloatingToast so they are never missed when scrolled */}

        {/* KPI Row */}
        {analyticsLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
          </div>
        ) : !kioskMode && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Pending Orders" value={analytics?.summary?.pendingOrders ?? 0} icon={<ClipboardList className="w-5 h-5" />} accent="amber" />
            <StatCard label="Delivered Orders" value={analytics?.summary?.deliveredOrders ?? 0} icon={<CheckCircle2 className="w-5 h-5" />} accent="green" />
            <StatCard label="Store Revenue" value={formatINR(analytics?.summary?.totalRevenuePaise ?? 0)} sublabel={`AOV: ${formatINR(analytics?.summary?.averageOrderValuePaise ?? 0)}`} icon={<TrendingUp className="w-5 h-5" />} accent="lime" />
            <StatCard label="Low-Stock Alerts" value={analytics?.summary?.lowStockCount ?? 0} icon={<AlertTriangle className="w-5 h-5" />} accent="red" />
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Process Orders', sub: 'Pick, pack & dispatch', target: 'orders' as StoreTab, icon: ClipboardList },
                { label: 'Manage Stock', sub: 'Adjust qty & prices', target: 'inventory' as StoreTab, icon: Boxes },
                { label: 'Check Expiry', sub: 'Batches & write-offs', target: 'batches' as StoreTab, icon: CalendarClock },
                { label: 'Add Store Staff', sub: 'Shifts & access', target: 'employees' as StoreTab, icon: Users },
              ].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setTab(q.target)}
                  className="p-4 rounded-2xl bg-white border border-[#123C2A]/10 hover:border-[#123C2A]/35 text-left transition-all cursor-pointer"
                >
                  <q.icon className="w-5 h-5 text-[#123C2A] mb-2" />
                  <div className="font-bold text-sm text-[#18251C]">{q.label}</div>
                  <div className="text-[11px] text-[#778078]">{q.sub}</div>
                </button>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <Card className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-extrabold text-[#123C2A] text-sm">7-Day Revenue (₹)</h3>
                  <Button size="xs" variant="outline" onClick={exportSalesCsv}><Download className="w-3.5 h-3.5" /> CSV</Button>
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={(analytics?.dailySales || []).map((d: any) => ({ ...d, rupees: Math.round(d.revenuePaise / 100) }))}>
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="rupees" stroke="#123C2A" fill="#A8E64C" fillOpacity={0.35} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card className="p-5 space-y-3">
                <h3 className="font-extrabold text-[#123C2A] text-sm">Top Selling Products</h3>
                {(analytics?.topProducts || []).length === 0 ? (
                  <p className="text-xs text-[#778078] py-8 text-center">Orders fulfilled by your store will populate product rankings here.</p>
                ) : (
                  analytics.topProducts.map((p: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#F4F6F1]">
                      <span className="font-bold flex items-center gap-2"><Package className="w-4 h-4 text-[#123C2A]" /> {p.name}</span>
                      <span className="font-extrabold text-[#123C2A]">{p.qty} sold • {formatINR(p.revenuePaise)}</span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'orders' && <OrdersPanel onNotice={setLiveAlert} />}
        {tab === 'inventory' && <InventoryPanel onNotice={setLiveAlert} />}
        {tab === 'batches' && <BatchesPanel onNotice={setLiveAlert} />}

        {tab === 'analytics' && (
          <div className="space-y-5">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={exportSalesCsv}><Download className="w-4 h-4" /> Export Sales CSV</Button>
            </div>
            <div className="grid lg:grid-cols-2 gap-5">
              <Card className="p-5">
                <h3 className="font-extrabold text-[#123C2A] mb-4">7-Day Revenue (₹)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={(analytics?.dailySales || []).map((d: any) => ({ ...d, rupees: Math.round(d.revenuePaise / 100) }))}>
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="rupees" fill="#123C2A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-extrabold text-[#123C2A] mb-4">7-Day Orders</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics?.dailySales || []}>
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="orders" fill="#A8E64C" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>
        )}

        <Suspense fallback={<div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>}>
          {tab === 'suppliers' && <SuppliersPOPanel onNotice={setLiveAlert} />}
          {tab === 'ai' && <AIInventoryPanel onJump={(next) => setTab(next as StoreTab)} />}
          {tab === 'audit' && <AuditMovementsPanel />}
        </Suspense>

        {tab === 'twin' && <Suspense fallback={<Skeleton className="h-72" />}><StoreTwinPanel /></Suspense>}
        {tab === 'transfers' && <Suspense fallback={<Skeleton className="h-48" />}><StockTransfersPanel onNotice={setLiveAlert} /></Suspense>}
        {tab === 'employees' && <StaffPanel onNotice={setLiveAlert} />}
        {tab === 'notifications' && <NotificationsPanel />}
        {tab === 'settings' && profile && <SettingsPanel profile={profile} onNotice={setLiveAlert} />}
      </main>

      <ConfirmDialog
        open={storeToggleOpen}
        onClose={() => setStoreToggleOpen(false)}
        title={profile?.isActive ? 'Pause store order acceptance?' : 'Re-open store for customer orders?'}
        description={
          profile?.isActive
            ? 'Customers will temporarily be unable to place new orders at this store until you re-open.'
            : 'This store will immediately appear LIVE to customers in your serviceable area.'
        }
        confirmLabel={profile?.isActive ? 'Pause Store' : 'Open Store'}
        tone={profile?.isActive ? 'danger' : 'primary'}
        reasonLabel={profile?.isActive ? 'Closure reason (optional)' : undefined}
        reasonPlaceholder="e.g. Restocking / peak rush / maintenance"
        onConfirm={toggleStoreOpen}
      />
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

  if (!checked) return <SplashLoader subtitle="Store Partner Portal" />;
  if (!user) return <ErrorBoundary fallbackTitle="Store login error"><StoreLogin onLogin={setUser} /></ErrorBoundary>;

  return (
    <ErrorBoundary fallbackTitle="Store Console ran into an error">
      <QueryClientProvider client={qc}>
        <DashboardShell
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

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
  Search,
  Command,
  Radio,
  Sparkles,
  Wallet,
  KeyRound,
  Lock,
  Bell,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  CheckCheck,
  Globe,
  FlaskConical,
  Activity,
  Leaf,
  MessageSquare,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar } from 'recharts';
import { getErrorMessage } from '@grocdash/api-client';
import { GrocDashLogo, Badge, Button, Card, ErrorBoundary, FloatingToast, Input, Select, Skeleton, SplashLoader, StatCard, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, disconnectSocket, getSocket, setUnauthorizedHandler } from './lib/api';
import { CommandPalette } from './components/CommandPalette';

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
const LiveOpsPanel = React.lazy(() => import('./components/EnterprisePanels').then((m) => ({ default: m.LiveOpsPanel })));
const AIInsightsPanel = React.lazy(() => import('./components/EnterprisePanels').then((m) => ({ default: m.AIInsightsPanel })));
const FinanceSummaryPanel = React.lazy(() => import('./components/EnterprisePanels').then((m) => ({ default: m.FinanceSummaryPanel })));
const RolesPermissionsPanel = React.lazy(() => import('./components/EnterprisePanels').then((m) => ({ default: m.RolesPermissionsPanel })));
const SecurityCenterPanel = React.lazy(() => import('./components/EnterprisePanels').then((m) => ({ default: m.SecurityCenterPanel })));
const AICopilotPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.AICopilotPanel })));
const MultiCityPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.MultiCityPanel })));
const UnitEconomicsPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.UnitEconomicsPanel })));
const ExperimentsPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.ExperimentsPanel })));
const PlatformHealthPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.PlatformHealthPanel })));
const EcoAndQualityPanel = React.lazy(() => import('./components/EcosystemAdminPanels').then((m) => ({ default: m.EcoAndQualityPanel })));
const RiskAndB2BPanel = React.lazy(() => import('./components/EnterpriseExpansionPanels').then((m) => ({ default: m.RiskAndB2BPanel })));

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } });

function AdminLogin({ onLogin }: { onLogin: (u: any) => void }) {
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#09251A]">
      <Card className="w-full max-w-md p-8 space-y-5">
        <GrocDashLogo size="lg" subtitle="Enterprise Admin" className="mx-auto" />
        {err && <StatusBanner tone="red">{err}</StatusBanner>}
        <form onSubmit={submit} className="space-y-3">
          <Input label="Admin Email" type="email" placeholder="Enter your admin email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password" type="password" placeholder="Enter your password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={loading}>Sign In to Command Center</Button>
        </form>
        <p className="text-[11px] text-center text-[#778078]">
          Authorized personnel only. All admin sessions and sensitive actions are audited.
        </p>
      </Card>
    </div>
  );
}

type AdminTab =
  | 'overview'
  | 'liveops'
  | 'insights'
  | 'copilot'
  | 'orders'
  | 'products'
  | 'coupons'
  | 'experiments'
  | 'stores'
  | 'cities'
  | 'users'
  | 'recruitment'
  | 'incentives'
  | 'zones'
  | 'quality'
  | 'lowstock'
  | 'payments'
  | 'finance'
  | 'economics'
  | 'broadcasts'
  | 'tickets'
  | 'health'
  | 'risk'
  | 'audit'
  | 'roles'
  | 'security'
  | 'config';

const NAV_GROUPS: Array<{ title: string; items: Array<{ id: AdminTab; label: string; icon: any }> }> = [
  {
    title: 'Command Center',
    items: [
      { id: 'overview', label: 'Overview & KPIs', icon: LayoutDashboard },
      { id: 'liveops', label: 'Live Operations', icon: Radio },
      { id: 'insights', label: 'AI Business Insights', icon: Sparkles },
      { id: 'copilot', label: 'AI Business Copilot', icon: MessageSquare },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'products', label: 'Products Catalog', icon: Package },
      { id: 'coupons', label: 'Coupons & Offers', icon: Tag },
      { id: 'experiments', label: 'A/B Experiments', icon: FlaskConical },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'stores', label: 'Stores', icon: Store },
      { id: 'cities', label: 'Multi-City Engine', icon: Globe },
      { id: 'users', label: 'Customers & Riders', icon: Users },
      { id: 'recruitment', label: 'Partner Recruitment', icon: Bike },
      { id: 'incentives', label: 'Rider Incentives', icon: Award },
      { id: 'zones', label: 'Delivery Zones', icon: MapPin },
      { id: 'quality', label: 'Eco & Quality', icon: Leaf },
      { id: 'lowstock', label: 'Inventory Alerts', icon: AlertTriangle },
    ],
  },
  {
    title: 'Finance',
    items: [
      { id: 'payments', label: 'Payments & Payouts', icon: IndianRupee },
      { id: 'finance', label: 'Financial Summary', icon: Wallet },
      { id: 'economics', label: 'Unit Economics', icon: TrendingUp },
    ],
  },
  {
    title: 'Customer Experience',
    items: [
      { id: 'broadcasts', label: 'Broadcasts', icon: Megaphone },
      { id: 'tickets', label: 'Support Tickets', icon: FileText },
    ],
  },
  {
    title: 'Governance',
    items: [
      { id: 'health', label: 'Platform Health', icon: Activity },
      { id: 'risk', label: 'Risk & B2B', icon: ShieldAlert },
      { id: 'audit', label: 'Audit Logs', icon: ShieldAlert },
      { id: 'roles', label: 'Roles & Permissions', icon: KeyRound },
      { id: 'security', label: 'Security Center', icon: Lock },
      { id: 'config', label: 'Platform Config', icon: Settings },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));
const VALID_TABS = FLAT_NAV.map((i) => i.id);

function getInitialAdminTab(): AdminTab {
  const t = new URLSearchParams(window.location.search).get('tab') as AdminTab;
  return VALID_TABS.includes(t) ? t : 'overview';
}

function DeltaPill({ value }: { value?: number | null }) {
  if (value === undefined || value === null) {
    return <span className="inline-flex items-center text-[10px] font-semibold text-[#778078]">No prior data</span>;
  }
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold ${up ? 'text-[#1f6a45]' : 'text-red-600'}`}>
      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {up ? `+${value}%` : `${value}%`} vs prev
    </span>
  );
}

function AdminConsole({ user, onLogout }: { user: any; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [tab, setTabState] = useState<AdminTab>(getInitialAdminTab);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('grocdash_admin_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('grocdash_admin_dark') === 'true'; } catch { return false; }
  });
  const [recentTabs, setRecentTabs] = useState<AdminTab[]>(['overview']);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [days, setDays] = useState<number>(14);
  const [storeFilter, setStoreFilter] = useState<string>('ALL');
  const [couponForm, setCouponForm] = useState({ code: '', description: '', discountType: 'PERCENT', discountValue: '10', minOrderPaise: '29900', expiresAt: '2027-06-30' });
  const [configDraft, setConfigDraft] = useState<any>(null);
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const activeGroup = FLAT_NAV.find((n) => n.id === getInitialAdminTab())?.group || 'Command Center';
    return { [activeGroup]: true };
  });

  useEffect(() => {
    try { localStorage.setItem('grocdash_admin_sidebar_collapsed', String(collapsed)); } catch { /* ignore */ }
  }, [collapsed]);

  useEffect(() => {
    try { localStorage.setItem('grocdash_admin_dark', String(darkMode)); } catch { /* ignore */ }
  }, [darkMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  function setTab(next: AdminTab) {
    setTabState(next);
    setRecentTabs((prev) => [next, ...prev.filter((x) => x !== next)].slice(0, 4));
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.toString());
  }

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['admin-overview', days, storeFilter],
    queryFn: async () => (await api.get<any>(`/admin/overview?days=${days}${storeFilter !== 'ALL' ? `&storeId=${storeFilter}` : ''}`)).data,
  });
  const { data: notifData } = useQuery({ queryKey: ['admin-notifications'], queryFn: async () => (await api.get<any>('/admin/notifications')).data });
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
    const onNotif = (p: any) => {
      setNotice(`${p.title}: ${p.message}`);
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    };
    socket.on('admin:metrics_tick', onTick);
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('admin:metrics_tick', onTick);
      socket.off('notification:new', onNotif);
    };
  }, [queryClient]);

  const k = overview?.kpis || {};
  const activeMeta = FLAT_NAV.find((n) => n.id === tab);
  const unreadNotifs: number = notifData?.unreadCount ?? 0;

  function badgeFor(id: AdminTab): number {
    if (id === 'lowstock') return k.lowStockAlerts ?? 0;
    if (id === 'liveops') return k.delayedDeliveries ?? 0;
    if (id === 'recruitment') return k.pendingApps ?? 0;
    return 0;
  }

  function exportOverviewCsv() {
    const rows = [
      ['Date', 'GMV (INR)', 'Net Revenue (INR)', 'Orders'],
      ...(overview?.revenueTrend || []).map((d: any) => [
        d.date,
        (d.gmvPaise / 100).toFixed(2),
        (d.revenuePaise / 100).toFixed(2),
        d.orders,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grocdash-overview-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function markOneNotifRead(n: any) {
    if (!n) return;
    if (!n.isRead) {
      queryClient.setQueryData(['admin-notifications'], (prev: any) => {
        if (!prev) return prev;
        const list = (prev.notifications || []).map((item: any) =>
          item._id === n._id ? { ...item, isRead: true } : item
        );
        return { ...prev, notifications: list, unreadCount: list.filter((item: any) => !item.isRead).length };
      });
      try {
        await api.patch(`/admin/notifications/${n._id}/read`);
      } finally {
        queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
      }
    }
    if (typeof n.link === 'string' && n.link.includes('tab=tickets')) {
      setTab('tickets');
      setNotifOpen(false);
    }
  }

  async function markAllNotifsRead() {
    queryClient.setQueryData(['admin-notifications'], (prev: any) =>
      prev ? { ...prev, unreadCount: 0, notifications: (prev.notifications || []).map((n: any) => ({ ...n, isRead: true })) } : prev
    );
    try {
      await api.patch('/admin/notifications/read-all');
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    } catch {
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    }
  }

  return (
    <div className={`min-h-screen flex transition-colors ${darkMode ? 'admin-dark bg-[#0b1912]' : 'bg-[#F4F6F2]'}`}>
      {/* Desktop Collapsible Grouped Sidebar */}
      <aside className={`${collapsed ? 'w-[74px]' : 'w-64'} bg-[#09251A] text-white hidden lg:flex flex-col p-3.5 shrink-0 transition-all duration-200 border-r border-white/5`}>
        <div className="flex items-center justify-between gap-2 px-1.5 pb-3 border-b border-white/10">
          {!collapsed && <GrocDashLogo variant="dark" size="sm" subtitle="Enterprise Admin" />}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-8 w-8 rounded-lg hover:bg-white/10 text-white/75 flex items-center justify-center cursor-pointer mx-auto"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="mt-3 space-y-2.5 flex-1 overflow-y-auto pr-0.5 no-scrollbar">
          {NAV_GROUPS.map((group) => {
            const isOpen = collapsed || Boolean(openGroups[group.title]) || group.items.some((i) => i.id === tab);
            return (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => setOpenGroups((prev) => ({ ...prev, [group.title]: !isOpen }))}
                  className="w-full px-2.5 py-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45 hover:text-white/75 cursor-pointer"
                >
                  <span>{group.title}</span>
                  <span>{isOpen ? '−' : '+'}</span>
                </button>
              )}
              {isOpen && group.items.map((item) => {
                const count = badgeFor(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed ? item.label : undefined}
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      tab === item.id ? 'bg-[#A8E64C] text-[#09251A]' : 'text-white/80 hover:bg-white/10'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && count > 0 && (
                      <span className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-bold ${item.id === 'lowstock' || item.id === 'liveops' ? 'bg-red-500 text-white' : 'bg-[#FFB84D] text-[#09251A]'}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            );
          })}
        </nav>

        <div className="pt-3 mt-2 border-t border-white/10 text-xs space-y-1.5 px-1">
          {!collapsed && (
            <>
              <div className="font-bold truncate">{user.name}</div>
              <Badge tone="lime">{user.role}</Badge>
            </>
          )}
          <button onClick={onLogout} className="block pt-1 text-[#FFB84D] hover:underline inline-flex items-center gap-1.5 cursor-pointer">
            <LogOut className="w-3.5 h-3.5" /> {!collapsed && 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/55 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenu(false);
          }}
        >
          <div className="w-72 max-w-[84vw] bg-[#09251A] text-white p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/10">
              <GrocDashLogo variant="dark" size="sm" subtitle="Enterprise Admin" />
              <button onClick={() => setMobileMenu(false)} aria-label="Close navigation menu" className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4 flex-1 overflow-y-auto pr-1">
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="space-y-1">
                  <div className="px-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40">{group.title}</div>
                  {group.items.map((item) => {
                    const count = badgeFor(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { setTab(item.id); setMobileMenu(false); }}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          tab === item.id ? 'bg-[#A8E64C] text-[#09251A]' : 'text-white/80'
                        }`}
                      >
                        <item.icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                        {count > 0 && <span className="ml-auto px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">{count}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="pt-3 mt-3 border-t border-white/15 text-xs space-y-1.5">
              <div className="font-bold truncate">{user.name}</div>
              <Badge tone="lime">{user.role}</Badge>
              <button type="button" onClick={() => { setMobileMenu(false); onLogout(); }} className="block pt-1 text-[#FFB84D] hover:underline inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      <FloatingToast message={notice} onClose={() => setNotice('')} />
      {/* Main Content */}
      <main className="flex-1 p-3.5 sm:p-6 md:p-7 space-y-5 overflow-x-hidden min-w-0">
        {/* Top Command Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => { setNotifOpen(false); setMobileMenu(true); }} aria-label="Open menu" className="lg:hidden h-10 w-10 rounded-xl bg-white border border-[#123C2A]/12 flex items-center justify-center shrink-0 cursor-pointer">
              <Menu className="w-5 h-5 text-[#123C2A]" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#778078] truncate">
                {activeMeta?.group || 'Command Center'} / <span className="text-[#123C2A]">{activeMeta?.label || tab}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#123C2A] truncate">
                {tab === 'overview' ? 'Executive Overview' : activeMeta?.label || tab}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="h-9 px-3 rounded-xl bg-white border border-[#123C2A]/12 text-xs font-semibold text-[#556058] hover:border-[#123C2A]/35 inline-flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#123C2A]" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden md:inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F4F6F1] text-[#123C2A]">
                <Command className="w-2.5 h-2.5" />K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Admin notifications"
              className="relative h-9 w-9 rounded-xl bg-white border border-[#123C2A]/12 flex items-center justify-center text-[#123C2A] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#FFB84D] text-[#09251A] text-[10px] font-extrabold flex items-center justify-center">
                  {unreadNotifs > 99 ? '99+' : unreadNotifs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label="Toggle dark mode"
              className="h-9 w-9 rounded-xl bg-white border border-[#123C2A]/12 flex items-center justify-center text-[#123C2A] cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#FFB84D]" /> : <Moon className="w-4 h-4" />}
            </button>

            {notifOpen && (
              <>
                <div className="sm:hidden fixed inset-0 z-30 bg-black/30" onClick={() => setNotifOpen(false)} />
                <div className="fixed inset-x-3 top-28 sm:inset-x-auto sm:absolute sm:right-0 sm:top-11 z-40 sm:w-80 bg-white rounded-2xl shadow-2xl border border-[#123C2A]/12 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#123C2A]/8 flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#123C2A]">Alerts ({unreadNotifs})</span>
                    <div className="flex items-center gap-2">
                      {unreadNotifs > 0 && (
                        <button type="button" onClick={markAllNotifsRead} className="inline-flex items-center gap-1 font-bold text-[#123C2A] hover:underline cursor-pointer">
                          <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                        </button>
                      )}
                      <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close alerts" className="sm:hidden p-1 rounded-lg hover:bg-[#F4F6F1] text-[#556058] cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[60vh] sm:max-h-72 overflow-y-auto divide-y divide-[#123C2A]/6 text-xs">
                    {!(notifData?.notifications || []).length ? (
                      <div className="p-6 text-center text-[#778078]">No alerts yet.</div>
                    ) : (
                      notifData.notifications.slice(0, 10).map((n: any) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => markOneNotifRead(n)}
                          className={`w-full text-left p-3 transition-colors cursor-pointer ${
                            n.isRead ? 'hover:bg-[#F4F6F1]/70' : 'bg-[#A8E64C]/12 hover:bg-[#A8E64C]/22'
                          }`}
                        >
                          <div className="font-bold text-[#123C2A] flex items-center gap-1.5">
                            {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#399918] shrink-0" />}
                            <span>{n.title}</span>
                          </div>
                          <div className="text-[11px] text-[#556058] mt-0.5 line-clamp-2">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Recent Pages Quick Bar */}
        {recentTabs.length > 1 && (
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 text-[11px]">
            <span className="text-[#778078] font-semibold mr-1 shrink-0">Recent:</span>
            {recentTabs.map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => setTab(rt)}
                className={`shrink-0 px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                  tab === rt ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/10 text-[#556058]'
                }`}
              >
                {FLAT_NAV.find((n) => n.id === rt)?.label || rt}
              </button>
            ))}
          </div>
        )}

        {/* Alerts now surface globally via FloatingToast so they are never missed */}

        {/* EXECUTIVE OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            {/* Filters & Export Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5">
                {[
                  { d: 1, label: 'Today' },
                  { d: 7, label: '7 Days' },
                  { d: 14, label: '14 Days' },
                  { d: 30, label: '30 Days' },
                  { d: 90, label: '90 Days' },
                ].map((opt) => (
                  <button
                    key={opt.d}
                    type="button"
                    onClick={() => setDays(opt.d)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                      days === opt.d ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select
                    value={storeFilter}
                    align="right"
                    onChange={setStoreFilter}
                    options={[
                      { value: 'ALL', label: 'All Stores' },
                      ...(overview?.stores || []).map((s: any) => ({ value: s._id, label: `${s.name} (${s.code})` })),
                    ]}
                  />
                </div>
                <Button size="xs" variant="outline" onClick={exportOverviewCsv}><Download className="w-3.5 h-3.5" /> CSV</Button>
                <Button size="xs" variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print</Button>
              </div>
            </div>

            {overviewLoading ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                  <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
                </div>
                <div className="grid lg:grid-cols-2 gap-5"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                  <Card className="p-4 sm:p-5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-[#778078]">GMV ({days}d)</div>
                    <div className="text-xl sm:text-2xl font-extrabold text-[#123C2A]">{formatINR(k.gmvPaise ?? 0)}</div>
                    <DeltaPill value={k.gmvDeltaPct} />
                  </Card>
                  <Card className="p-4 sm:p-5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-[#778078]">Net Revenue</div>
                    <div className="text-xl sm:text-2xl font-extrabold text-[#123C2A]">{formatINR(k.netRevenuePaise ?? 0)}</div>
                    <DeltaPill value={k.revenueDeltaPct} />
                  </Card>
                  <Card className="p-4 sm:p-5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-[#778078]">Total Orders</div>
                    <div className="text-xl sm:text-2xl font-extrabold text-[#123C2A]">{k.totalOrders ?? 0}</div>
                    <div className="text-[10px] text-[#778078]">AOV: {formatINR(k.avgOrderValuePaise ?? 0)} • <DeltaPill value={k.ordersDeltaPct} /></div>
                  </Card>
                  <Card className="p-4 sm:p-5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-[#778078]">New / Total Customers</div>
                    <div className="text-xl sm:text-2xl font-extrabold text-[#123C2A]">{k.newCustomers ?? 0} / {k.totalCustomers ?? 0}</div>
                    <div className="text-[10px] text-[#778078]">Repeat: {k.repeatRatePercent ?? 0}% • <DeltaPill value={k.customersDeltaPct} /></div>
                  </Card>

                  <StatCard label="Active Stores / Riders" value={`${k.activeStores ?? 0} / ${k.activeRiders ?? 0}`} accent="lime" />
                  <button type="button" onClick={() => setTab('liveops')} className="text-left cursor-pointer">
                    <StatCard label="Delayed Orders →" value={k.delayedDeliveries ?? 0} sublabel={`Pending: ${k.pendingOrders ?? 0}`} accent="red" />
                  </button>
                  <button type="button" onClick={() => setTab('payments')} className="text-left cursor-pointer">
                    <StatCard label="Pending Refunds →" value={k.pendingRefunds ?? 0} sublabel={`Cancel: ${k.cancellationRatePercent ?? 0}%`} accent="amber" />
                  </button>
                  <button type="button" onClick={() => setTab('lowstock')} className="text-left cursor-pointer">
                    <StatCard label="Low / Out of Stock →" value={`${k.lowStockAlerts ?? 0} / ${k.outOfStockSkus ?? 0}`} sublabel="Click to inspect SKUs" accent="red" />
                  </button>
                </div>

                <div className="grid lg:grid-cols-2 gap-4 sm:gap-5">
                  <Card className="p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#123C2A] text-sm mb-3">GMV & Net Revenue Trend (₹)</h3>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={(overview?.revenueTrend || []).map((d: any) => ({ ...d, gmv: Math.round(d.gmvPaise / 100), rev: Math.round(d.revenuePaise / 100) }))}>
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} width={40} />
                          <Tooltip />
                          <Area type="monotone" dataKey="gmv" stroke="#123C2A" fill="#A8E64C" fillOpacity={0.35} />
                          <Area type="monotone" dataKey="rev" stroke="#399918" fill="#123C2A" fillOpacity={0.2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#123C2A] text-sm mb-3">Store Performance (Orders)</h3>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview?.storePerformance || []}>
                          <XAxis dataKey="storeName" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} width={28} />
                          <Tooltip />
                          <Bar dataKey="orders" fill="#123C2A" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#123C2A] text-sm mb-3">Payment Method Distribution</h3>
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview?.paymentBreakdown || []}>
                          <XAxis dataKey="method" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} width={28} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#FFB84D" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#123C2A] text-sm mb-3">Catalog Category Mix</h3>
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview?.categoryBreakdown || []}>
                          <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                          <YAxis tick={{ fontSize: 10 }} width={28} />
                          <Tooltip />
                          <Bar dataKey="productCount" fill="#A8E64C" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                </div>

                {/* Risk flags */}
                <Card className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-[#123C2A] text-sm flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-[#FFB84D]" /> Risk & Fraud Monitoring</h3>
                    <Button size="xs" variant="outline" onClick={() => setTab('insights')}>Open AI Insights →</Button>
                  </div>
                  {!overview?.fraudFlags?.length ? (
                    <p className="text-xs text-[#778078] py-4 text-center">No high-risk order flags in this period.</p>
                  ) : (
                    overview.fraudFlags.map((f: any) => (
                      <div key={f.orderId} className="flex justify-between gap-2 text-xs p-2.5 rounded-xl bg-amber-50">
                        <span><strong>{f.orderNumber}</strong> — {f.reason}</span>
                        <span className="font-bold shrink-0">{formatINR(f.amountPaise)}</span>
                      </div>
                    ))
                  )}
                </Card>
              </>
            )}
          </div>
        )}

        <Suspense fallback={<div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>}>
          {tab === 'liveops' && <LiveOpsPanel onNotice={setNotice} />}
          {tab === 'insights' && <AIInsightsPanel onJump={(id) => setTab(id as AdminTab)} />}
          {tab === 'copilot' && <AICopilotPanel />}
          {tab === 'recruitment' && <RecruitmentPanel onNotice={setNotice} />}
          {tab === 'orders' && <OrdersAdminPanel onNotice={setNotice} />}
          {tab === 'stores' && <StoresAdminPanel onNotice={setNotice} />}
          {tab === 'cities' && <MultiCityPanel onNotice={setNotice} />}
          {tab === 'users' && <UsersAdminPanel onNotice={setNotice} />}
          {tab === 'products' && <ProductsAdminPanel onNotice={setNotice} />}
          {tab === 'experiments' && <ExperimentsPanel onNotice={setNotice} />}
          {tab === 'payments' && <PaymentsPayoutsPanel onNotice={setNotice} />}
          {tab === 'finance' && <FinanceSummaryPanel />}
          {tab === 'economics' && <UnitEconomicsPanel />}
          {tab === 'incentives' && <IncentivesAdminPanel onNotice={setNotice} />}
          {tab === 'zones' && <ZonesAdminPanel onNotice={setNotice} />}
          {tab === 'quality' && <EcoAndQualityPanel />}
          {tab === 'lowstock' && <LowStockPanel />}
          {tab === 'broadcasts' && <BroadcastPanel onNotice={setNotice} />}
          {tab === 'health' && <PlatformHealthPanel />}
          {tab === 'risk' && <RiskAndB2BPanel currentRole={user.role} onNotice={setNotice} />}
          {tab === 'roles' && <RolesPermissionsPanel />}
          {tab === 'security' && <SecurityCenterPanel currentRole={user.role} onNotice={setNotice} />}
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
                <div key={c._id} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs gap-2">
                  <div><strong className="text-[#123C2A]">{c.code}</strong><div>{c.description}</div></div>
                  <Button
                    size="xs"
                    variant={c.isActive ? 'secondary' : 'outline'}
                    onClick={async () => {
                      try {
                        await api.patch(`/admin/coupons/${c._id}`, { isActive: !c.isActive });
                        queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
                      } catch (err) {
                        setNotice(getErrorMessage(err, 'Could not update coupon'));
                      }
                    }}
                  >
                    {c.isActive ? `${c.usedCount} used • ON` : 'OFF'}
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {tab === 'tickets' && (() => {
          const allTickets = tickets || [];
          const filteredTickets = ticketFilter === 'ALL' ? allTickets : allTickets.filter((t: any) => t.status === ticketFilter);
          async function sendTicketReply(ticketId: string, text: string, status?: string) {
            const clean = text.trim();
            if (!clean) {
              setNotice('Please type a reply before sending.');
              return;
            }
            try {
              await api.post(`/admin/tickets/${ticketId}/reply`, { text: clean, ...(status ? { status } : {}) });
              setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
              queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
              setNotice(status === 'RESOLVED' ? 'Ticket resolved and customer notified.' : 'Reply sent to customer.');
            } catch (err) {
              setNotice(getErrorMessage(err, 'Could not send reply'));
            }
          }
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 bg-white p-1 rounded-2xl border border-[#123C2A]/10">
                  {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => {
                    const count = st === 'ALL' ? allTickets.length : allTickets.filter((t: any) => t.status === st).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTicketFilter(st)}
                        className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          ticketFilter === st ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'
                        }`}
                      >
                        {st.replace('_', ' ')} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredTickets.length === 0 ? (
                <Card className="p-8 text-center text-xs text-[#778078]">No support tickets in this view.</Card>
              ) : (
                filteredTickets.map((t: any) => (
                  <Card key={t._id} className="p-4 sm:p-5 text-xs space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm text-[#123C2A]">{t.ticketNumber}: {t.subject}</strong>
                          <Badge tone="neutral">{t.category}</Badge>
                          <Badge tone={t.priority === 'HIGH' ? 'red' : 'amber'}>{t.priority || 'MEDIUM'}</Badge>
                        </div>
                        <div className="text-[#556058]">
                          From: <strong>{t.userId?.name || 'Customer'}</strong> ({t.userId?.email}{t.userId?.phone ? ` • ${t.userId.phone}` : ''}) •{' '}
                          {new Date(t.createdAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <Badge tone={t.status === 'RESOLVED' ? 'green' : t.status === 'IN_PROGRESS' ? 'amber' : 'red'}>
                        {t.status}
                      </Badge>
                    </div>

                    {/* Linked Order & Item Context */}
                    {(t.orderId || t.itemContext?.name) && (
                      <div className="p-3 rounded-xl bg-[#F4F6F1] border border-[#123C2A]/10 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {t.orderId?.orderNumber && (
                              <span className="font-extrabold text-[#123C2A]">Order {t.orderId.orderNumber}</span>
                            )}
                            {t.orderId?.status && <Badge tone="neutral">{t.orderId.status}</Badge>}
                            {t.orderId?.paymentMethod && (
                              <span className="text-[11px] text-[#556058]">
                                {t.orderId.paymentMethod} ({t.orderId.paymentStatus})
                              </span>
                            )}
                          </div>
                          {typeof t.orderId?.pricing?.grandTotalPaise === 'number' && (
                            <span className="font-extrabold text-[#123C2A]">
                              {formatINR(t.orderId.pricing.grandTotalPaise)}
                            </span>
                          )}
                        </div>
                        {t.itemContext?.name && (
                          <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFB84D]/25 text-[#123C2A] font-bold">
                            <span>Reported item:</span>
                            <span>
                              {t.itemContext.quantity ? `${t.itemContext.quantity}× ` : ''}
                              {t.itemContext.name}
                              {t.itemContext.unitLabel ? ` (${t.itemContext.unitLabel})` : ''}
                            </span>
                            {typeof t.itemContext.lineTotalPaise === 'number' && (
                              <span>• {formatINR(t.itemContext.lineTotalPaise)}</span>
                            )}
                          </div>
                        )}
                        {Array.isArray(t.orderId?.items) && t.orderId.items.length > 0 && (
                          <div className="text-[11px] text-[#556058]">
                            All items: {t.orderId.items.map((it: any) => `${it.quantity}× ${it.name}`).join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Attached customer photo evidence */}
                    {Array.isArray(t.attachments) && t.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {t.attachments.map((src: string, idx: number) => (
                          <a key={idx} href={src} target="_blank" rel="noreferrer" className="block h-16 w-16 rounded-xl overflow-hidden border border-[#123C2A]/15 hover:opacity-90">
                            <img src={src} alt={`Ticket attachment ${idx + 1}`} className="h-full w-full object-cover" />
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Conversation Thread */}
                    {Array.isArray(t.messages) && t.messages.length > 0 && (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {t.messages.map((m: any, i: number) => (
                          <div
                            key={i}
                            className={`p-2.5 rounded-xl ${
                              m.senderRole === 'CUSTOMER' ? 'bg-white border border-[#123C2A]/10' : 'bg-[#A8E64C]/18 border border-[#123C2A]/15'
                            }`}
                          >
                            <div className="flex justify-between gap-2 text-[10px] text-[#778078] mb-0.5">
                              <strong className="text-[#123C2A]">{m.senderName} ({m.senderRole})</strong>
                              <span>{new Date(m.createdAt).toLocaleString('en-IN')}</span>
                            </div>
                            <div className="text-[#18251C] whitespace-pre-wrap">{m.text}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Reply composer */}
                    <div className="pt-2 border-t border-[#123C2A]/8 space-y-2">
                      <textarea
                        rows={2}
                        placeholder="Write a reply to the customer..."
                        value={replyDrafts[t._id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t._id]: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border border-[#123C2A]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button size="xs" onClick={() => sendTicketReply(t._id, replyDrafts[t._id] || '', 'IN_PROGRESS')}>
                          Send Reply
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() =>
                            sendTicketReply(
                              t._id,
                              (replyDrafts[t._id] || '').trim() || 'Issue resolved. Thank you for reaching out!',
                              'RESOLVED'
                            )
                          }
                        >
                          {replyDrafts[t._id]?.trim() ? 'Send & Resolve' : 'Mark Resolved'}
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            sendTicketReply(t._id, 'We are reviewing your request and will update shortly.', 'IN_PROGRESS')
                          }
                        >
                          Acknowledge
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          );
        })()}

        {tab === 'audit' && (
          <Card className="p-5 space-y-2 max-h-[600px] overflow-y-auto">
            {(logs || []).map((l: any) => (
              <div key={l._id} className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs flex flex-wrap justify-between gap-2">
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
            <Input label="Rider Per-Km Payout (paise)" type="number" value={(configDraft || config).riderPerKmPaise ?? 800} onChange={(e) => setConfigDraft({ ...(configDraft || config), riderPerKmPaise: Number(e.target.value) })} />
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

      <CommandPalette
        open={paletteOpen}
        navItems={FLAT_NAV.map((n) => ({ id: n.id, label: `${n.group}: ${n.label}` }))}
        onClose={() => setPaletteOpen(false)}
        onJump={(id) => setTab(id as AdminTab)}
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

import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home, Package, Wallet, Activity, User, WifiOff, Flame, Clock, Star, TrendingUp, CheckCircle2 } from 'lucide-react';
import { GrocDashLogo, Badge, Button, Card, ErrorBoundary, FloatingToast, Input, SplashLoader, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, disconnectSocket, getSocket, setUnauthorizedHandler } from './lib/api';
import { COPY, type RiderLang } from './components/i18n';
import { RiderHeader, OnlineStatusToggle, PerformanceCard, NotificationCenter, RiderSkeleton } from './components/RiderPrimitives';
import { DeliveryMap } from './components/DeliveryMap';
import { OrdersTab } from './components/OrdersTab';
import { EarningsTab } from './components/EarningsTab';
import { ActivityTab } from './components/ActivityTab';
import { ProfileTab } from './components/ProfileTab';

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } });

function playPing() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, 180);
    navigator.vibrate?.([150, 80, 150]);
  } catch {
    // ignore autoplay restriction
  }
}

function RiderLogin({ onLogin }: { onLogin: (u: any) => void }) {
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [applicantId, setApplicantId] = useState('');
  const [trackingToken, setTrackingToken] = useState('');
  const [err, setErr] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [loading, setLoading] = useState(false);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr('');
    setOkMsg('');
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

  async function submitSetup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr('');
    setOkMsg('');
    try {
      const res = await api.post<any>('/delivery-partner/set-password', {
        applicantId: applicantId.trim().toUpperCase(),
        trackingToken: trackingToken.trim(),
        password,
      });
      setEmail(res.data.email);
      setMode('login');
      setOkMsg(`Password set for ${res.data.email}! Click Sign In below.`);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#09251A]">
      <Card className="w-full max-w-sm p-7 space-y-5">
        <GrocDashLogo size="lg" subtitle="GrocDash Rider" className="mx-auto" />
        <div className="grid grid-cols-2 bg-[#F4F6F1] rounded-xl p-1 text-xs font-bold">
          <button type="button" onClick={() => { setMode('login'); setErr(''); }} className={`py-2 rounded-lg cursor-pointer ${mode === 'login' ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'}`}>
            Sign In
          </button>
          <button type="button" onClick={() => { setMode('setup'); setErr(''); }} className={`py-2 rounded-lg cursor-pointer ${mode === 'setup' ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'}`}>
            Set Password
          </button>
        </div>

        {err && <StatusBanner tone="red">{err}</StatusBanner>}
        {okMsg && <StatusBanner tone="green">{okMsg}</StatusBanner>}

        {mode === 'login' ? (
          <form onSubmit={submitLogin} className="space-y-3">
            <Input label="Partner Email" type="email" placeholder="you@email.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Password" type="password" placeholder="Enter your password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" size="lg" className="w-full" loading={loading}>Sign In as Rider</Button>
          </form>
        ) : (
          <form onSubmit={submitSetup} className="space-y-3">
            <p className="text-[11px] text-[#778078]">Approved partner? Set your login password using your Application ID and private Tracking Token.</p>
            <Input label="Application ID" placeholder="GDP-2612-XXXX" required value={applicantId} onChange={(e) => setApplicantId(e.target.value.toUpperCase())} />
            <Input label="Private Tracking Token" placeholder="Paste token" required value={trackingToken} onChange={(e) => setTrackingToken(e.target.value)} />
            <Input label="New Password" type="password" placeholder="Min 8 chars (letter + number)" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" size="lg" className="w-full" loading={loading}>Set Password</Button>
          </form>
        )}

        <div className="text-[11px] text-[#778078] bg-[#F4F6F1] p-3 rounded-xl flex items-center justify-between gap-2">
          <div>Demo Rider: <strong>rider@grocdash.in</strong></div>
          <button
            type="button"
            onClick={() => { setMode('login'); setEmail('rider@grocdash.in'); setPassword('Password@123'); }}
            className="font-bold text-[#123C2A] underline shrink-0 cursor-pointer"
          >
            Fill Demo
          </button>
        </div>
      </Card>
    </div>
  );
}

const VALID_RIDER_TABS = ['home', 'orders', 'earnings', 'activity', 'profile'] as const;
type RiderTab = (typeof VALID_RIDER_TABS)[number];

function getInitialRiderTab(): RiderTab {
  const t = new URLSearchParams(window.location.search).get('tab');
  return VALID_RIDER_TABS.includes(t as RiderTab) ? (t as RiderTab) : 'home';
}

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw === 'true';
  } catch {
    return fallback;
  }
}

function RiderShell({ onLogout }: { onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [tab, setTabState] = useState<RiderTab>(getInitialRiderTab);
  const [earnRange, setEarnRange] = useState<'today' | 'week' | 'month'>('week');
  const [notifOpen, setNotifOpen] = useState(false);
  const [lang, setLangState] = useState<RiderLang>(() => {
    try {
      return localStorage.getItem('grocdash_rider_lang') === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const [darkMode, setDarkMode] = useState(() => readBoolPref('grocdash_rider_dark', false));
  const [soundEnabled, setSoundEnabled] = useState(() => readBoolPref('grocdash_rider_sound', true));
  const [toast, setToast] = useState<{ tone: 'green' | 'red' | 'amber'; text: string } | null>(null);
  const [sharingGps, setSharingGps] = useState(false);
  const [isOfflineNet, setIsOfflineNet] = useState(!navigator.onLine);

  function setTab(next: RiderTab) {
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.toString());
  }

  function setLang(next: RiderLang) {
    setLangState(next);
    try { localStorage.setItem('grocdash_rider_lang', next); } catch { /* ignore */ }
  }

  useEffect(() => {
    try { localStorage.setItem('grocdash_rider_dark', String(darkMode)); } catch { /* ignore */ }
  }, [darkMode]);

  useEffect(() => {
    try { localStorage.setItem('grocdash_rider_sound', String(soundEnabled)); } catch { /* ignore */ }
  }, [soundEnabled]);

  const t = COPY[lang];

  const { data: dash, isLoading: dashLoading } = useQuery({ queryKey: ['rider-dash'], queryFn: async () => (await api.get<any>('/delivery/dashboard')).data });
  const { data: assignments, isLoading: assignLoading } = useQuery({ queryKey: ['rider-assignments'], queryFn: async () => (await api.get<any>('/delivery/assignments')).data });
  const { data: earnings } = useQuery({ queryKey: ['rider-earnings', earnRange], enabled: tab === 'earnings' || tab === 'home', queryFn: async () => (await api.get<any>(`/delivery/earnings?range=${earnRange}`)).data });
  const { data: incentives } = useQuery({ queryKey: ['rider-incentives'], enabled: tab === 'earnings' || tab === 'home', queryFn: async () => (await api.get<any[]>('/delivery/incentives')).data });
  const { data: activity } = useQuery({ queryKey: ['rider-activity'], enabled: tab === 'activity', queryFn: async () => (await api.get<any>('/delivery/activity')).data });
  const { data: docInfo } = useQuery({ queryKey: ['rider-docs'], enabled: tab === 'profile', queryFn: async () => (await api.get<any>('/delivery/documents')).data });
  const { data: notifData } = useQuery({ queryKey: ['rider-notifications'], queryFn: async () => (await api.get<any>('/delivery/notifications')).data });
  const { data: tickets } = useQuery({ queryKey: ['rider-tickets'], enabled: tab === 'profile', queryFn: async () => (await api.get<any[]>('/delivery/tickets')).data });

  useEffect(() => {
    const up = () => setIsOfflineNet(false);
    const down = () => setIsOfflineNet(true);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onAssign = (p: any) => {
      if (soundEnabled) playPing();
      setToast({ tone: 'green', text: `New delivery offer: ${p.orderNumber} (${formatINR(p.payoutPaise)})` });
      queryClient.invalidateQueries({ queryKey: ['rider-dash'] });
      queryClient.invalidateQueries({ queryKey: ['rider-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['rider-notifications'] });
    };
    const onNotif = () => {
      if (soundEnabled) playPing();
      queryClient.invalidateQueries({ queryKey: ['rider-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['rider-dash'] });
    };
    socket.on('delivery:assigned', onAssign);
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('delivery:assigned', onAssign);
      socket.off('notification:new', onNotif);
    };
  }, [queryClient, soundEnabled]);

  function refreshAll() {
    queryClient.invalidateQueries({ queryKey: ['rider-dash'] });
    queryClient.invalidateQueries({ queryKey: ['rider-assignments'] });
    queryClient.invalidateQueries({ queryKey: ['rider-earnings'] });
    queryClient.invalidateQueries({ queryKey: ['rider-activity'] });
    queryClient.invalidateQueries({ queryKey: ['rider-notifications'] });
  }

  async function setAvailability(status: 'ONLINE' | 'ON_BREAK' | 'OFFLINE') {
    try {
      await api.patch('/delivery/availability', { status });
      setToast({ tone: status === 'ONLINE' ? 'green' : 'amber', text: `Status updated to ${status.replace('_', ' ')}` });
      refreshAll();
    } catch (err: any) {
      setToast({ tone: 'red', text: err.message });
    }
  }

  function shareGps(orderId?: string) {
    if (!navigator.geolocation) return setToast({ tone: 'red', text: 'GPS not supported on this device.' });
    setSharingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.post('/delivery/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            orderId,
          });
          setToast({ tone: 'green', text: 'Live GPS coordinate updated.' });
          refreshAll();
        } catch (err: any) {
          setToast({ tone: 'red', text: err.message });
        } finally {
          setSharingGps(false);
        }
      },
      () => {
        setSharingGps(false);
        setToast({ tone: 'red', text: 'GPS permission denied. Enable location in browser settings.' });
      }
    );
  }

  const profile = dash?.user;
  const availability: 'ONLINE' | 'ON_BREAK' | 'OFFLINE' = dash?.availabilityStatus || 'OFFLINE';
  const activeDelivery = dash?.activeDeliveries?.[0] || assignments?.active?.[0] || null;
  const target = dash?.dailyTarget;

  return (
    <div className={`min-h-screen flex flex-col max-w-md mx-auto shadow-2xl transition-colors ${darkMode ? 'rider-dark bg-[#091d14]' : 'bg-[#F4F6F1]'}`}>
      <RiderHeader
        name={profile?.name || 'Rider'}
        verificationStatus={profile?.riderProfile?.verificationStatus}
        availabilityStatus={availability}
        unreadCount={notifData?.unreadCount ?? dash?.unreadNotifications ?? 0}
        darkMode={darkMode}
        onToggleNotif={() => setNotifOpen(true)}
        onAvailabilityChange={setAvailability}
      />

      {isOfflineNet && (
        <div className="bg-red-600 text-white text-xs font-bold px-4 py-2 flex items-center gap-2">
          <WifiOff className="w-4 h-4" /> Offline — active delivery data preserved. Reconnecting...
        </div>
      )}

      <FloatingToast
        message={toast?.text || ''}
        tone={toast?.tone}
        onClose={() => setToast(null)}
      />
      <main className="flex-1 p-4 space-y-4 overflow-y-auto pb-[calc(6.5rem+env(safe-area-inset-bottom))]">

        {/* HOME DASHBOARD */}
        {tab === 'home' && dashLoading && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3"><RiderSkeleton /><RiderSkeleton /><RiderSkeleton /><RiderSkeleton /></div>
            <RiderSkeleton />
          </div>
        )}
        {tab === 'home' && !dashLoading && (
          <div className="space-y-4">
            {availability === 'OFFLINE' && (
              <Card className="p-4 bg-white border-2 border-dashed border-[#123C2A]/25 space-y-3 text-center">
                <p className="text-xs font-semibold text-[#556058]">{t.offlineBanner}</p>
                <Button variant="secondary" className="w-full" onClick={() => setAvailability('ONLINE')}>
                  {t.goOnline}
                </Button>
              </Card>
            )}
            {availability === 'ON_BREAK' && (
              <Card className="p-4 bg-[#FFB84D]/20 border border-[#FFB84D]/40 space-y-2.5 text-center">
                <p className="text-xs font-bold text-[#5c3900]">{t.breakBanner}</p>
                <Button size="sm" className="w-full" onClick={() => setAvailability('ONLINE')}>{t.resumeShift}</Button>
              </Card>
            )}

            {!activeDelivery ? (
              <div className="grid grid-cols-2 gap-3">
                <PerformanceCard label={t.todaysEarnings} value={formatINR(dash?.todayEarningsPaise ?? 0)} icon={<Wallet className="w-4 h-4" />} highlight />
                <PerformanceCard label={t.completed} value={dash?.todayCompletedCount ?? 0} sub={`Total: ${dash?.totalDeliveries ?? 0}`} icon={<CheckCircle2 className="w-4 h-4" />} />
                <PerformanceCard label={t.rating} value={`★ ${dash?.rating ?? 4.8}`} icon={<Star className="w-4 h-4 text-[#FFB84D]" />} />
                <PerformanceCard label={t.active} value={dash?.activeDeliveries?.length ?? 0} sub={`Offers: ${dash?.offeredCount ?? 0}`} icon={<TrendingUp className="w-4 h-4" />} />
              </div>
            ) : (
              <div className="px-3.5 py-2.5 rounded-2xl bg-[#123C2A] text-white flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-[#A8E64C]">Active Delivery Focus Mode</span>
                <button type="button" onClick={() => setTab('orders')} className="underline font-bold cursor-pointer">
                  Open Order →
                </button>
              </div>
            )}

            <DeliveryMap
              riderLocation={profile?.riderProfile?.currentLocation}
              storeName={activeDelivery?.storeId?.name}
              storeLocation={activeDelivery?.storeId?.location}
              customerAddress={activeDelivery?.orderId?.address?.line1}
              customerLocation={activeDelivery?.orderId?.address?.location}
              distanceKm={activeDelivery?.distanceKm}
              etaMinutes={activeDelivery?.orderId?.etaMinutes}
              onShareGps={() => shareGps(activeDelivery?.orderId?._id)}
              sharingGps={sharingGps}
            />

            {/* Daily Progress Target */}
            {target && (
              <Card className="p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#123C2A]">{target.title}</span>
                  <Badge tone="lime">{formatINR(target.rewardPaise)}</Badge>
                </div>
                <div className="h-2 rounded-full bg-[#123C2A]/10 overflow-hidden">
                  <div className="h-full bg-[#123C2A] rounded-full" style={{ width: `${Math.min(100, (target.completed / Math.max(1, target.target)) * 100)}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-[#556058]">
                  <span>{target.completed} / {target.target} completed</span>
                  <span>{target.remaining > 0 ? `${target.remaining} more to unlock` : 'Target achieved!'}</span>
                </div>
              </Card>
            )}

            {/* Shift Controls */}
            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#123C2A]">Availability & Shift</span>
                <span className="text-[#778078] flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {dash?.onlineDurationMinutes ?? 0}m online</span>
              </div>
              <OnlineStatusToggle status={availability} onChange={setAvailability} />
            </Card>

            {/* Demand Heatmap (hidden during active delivery so map stays uncluttered) */}
            {!activeDelivery && (dash?.demandHeatmap || []).length > 0 && (
              <Card className="p-4 space-y-2">
                <div className="text-xs font-extrabold text-[#123C2A] flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#FFB84D]" /> High-Demand Zones (Real Orders)
                </div>
                <div className="flex flex-wrap gap-2">
                  {dash.demandHeatmap.map((h: any) => (
                    <Badge key={h.pincode} tone="amber">{h.pincode}: {h.orders} orders</Badge>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {tab === 'orders' && assignLoading && (
          <div className="space-y-3"><RiderSkeleton /><RiderSkeleton /></div>
        )}
        {tab === 'orders' && !assignLoading && (
          <OrdersTab
            offered={assignments?.offered || []}
            active={assignments?.active || []}
            completed={assignments?.completed || []}
            onAccept={async (id) => {
              try {
                await api.post(`/delivery/assignments/${id}/accept`);
                setToast({ tone: 'green', text: 'Order accepted! Head to store.' });
                refreshAll();
                return true;
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
                return false;
              }
            }}
            onReject={async (id) => {
              try {
                await api.post(`/delivery/assignments/${id}/reject`);
                setToast({ tone: 'amber', text: 'Offer rejected.' });
                refreshAll();
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
              }
            }}
            onArrivedStore={async (id) => {
              try {
                await api.post(`/delivery/assignments/${id}/arrived-store`);
                setToast({ tone: 'green', text: 'Marked arrived at store.' });
                refreshAll();
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
              }
            }}
            onPickup={async (id) => {
              try {
                await api.post(`/delivery/assignments/${id}/pickup`);
                setToast({ tone: 'green', text: 'Order collected & out for delivery!' });
                refreshAll();
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
              }
            }}
            onComplete={async (id, otp, proofPhoto) => {
              try {
                const res = await api.post<any>(`/delivery/assignments/${id}/complete`, {
                  otp,
                  ...(proofPhoto ? { proofPhoto } : {}),
                });
                setToast({ tone: 'green', text: `Delivered! Earned ${formatINR(res.data.earnedPaise)}.` });
                refreshAll();
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
              }
            }}
            onShareGps={(orderId) => shareGps(orderId)}
            onException={async (deliveryId, reason, note) => {
              try {
                const res = await api.post<any>(`/delivery/assignments/${deliveryId}/exception`, { reason, note });
                setToast({ tone: 'amber', text: res.message || 'Exception escalated.' });
              } catch (err: any) {
                setToast({ tone: 'red', text: err.message });
              }
            }}
          />
        )}

        {tab === 'earnings' && (
          <EarningsTab
            earnings={earnings}
            incentives={incentives || []}
            range={earnRange}
            onRangeChange={setEarnRange}
          />
        )}

        {tab === 'activity' && <ActivityTab activity={activity} />}

        {tab === 'profile' && (
          <ProfileTab
            profile={profile}
            docInfo={docInfo}
            tickets={tickets || []}
            lang={lang}
            darkMode={darkMode}
            soundEnabled={soundEnabled}
            onLangChange={setLang}
            onToggleDark={() => setDarkMode((v) => !v)}
            onToggleSound={() => setSoundEnabled((v) => !v)}
            onChangePassword={async (currentPassword, newPassword) => {
              await api.post('/delivery/change-password', { currentPassword, newPassword });
            }}
            onCreateTicket={async (subject, category, message) => {
              await api.post('/delivery/tickets', { subject, category, message });
              setToast({ tone: 'green', text: 'Support ticket created!' });
              queryClient.invalidateQueries({ queryKey: ['rider-tickets'] });
            }}
            onEmergency={async (note) => {
              const res = await api.post<any>('/delivery/emergency', { note });
              setToast({ tone: 'red', text: res.message || 'SOS alert sent!' });
            }}
            onLogout={onLogout}
          />
        )}
      </main>

      {/* 5-TAB BOTTOM NAVIGATION BAR */}
      <nav className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md border-t pb-safe z-30 transition-colors ${darkMode ? 'bg-[#09251A] border-white/10' : 'bg-white border-[#123C2A]/10'}`}>
        <div className="h-16 grid grid-cols-5 text-[10px] font-bold">
          {[
            { id: 'home', label: t.home, icon: Home },
            { id: 'orders', label: t.orders, icon: Package },
            { id: 'earnings', label: t.earnings, icon: Wallet },
            { id: 'activity', label: t.activity, icon: Activity },
            { id: 'profile', label: t.profile, icon: User },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as RiderTab)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer transition-colors ${
                tab === item.id
                  ? darkMode ? 'text-[#A8E64C]' : 'text-[#123C2A]'
                  : darkMode ? 'text-white/55' : 'text-[#778078]'
              }`}
            >
              <item.icon className={`w-5 h-5 ${tab === item.id ? 'stroke-[2.5]' : ''}`} />
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      <NotificationCenter
        open={notifOpen}
        notifications={notifData?.notifications || []}
        onClose={() => setNotifOpen(false)}
        onReadAll={async () => {
          queryClient.setQueryData(['rider-notifications'], (prev: any) =>
            prev ? { ...prev, unreadCount: 0, notifications: (prev.notifications || []).map((n: any) => ({ ...n, isRead: true })) } : prev
          );
          await api.patch('/delivery/notifications/read-all');
          queryClient.invalidateQueries({ queryKey: ['rider-notifications'] });
          queryClient.invalidateQueries({ queryKey: ['rider-dash'] });
        }}
        onReadOne={async (n: any) => {
          if (!n || n.isRead) return;
          queryClient.setQueryData(['rider-notifications'], (prev: any) => {
            if (!prev) return prev;
            const list = (prev.notifications || []).map((item: any) =>
              item._id === n._id ? { ...item, isRead: true } : item
            );
            return { ...prev, notifications: list, unreadCount: list.filter((item: any) => !item.isRead).length };
          });
          try {
            await api.patch(`/delivery/notifications/${n._id}/read`);
          } finally {
            queryClient.invalidateQueries({ queryKey: ['rider-notifications'] });
            queryClient.invalidateQueries({ queryKey: ['rider-dash'] });
          }
        }}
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

  if (!checked) return <SplashLoader subtitle="GrocDash Rider" />;
  if (!user) return <ErrorBoundary fallbackTitle="Rider login error"><RiderLogin onLogin={setUser} /></ErrorBoundary>;

  return (
    <ErrorBoundary fallbackTitle="GrocDash Rider ran into an error">
      <QueryClientProvider client={qc}>
        <RiderShell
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

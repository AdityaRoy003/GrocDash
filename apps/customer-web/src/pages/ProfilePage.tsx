import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import {
  LogOut,
  Wallet,
  Bell,
  Heart,
  HelpCircle,
  BarChart3,
  BellRing,
  MapPin,
  CheckCheck,
  Package,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  Star,
  Settings,
  Lock,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Badge, Button, Card, ConfirmDialog, Input, Modal, Select, StatusBanner } from '@grocdash/ui';
import { formatINR, SUBSTITUTION_PREFERENCES, SUBSTITUTION_PREFERENCE_LABELS } from '@grocdash/shared-types';
import { api, disconnectSocket } from '../lib/api';
import { clearUser, pushToast, setCart, setUser, type RootState } from '../store';
import { ProductCard } from '../components/ProductCard';
import { RewardsAndDNAPanel } from '../components/RewardsAndDNAPanel';

const SUPPORT_FAQS = [
  { q: 'How are delivery times calculated?', a: 'ETAs use your assigned store prep time, real road distance, and live rider availability — never arbitrary promises.' },
  { q: 'How do refunds work?', a: 'Approved refunds are credited immediately to your GrocDash Wallet ledger and can be used on any future order.' },
  { q: 'Can I edit or cancel an order?', a: 'Orders can be cancelled from My Orders while in Created, Payment Pending, Confirmed, or Accepted state.' },
];

export function ProfilePage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'ORDER', message: '' });
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || '');
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState({ label: 'HOME', line1: '', landmark: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9762, lng: 77.6485 });
  const [deleteAddrTarget, setDeleteAddrTarget] = useState<any>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [tab]);

  useEffect(() => {
    setProfileName(user?.name || '');
  }, [user?.name]);

  const { data: wallet } = useQuery({ queryKey: ['wallet'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/wallet')).data });
  const { data: notifData } = useQuery({ queryKey: ['notifications'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/notifications')).data });
  const { data: wishlist } = useQuery({ queryKey: ['wishlist'], enabled: Boolean(user) && tab === 'wishlist', queryFn: async () => (await api.get<any[]>('/wishlist')).data });
  const { data: alerts } = useQuery({ queryKey: ['price-alerts'], enabled: Boolean(user) && tab === 'alerts', queryFn: async () => (await api.get<any[]>('/price-alerts')).data });
  const { data: stockAlerts } = useQuery({ queryKey: ['stock-alerts'], enabled: Boolean(user) && tab === 'alerts', queryFn: async () => (await api.get<any[]>('/stock-alerts')).data });
  const { data: tickets } = useQuery({ queryKey: ['support-tickets'], enabled: Boolean(user) && tab === 'support', queryFn: async () => (await api.get<any[]>('/support-tickets')).data });
  const { data: analytics } = useQuery({ queryKey: ['customer-analytics'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/analytics/customer')).data });
  const { data: addresses } = useQuery({ queryKey: ['addresses'], enabled: Boolean(user) && tab === 'addresses', queryFn: async () => (await api.get<any[]>('/auth/addresses')).data });
  const { data: sessionsInfo } = useQuery({ queryKey: ['auth-sessions'], enabled: Boolean(user) && tab === 'settings', queryFn: async () => (await api.get<any>('/auth/sessions')).data });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <Button onClick={() => navigate('/auth?next=/profile')}>Please log in to access your profile</Button>
      </div>
    );
  }

  async function handleLogout() {
    await api.post('/auth/logout').catch(() => {});
    api.clearTokens();
    disconnectSocket();
    dispatch(clearUser());
    dispatch(setCart(null));
    navigate('/');
  }

  async function handleLogoutAll() {
    await api.post('/auth/logout-all').catch(() => {});
    api.clearTokens();
    disconnectSocket();
    dispatch(clearUser());
    dispatch(setCart(null));
    navigate('/');
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.patch<any>('/auth/me', { name: profileName.trim() });
      dispatch(setUser(res.data));
      setEditProfileOpen(false);
      dispatch(pushToast({ message: 'Profile updated!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not update profile', tone: 'error' }));
    }
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editingAddrId) {
        await api.patch(`/auth/addresses/${editingAddrId}`, addrForm);
        dispatch(pushToast({ message: 'Address updated!' }));
      } else {
        await api.post('/auth/addresses', addrForm);
        dispatch(pushToast({ message: 'New address saved!' }));
      }
      qc.invalidateQueries({ queryKey: ['addresses'] });
      setAddrModalOpen(false);
      setEditingAddrId(null);
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not save address', tone: 'error' }));
    }
  }

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/support-tickets', ticketForm);
      setTicketForm({ subject: '', category: 'ORDER', message: '' });
      qc.invalidateQueries({ queryKey: ['support-tickets'] });
      dispatch(pushToast({ message: 'Support ticket created!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    try {
      await api.post('/auth/change-password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      setPwMsg({ tone: 'green', text: 'Password updated successfully.' });
    } catch (err: any) {
      setPwMsg({ tone: 'red', text: err.message || 'Could not update password.' });
    }
  }

  const navTabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'rewards', label: 'Rewards & DNA', icon: Star },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'alerts', label: 'Alerts', icon: BellRing },
    { id: 'notifications', label: 'Updates', icon: Bell },
    { id: 'support', label: 'Support', icon: HelpCircle },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6">
      <aside className="md:col-span-3 space-y-3">
        {/* Compact Profile Header */}
        <Card className="p-4 flex items-center md:flex-col md:text-center gap-3.5">
          <div className="h-12 w-12 md:h-14 md:w-14 rounded-2xl bg-[#123C2A] text-[#A8E64C] font-extrabold text-lg md:text-xl flex items-center justify-center shrink-0">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 md:flex-none">
            <div className="font-extrabold text-[#17231B] truncate">{user.name}</div>
            <div className="text-[11px] text-[#778078] truncate">{user.email}</div>
            <div className="mt-1.5 flex items-center md:justify-center gap-1.5">
              <Badge tone="lime">{user.role}</Badge>
              <button
                type="button"
                onClick={() => setEditProfileOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#123C2A] hover:underline cursor-pointer"
              >
                <Pencil className="w-3 h-3" /> Edit
              </button>
            </div>
          </div>
        </Card>

        {/* Responsive Tab Strip (horizontal pills on mobile, vertical sidebar on desktop) */}
        <Card className="p-1.5 flex md:block gap-1 overflow-x-auto no-scrollbar md:space-y-1">
          {navTabs.map((item) => (
            <button
              key={item.id}
              ref={tab === item.id ? activeTabRef : undefined}
              type="button"
              onClick={() => setParams({ tab: item.id })}
              className={`shrink-0 md:w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                tab === item.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058] hover:bg-[#F5F7F3]'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" /> {item.label}
              {item.id === 'notifications' && (notifData?.unreadCount ?? 0) > 0 && (
                <span className="ml-auto px-1.5 py-0.5 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold">
                  {notifData.unreadCount}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="hidden md:flex w-full items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" /> Log out
          </button>
        </Card>
      </aside>

      <div className="md:col-span-9 space-y-4 sm:space-y-5">
        {tab === 'overview' && (
          <>
            {/* Compact 3-Column Customer Stats Row */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <Card className="p-3.5 sm:p-5 text-center sm:text-left">
                <div className="text-[10px] sm:text-xs font-bold text-[#778078]">Orders</div>
                <div className="text-lg sm:text-2xl font-extrabold text-[#123C2A] mt-0.5">{analytics?.orderCount ?? 0}</div>
              </Card>
              <Card className="p-3.5 sm:p-5 text-center sm:text-left">
                <div className="text-[10px] sm:text-xs font-bold text-[#778078]">Spent</div>
                <div className="text-lg sm:text-2xl font-extrabold text-[#123C2A] mt-0.5 truncate">{formatINR(analytics?.totalSpentPaise ?? 0)}</div>
              </Card>
              <Card className="p-3.5 sm:p-5 text-center sm:text-left">
                <div className="text-[10px] sm:text-xs font-bold text-[#778078]">Saved</div>
                <div className="text-lg sm:text-2xl font-extrabold text-[#399918] mt-0.5 truncate">{formatINR(analytics?.totalSavedPaise ?? 0)}</div>
              </Card>
            </div>

            {/* Quick Action Navigation Rows */}
            <Card className="divide-y divide-[#123C2A]/6 overflow-hidden">
              {[
                { label: 'My Orders', sub: 'Track active & reorder past deliveries', icon: Package, to: '/orders' },
                { label: 'Saved Addresses', sub: 'Manage Home, Work & default pins', icon: MapPin, tabTarget: 'addresses' },
                { label: 'Wallet & Rewards', sub: `Balance: ${formatINR(wallet?.balancePaise ?? 0, true)}`, icon: Wallet, tabTarget: 'wallet' },
                { label: 'Price Drop Alerts', sub: 'Track target prices on saved items', icon: BellRing, tabTarget: 'alerts' },
                { label: 'Customer Support', sub: 'FAQs & tracked support tickets', icon: HelpCircle, tabTarget: 'support' },
              ].map((row) =>
                row.to ? (
                  <Link key={row.label} to={row.to} className="px-4 py-3.5 flex items-center gap-3 hover:bg-[#F5F7F3] transition-colors">
                    <div className="h-9 w-9 rounded-xl bg-[#123C2A]/8 text-[#123C2A] flex items-center justify-center shrink-0"><row.icon className="w-4 h-4" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#17231B]">{row.label}</div>
                      <div className="text-[11px] text-[#778078] truncate">{row.sub}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#778078] shrink-0" />
                  </Link>
                ) : (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => setParams({ tab: row.tabTarget! })}
                    className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F5F7F3] transition-colors cursor-pointer"
                  >
                    <div className="h-9 w-9 rounded-xl bg-[#123C2A]/8 text-[#123C2A] flex items-center justify-center shrink-0"><row.icon className="w-4 h-4" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#17231B]">{row.label}</div>
                      <div className="text-[11px] text-[#778078] truncate">{row.sub}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#778078] shrink-0" />
                  </button>
                )
              )}
            </Card>

            {analytics?.topProducts?.length > 0 && (
              <Card className="p-4 sm:p-5">
                <h3 className="font-extrabold text-[#17231B] text-sm sm:text-base mb-3">Most Purchased Products</h3>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.topProducts}>
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} width={28} />
                      <Tooltip />
                      <Bar dataKey="qty" fill="#123C2A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {/* Zepto-style prominent Log Out card at the bottom of the Account section */}
            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                onClick={() => setLogoutOpen(true)}
                className="w-full h-12 rounded-2xl bg-white border border-red-200 hover:bg-red-50 active:scale-[0.99] text-red-600 font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Log Out
              </button>
              <p className="text-center text-[10px] font-semibold tracking-wider uppercase text-[#778078]">
                GrocDash — Everyday Essentials. Delivered Smarter.
              </p>
            </div>
          </>
        )}

        {tab === 'wallet' && (
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="p-5 rounded-2xl bg-[#123C2A] text-white">
              <div className="text-xs text-[#A8E64C] font-bold">GrocDash Wallet Balance</div>
              <div className="text-3xl font-extrabold mt-1">{formatINR(wallet?.balancePaise ?? 0, true)}</div>
            </div>
            <h3 className="font-bold text-sm">Transaction Ledger</h3>
            {!(wallet?.transactions || []).length ? (
              <p className="text-xs text-[#778078] py-4">No wallet transactions yet.</p>
            ) : (
              <div className="divide-y divide-[#123C2A]/8">
                {wallet.transactions.map((tx: any) => (
                  <div key={tx._id} className="py-3 flex justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#17231B] truncate">{tx.description}</div>
                      <div className="text-[#778078]">{new Date(tx.createdAt).toLocaleString('en-IN')}</div>
                    </div>
                    <div className={`font-extrabold shrink-0 ${tx.type === 'CREDIT' ? 'text-[#1f6a45]' : 'text-red-600'}`}>
                      {tx.type === 'CREDIT' ? '+' : '-'}{formatINR(tx.amountPaise, true)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'rewards' && <RewardsAndDNAPanel />}

        {tab === 'addresses' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-[#123C2A] text-base">Saved Addresses</h2>
              <Button size="xs" onClick={() => { setEditingAddrId(null); setAddrForm({ label: 'HOME', line1: '', landmark: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9762, lng: 77.6485 }); setAddrModalOpen(true); }}>
                <Plus className="w-3.5 h-3.5" /> Add Address
              </Button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3.5">
              {(addresses || []).map((a: any) => (
                <Card key={a._id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={a.isDefault ? 'lime' : 'neutral'}>{a.label}</Badge>
                      {a.isDefault && <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#123C2A]"><Star className="w-3 h-3 fill-[#FFB84D] text-[#FFB84D]" /> Default</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit address"
                        onClick={() => {
                          setEditingAddrId(a._id);
                          setAddrForm({ label: a.label, line1: a.line1, landmark: a.landmark || '', city: a.city, state: a.state, pincode: a.pincode, lat: a.location?.lat ?? 12.9762, lng: a.location?.lng ?? 77.6485 });
                          setAddrModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[#F5F7F3] text-[#123C2A] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete address"
                        onClick={() => setDeleteAddrTarget(a)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="font-bold text-sm text-[#17231B]">{a.line1}</div>
                  <div className="text-[#778078]">{a.city}, {a.state} — {a.pincode}</div>
                  {!a.isDefault && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={async () => {
                        await api.patch(`/auth/addresses/${a._id}/default`);
                        qc.invalidateQueries({ queryKey: ['addresses'] });
                        dispatch(pushToast({ message: 'Default address updated' }));
                      }}
                    >
                      Set as Default
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'wishlist' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(wishlist || []).length ? wishlist!.map((p: any) => <ProductCard key={p._id} product={p} />) : <Card className="p-6 text-sm text-[#778078] col-span-full text-center">Your wishlist is empty.</Card>}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="space-y-4">
            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-extrabold text-[#123C2A]">Price Drop Alerts</h3>
              {(alerts || []).length === 0 ? (
                <p className="text-xs text-[#778078]">No price alerts configured yet. Open any product to set a target price.</p>
              ) : (
                alerts!.map((a: any) => (
                  <div key={a._id} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F5F7F3] text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{a.productId?.name}</div>
                      <div className="text-[#778078]">Target: {formatINR(a.targetPricePaise)} • Current: {formatINR(a.productId?.sellingPricePaise || 0)}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={a.isTriggered ? 'lime' : 'amber'}>{a.isTriggered ? 'Triggered!' : 'Watching'}</Badge>
                      <button
                        type="button"
                        aria-label="Remove price alert"
                        onClick={async () => {
                          await api.delete(`/price-alerts/${a._id}`);
                          qc.invalidateQueries({ queryKey: ['price-alerts'] });
                          dispatch(pushToast({ message: 'Price alert removed', tone: 'info' }));
                        }}
                        className="h-7 w-7 rounded-lg hover:bg-red-50 text-[#778078] hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </Card>

            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-extrabold text-[#123C2A]">Back-in-Stock Alerts</h3>
              {(stockAlerts || []).length === 0 ? (
                <p className="text-xs text-[#778078]">No back-in-stock alerts yet. Tap &ldquo;Notify&rdquo; on any out-of-stock item.</p>
              ) : (
                stockAlerts!.map((s: any) => (
                  <div key={s._id} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F5F7F3] text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{s.productId?.name || 'Product'}</div>
                      <div className="text-[#778078]">SKU: {s.variantSku}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={s.notifiedAt ? 'lime' : 'neutral'}>{s.notifiedAt ? 'Notified' : 'Waiting'}</Badge>
                      <button
                        type="button"
                        aria-label="Remove stock alert"
                        onClick={async () => {
                          await api.delete(`/stock-alerts/${s._id}`);
                          qc.invalidateQueries({ queryKey: ['stock-alerts'] });
                          dispatch(pushToast({ message: 'Back-in-stock alert removed', tone: 'info' }));
                        }}
                        className="h-7 w-7 rounded-lg hover:bg-red-50 text-[#778078] hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </Card>
          </div>
        )}

        {tab === 'notifications' && (
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-[#123C2A]">Notifications</h3>
                {(notifData?.unreadCount ?? 0) > 0 && <Badge tone="amber">{notifData.unreadCount} unread</Badge>}
              </div>
              <Button
                size="xs"
                variant="outline"
                disabled={(notifData?.unreadCount ?? 0) === 0}
                onClick={async () => {
                  qc.setQueryData(['notifications'], (prev: any) =>
                    prev ? { ...prev, unreadCount: 0, notifications: (prev.notifications || []).map((n: any) => ({ ...n, isRead: true })) } : prev
                  );
                  try {
                    await api.patch('/notifications/read-all');
                    await qc.invalidateQueries({ queryKey: ['notifications'] });
                    dispatch(pushToast({ message: 'All notifications marked as read', tone: 'info' }));
                  } catch (err: any) {
                    await qc.invalidateQueries({ queryKey: ['notifications'] });
                    dispatch(pushToast({ message: err.message || 'Could not update notifications', tone: 'error' }));
                  }
                }}
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </Button>
            </div>
            {(notifData?.notifications || []).length === 0 ? (
              <p className="text-xs text-[#778078] py-6 text-center">No notifications yet.</p>
            ) : (
              (notifData?.notifications || []).map((n: any) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={async () => {
                    if (!n.isRead) {
                      qc.setQueryData(['notifications'], (prev: any) => {
                        if (!prev) return prev;
                        const list = (prev.notifications || []).map((item: any) =>
                          item._id === n._id ? { ...item, isRead: true } : item
                        );
                        return { ...prev, notifications: list, unreadCount: list.filter((item: any) => !item.isRead).length };
                      });
                      try {
                        await api.patch(`/notifications/${n._id}/read`);
                      } finally {
                        qc.invalidateQueries({ queryKey: ['notifications'] });
                      }
                    }
                    if (n.link) navigate(n.link);
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border text-xs transition-colors cursor-pointer ${
                    n.isRead ? 'bg-white border-[#123C2A]/8' : 'bg-[#A8E64C]/18 border-[#123C2A]/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-[#123C2A] flex items-center gap-1.5">
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#399918] shrink-0" />}
                      {n.title}
                    </div>
                    <span className="text-[10px] text-[#778078] shrink-0">
                      {new Date(n.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                  <div className="text-[#556058] mt-1">{n.message}</div>
                </button>
              ))
            )}
          </Card>
        )}

        {tab === 'support' && (
          <div className="space-y-4">
            <Card className="p-4 sm:p-5 space-y-2">
              <h3 className="font-extrabold text-[#123C2A] text-sm mb-2">Frequently Asked Questions</h3>
              {SUPPORT_FAQS.map((faq, idx) => (
                <div key={faq.q} className="border-t border-[#123C2A]/8 first:border-0 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full text-left text-xs font-bold text-[#17231B] flex items-center justify-between gap-2 py-1 cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <span>{openFaq === idx ? '−' : '+'}</span>
                  </button>
                  {openFaq === idx && <p className="text-xs text-[#556058] pb-2">{faq.a}</p>}
                </div>
              ))}
            </Card>
            <Card className="p-4 sm:p-5">
              <h3 className="font-extrabold text-[#123C2A] text-sm mb-3">Create Support Ticket</h3>
              <form onSubmit={submitTicket} className="space-y-3">
                <Select
                  label="Category"
                  value={ticketForm.category}
                  onChange={(val) => setTicketForm({ ...ticketForm, category: val })}
                  options={[
                    { value: 'ORDER', label: 'Order Issue' },
                    { value: 'PAYMENT', label: 'Payment Query' },
                    { value: 'REFUND', label: 'Refund Request' },
                    { value: 'DELIVERY', label: 'Delivery Complaint' },
                    { value: 'PRODUCT', label: 'Product Quality' },
                    { value: 'OTHER', label: 'Other' },
                  ]}
                />
                <Input label="Subject" required value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} />
                <textarea
                  required
                  rows={3}
                  placeholder="Describe your issue..."
                  value={ticketForm.message}
                  onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-sm"
                />
                <Button type="submit">Submit Ticket</Button>
              </form>
            </Card>
            {(tickets || []).map((t: any) => (
              <Card key={t._id} className="p-4 text-xs space-y-2">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div className="space-y-1">
                    <div className="font-bold text-[#123C2A]">{t.ticketNumber}: {t.subject}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="neutral">{t.category}</Badge>
                      {t.orderId?.orderNumber && (
                        <Badge tone="green">Order {t.orderId.orderNumber}</Badge>
                      )}
                      {t.itemContext?.name && (
                        <Badge tone="amber">
                          Item: {t.itemContext.quantity ? `${t.itemContext.quantity}× ` : ''}{t.itemContext.name}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Badge tone={t.status === 'RESOLVED' ? 'green' : t.status === 'IN_PROGRESS' ? 'amber' : 'neutral'}>
                    {t.status}
                  </Badge>
                </div>
                {t.messages?.map((m: any, i: number) => (
                  <div key={i} className="p-2 rounded-lg bg-[#F5F7F3]">
                    <strong>{m.senderName} ({m.senderRole}):</strong> {m.text}
                  </div>
                ))}
              </Card>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-4 max-w-xl">
            <Card className="p-5 space-y-3">
              <h3 className="font-extrabold text-[#123C2A]">Product Substitution Preference</h3>
              <p className="text-xs text-[#556058]">
                If an item runs out during store picking, we follow your preference and ask for confirmation before replacing when required.
              </p>
              <Select
                label="If an ordered item is unavailable"
                value={user.substitutionPreference || 'SIMILAR_BRAND'}
                onChange={async (val) => {
                  try {
                    const res = await api.patch<any>('/auth/me', { substitutionPreference: val });
                    dispatch(setUser(res.data));
                    dispatch(pushToast({ message: 'Substitution preference saved!' }));
                  } catch (err: any) {
                    dispatch(pushToast({ message: err.message || 'Could not save preference', tone: 'error' }));
                  }
                }}
                options={SUBSTITUTION_PREFERENCES.map((pref) => ({
                  value: pref,
                  label: SUBSTITUTION_PREFERENCE_LABELS[pref],
                }))}
              />
            </Card>

            <Card className="p-5 space-y-4">
              <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Lock className="w-4 h-4" /> Change Password</h3>
              {pwMsg && <StatusBanner tone={pwMsg.tone}>{pwMsg.text}</StatusBanner>}
              <form onSubmit={changePassword} className="space-y-3">
                <Input label="Current Password" type="password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
                <Input label="New Password" type="password" required placeholder="Min 8 chars (letter + number)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
                <Button type="submit">Update Password</Button>
              </form>
              <div className="pt-4 border-t border-[#123C2A]/10 flex items-center justify-between text-xs">
                <span className="text-[#556058]">Support email: <strong>support@grocdash.in</strong></span>
                <Button size="xs" variant="danger" onClick={() => setLogoutOpen(true)}>Log out</Button>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-[#123C2A] text-sm">Active Sessions & Devices</h3>
                  <p className="text-xs text-[#556058] mt-0.5">
                    {sessionsInfo
                      ? `${sessionsInfo.activeSessionCount} active signed-in session(s) on your account.`
                      : 'Check active sessions across your devices.'}
                  </p>
                </div>
                <Badge tone={sessionsInfo?.mfaEnabled ? 'lime' : 'neutral'}>
                  {sessionsInfo?.mfaEnabled ? 'MFA On' : 'Password Protected'}
                </Badge>
              </div>
              <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" onClick={() => setLogoutAllOpen(true)}>
                <LogOut className="w-4 h-4" /> Log out of all devices
              </Button>
            </Card>
          </div>
        )}
      </div>

      {/* Edit Profile Modal */}
      <Modal open={editProfileOpen} onClose={() => setEditProfileOpen(false)} title="Edit Profile" size="sm">
        <form onSubmit={saveProfile} className="space-y-3">
          <Input label="Full Name" required value={profileName} onChange={(e) => setProfileName(e.target.value)} />
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </Modal>

      {/* Add / Edit Address Modal */}
      <Modal open={addrModalOpen} onClose={() => setAddrModalOpen(false)} title={editingAddrId ? 'Edit Address' : 'Add Delivery Address'}>
        <form onSubmit={saveAddress} className="space-y-3">
          <Select
            label="Label"
            value={addrForm.label}
            onChange={(val) => setAddrForm({ ...addrForm, label: val })}
            options={[
              { value: 'HOME', label: 'Home' },
              { value: 'OFFICE', label: 'Work / Office' },
              { value: 'OTHER', label: 'Other' },
            ]}
          />
          <Input label="Address Line" required value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} />
          <Input label="Landmark (optional)" value={addrForm.landmark} onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" required value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} />
            <Input label="Pincode" required maxLength={6} value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })} />
          </div>
          <Button type="submit" className="w-full">{editingAddrId ? 'Update Address' : 'Save Address'}</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteAddrTarget)}
        onClose={() => setDeleteAddrTarget(null)}
        title="Delete saved address?"
        description={deleteAddrTarget ? `Remove "${deleteAddrTarget.line1}" from your address book?` : undefined}
        confirmLabel="Delete Address"
        onConfirm={async () => {
          if (!deleteAddrTarget) return;
          try {
            await api.delete(`/auth/addresses/${deleteAddrTarget._id}`);
            qc.invalidateQueries({ queryKey: ['addresses'] });
            dispatch(pushToast({ message: 'Address removed', tone: 'info' }));
          } catch (err: any) {
            dispatch(pushToast({ message: err.message, tone: 'error' }));
          } finally {
            setDeleteAddrTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title="Log out of GrocDash?"
        description="You can sign back in anytime with your email, phone OTP, or password."
        confirmLabel="Log Out"
        onConfirm={handleLogout}
      />

      <ConfirmDialog
        open={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        title="Log out of ALL devices?"
        description="Immediately revokes every active refresh token on phones, tablets, and browsers signed into your account."
        confirmLabel="Log Out All Devices"
        onConfirm={handleLogoutAll}
      />
    </div>
  );
}

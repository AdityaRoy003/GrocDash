import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { LogOut, Wallet, Bell, Heart, HelpCircle, BarChart3, BellRing, MapPin } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Badge, Button, Card, Input } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, disconnectSocket } from '../lib/api';
import { clearUser, pushToast, setCart, type RootState } from '../store';
import { ProductCard } from '../components/ProductCard';

export function ProfilePage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'ORDER', message: '' });

  const { data: wallet } = useQuery({ queryKey: ['wallet'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/wallet')).data });
  const { data: notifData } = useQuery({ queryKey: ['notifications'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/notifications')).data });
  const { data: wishlist } = useQuery({ queryKey: ['wishlist'], enabled: Boolean(user) && tab === 'wishlist', queryFn: async () => (await api.get<any[]>('/wishlist')).data });
  const { data: alerts } = useQuery({ queryKey: ['price-alerts'], enabled: Boolean(user) && tab === 'alerts', queryFn: async () => (await api.get<any[]>('/price-alerts')).data });
  const { data: tickets } = useQuery({ queryKey: ['support-tickets'], enabled: Boolean(user) && tab === 'support', queryFn: async () => (await api.get<any[]>('/support-tickets')).data });
  const { data: analytics } = useQuery({ queryKey: ['customer-analytics'], enabled: Boolean(user), queryFn: async () => (await api.get<any>('/analytics/customer')).data });
  const { data: addresses } = useQuery({ queryKey: ['addresses'], enabled: Boolean(user) && tab === 'addresses', queryFn: async () => (await api.get<any[]>('/auth/addresses')).data });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <Button onClick={() => navigate('/auth')}>Please log in to access your profile</Button>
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

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 md:grid-cols-12 gap-6">
      <aside className="md:col-span-3 space-y-3">
        <Card className="p-5 text-center">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-[#123C2A] text-[#A8E64C] font-extrabold text-xl flex items-center justify-center">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="font-extrabold text-[#18251C] mt-2">{user.name}</div>
          <div className="text-xs text-[#778078] truncate">{user.email}</div>
          <Badge tone="lime" className="mt-2">{user.role}</Badge>
        </Card>

        <Card className="p-2 flex md:block gap-1.5 overflow-x-auto no-scrollbar md:space-y-1">
          {[
            { id: 'overview', label: 'Analytics', icon: BarChart3 },
            { id: 'wallet', label: 'Wallet', icon: Wallet },
            { id: 'addresses', label: 'Addresses', icon: MapPin },
            { id: 'wishlist', label: 'Wishlist', icon: Heart },
            { id: 'alerts', label: 'Price Alerts', icon: BellRing },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'support', label: 'Support', icon: HelpCircle },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setParams({ tab: item.id })}
              className={`shrink-0 md:w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === item.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058] hover:bg-[#F4F6F1]'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" /> {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleLogout}
            className="shrink-0 md:w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" /> Log out
          </button>
        </Card>
      </aside>

      <div className="md:col-span-9 space-y-5">
        {tab === 'overview' && (
          <>
            <div className="grid sm:grid-cols-3 gap-4">
              <Card className="p-5">
                <div className="text-xs font-bold text-[#778078]">Total Orders</div>
                <div className="text-2xl font-extrabold text-[#123C2A] mt-1">{analytics?.orderCount ?? 0}</div>
              </Card>
              <Card className="p-5">
                <div className="text-xs font-bold text-[#778078]">Total Spent</div>
                <div className="text-2xl font-extrabold text-[#123C2A] mt-1">{formatINR(analytics?.totalSpentPaise ?? 0)}</div>
              </Card>
              <Card className="p-5">
                <div className="text-xs font-bold text-[#778078]">Total Savings</div>
                <div className="text-2xl font-extrabold text-[#399918] mt-1">{formatINR(analytics?.totalSavedPaise ?? 0)}</div>
              </Card>
            </div>
            {analytics?.topProducts?.length > 0 && (
              <Card className="p-5">
                <h3 className="font-extrabold text-[#18251C] mb-4">Most Purchased Products</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.topProducts}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="qty" fill="#123C2A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}
          </>
        )}

        {tab === 'wallet' && (
          <Card className="p-6 space-y-4">
            <div className="p-5 rounded-2xl bg-[#123C2A] text-white">
              <div className="text-xs text-[#A8E64C] font-bold">GrocDash Wallet Balance</div>
              <div className="text-3xl font-extrabold mt-1">{formatINR(wallet?.balancePaise ?? 0, true)}</div>
            </div>
            <h3 className="font-bold text-sm">Transaction Ledger</h3>
            <div className="divide-y divide-[#123C2A]/8">
              {(wallet?.transactions || []).map((tx: any) => (
                <div key={tx._id} className="py-3 flex justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#18251C]">{tx.description}</div>
                    <div className="text-[#778078]">{new Date(tx.createdAt).toLocaleString('en-IN')}</div>
                  </div>
                  <div className={`font-extrabold ${tx.type === 'CREDIT' ? 'text-[#1f6a45]' : 'text-red-600'}`}>
                    {tx.type === 'CREDIT' ? '+' : '-'}{formatINR(tx.amountPaise, true)}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {tab === 'addresses' && (
          <div className="grid sm:grid-cols-2 gap-4">
            {(addresses || []).map((a: any) => (
              <Card key={a._id} className="p-4 space-y-1">
                <Badge tone="lime">{a.label}</Badge>
                <div className="font-bold text-sm mt-1">{a.line1}</div>
                <div className="text-xs text-[#778078]">{a.city}, {a.state} — {a.pincode}</div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'wishlist' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {(wishlist || []).length ? wishlist!.map((p: any) => <ProductCard key={p._id} product={p} />) : <Card className="p-6 text-sm text-[#778078] col-span-full">Your wishlist is empty.</Card>}
          </div>
        )}

        {tab === 'alerts' && (
          <Card className="p-5 space-y-3">
            <h3 className="font-extrabold">Price Drop Alerts</h3>
            {(alerts || []).length === 0 ? (
              <p className="text-xs text-[#778078]">No alerts configured yet. Open any product to set a target price.</p>
            ) : (
              alerts!.map((a: any) => (
                <div key={a._id} className="flex items-center justify-between p-3 rounded-xl bg-[#F4F6F1] text-xs">
                  <div>
                    <div className="font-bold">{a.productId?.name}</div>
                    <div className="text-[#778078]">Target: {formatINR(a.targetPricePaise)} • Current: {formatINR(a.productId?.sellingPricePaise || 0)}</div>
                  </div>
                  <Badge tone={a.isTriggered ? 'lime' : 'amber'}>{a.isTriggered ? 'Triggered!' : 'Watching'}</Badge>
                </div>
              ))
            )}
          </Card>
        )}

        {tab === 'notifications' && (
          <Card className="p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold">Notifications</h3>
              <Button size="xs" variant="outline" onClick={async () => { await api.patch('/notifications/read-all'); qc.invalidateQueries({ queryKey: ['notifications'] }); }}>
                Mark all read
              </Button>
            </div>
            {(notifData?.notifications || []).map((n: any) => (
              <div key={n._id} className={`p-3 rounded-xl border text-xs ${n.isRead ? 'bg-white border-[#123C2A]/8' : 'bg-[#A8E64C]/18 border-[#123C2A]/20'}`}>
                <div className="font-bold text-[#123C2A]">{n.title}</div>
                <div className="text-[#556058] mt-0.5">{n.message}</div>
              </div>
            ))}
          </Card>
        )}

        {tab === 'support' && (
          <div className="space-y-4">
            <Card className="p-5">
              <h3 className="font-extrabold mb-3">Create Support Ticket</h3>
              <form onSubmit={submitTicket} className="space-y-3">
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
                <div className="flex justify-between">
                  <span className="font-bold text-[#123C2A]">{t.ticketNumber}: {t.subject}</span>
                  <Badge tone="amber">{t.status}</Badge>
                </div>
                {t.messages?.map((m: any, i: number) => (
                  <div key={i} className="p-2 rounded-lg bg-[#F4F6F1]">
                    <strong>{m.senderName} ({m.senderRole}):</strong> {m.text}
                  </div>
                ))}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

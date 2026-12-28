import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { RefreshCw, ShoppingBag, CalendarClock, BellRing, Users, Sparkles, ArrowRight, Home, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';
import { HouseholdManagerSection, SubscriptionsSection } from '../components/HouseholdHub';

export function SmartBasketPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const dispatch = useDispatch();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'essentials' | 'plans' | 'groups'>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'groups') return 'groups';
    if (t === 'subscriptions' || t === 'alerts' || t === 'plans') return 'plans';
    return 'essentials';
  });

  const { data, isLoading } = useQuery({
    queryKey: ['smart-basket', storeId],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>(`/smart-basket${storeId ? `?storeId=${storeId}` : ''}`)).data,
  });

  const { data: alerts } = useQuery({
    queryKey: ['price-alerts'],
    enabled: Boolean(user) && tab === 'plans',
    queryFn: async () => (await api.get<any[]>('/price-alerts')).data,
  });

  const { data: stockAlerts } = useQuery({
    queryKey: ['stock-alerts'],
    enabled: Boolean(user) && tab === 'plans',
    queryFn: async () => (await api.get<any[]>('/stock-alerts')).data,
  });

  const { data: groupCarts } = useQuery({
    queryKey: ['group-carts'],
    enabled: Boolean(user) && tab === 'groups',
    queryFn: async () => (await api.get<any[]>('/group-carts')).data,
  });

  async function addSingle(item: any) {
    try {
      const res = await api.post<any>('/cart/items', {
        productId: item.productId,
        variantSku: item.variantSku,
        quantity: 1,
        storeId,
      });
      dispatch(setCart(res.data));
      dispatch(pushToast({ message: `Added ${item.name} to cart` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function addAllDue() {
    const due = (data || []).filter((i) => i.inStock && i.isDueSoon);
    const items = (due.length ? due : data || []).filter((i) => i.inStock).map((i) => ({ ...i, quantity: 1 }));
    if (!items.length) return;
    try {
      const res = await api.post<any>('/cart/bulk-add', { items, storeId });
      dispatch(setCart(res.data.cart));
      dispatch(pushToast({ message: `Added ${res.data.added.length} Smart Basket essentials!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-3 sm:px-4 py-14">
        <EmptyState
          icon={<RefreshCw className="w-8 h-8" />}
          title="Log in to unlock Smart Shopping"
          description="Predictive replenishment, price drop alerts, shared Group Carts, and AI budget baskets — all backed by your real order history."
          action={<Link to="/auth?next=/smart-basket"><Button size="lg">Log in / Sign up</Button></Link>}
        />
      </div>
    );
  }

  const dueCount = (data || []).filter((i) => i.isDueSoon).length;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-[#09251A] via-[#123C2A] to-[#1a5239] text-white p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Badge tone="lime"><CalendarClock className="w-3 h-3" /> Smart Shopping Hub</Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold">Your Smart Essentials</h1>
          <p className="text-xs sm:text-sm text-white/75 max-w-xl">
            {dueCount > 0
              ? `${dueCount} household essential(s) predicted due soon from your order history.`
              : 'Track replenishment intervals, price alerts, and collaborative carts in one place.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={addAllDue}>
            <ShoppingBag className="w-4 h-4" /> Add Essentials
          </Button>
          <Link to="/ai-shopping">
            <Button variant="outline" size="sm" className="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20">
              <Sparkles className="w-4 h-4 text-[#A8E64C]" /> AI Budget Mode
            </Button>
          </Link>
        </div>
      </div>

      {/* 3 focused hub tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-2xl border border-[#123C2A]/10">
        {[
          { id: 'essentials', label: 'Essentials', icon: RefreshCw },
          { id: 'plans', label: 'Plans & Alerts', icon: CalendarClock },
          { id: 'groups', label: 'Group Carts', icon: Users },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              tab === item.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'
            }`}
          >
            <item.icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'essentials' && (
        <div className="space-y-6">
          {isLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
            </div>
          ) : !(data || []).length ? (
            <EmptyState
              icon={<RefreshCw className="w-7 h-7" />}
              title="Place a couple of orders to unlock predictions"
              description="Once you order milk, bread, eggs, or rice, Smart Basket learns your exact replenishment rhythm."
              action={<Link to="/catalog"><Button>Browse Essentials</Button></Link>}
            />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {(data || []).map((item: any) => (
                <Card key={item.variantSku} className="p-3.5 flex gap-3">
                  <img src={item.image} alt="" className="h-20 w-20 rounded-2xl object-cover bg-[#F5F7F3] shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone={item.isDueSoon ? 'amber' : 'neutral'}>
                        {item.isDueSoon ? 'Due Soon' : `In ${item.dueInDays}d`}
                      </Badge>
                      <span className="text-[11px] font-bold text-[#778078]">Every {item.estimatedIntervalDays}d</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#17231B] mt-1.5 line-clamp-1">{item.name}</h3>
                    <p className="text-[11px] text-[#778078] line-clamp-2">{item.reason}</p>
                    <div className="mt-auto pt-2 flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#123C2A]">{formatINR(item.sellingPricePaise)}</span>
                      <Button size="xs" disabled={!item.inStock} onClick={() => addSingle(item)}>
                        {item.inStock ? 'Add' : 'Out'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-[#123C2A]/10 space-y-3">
            <h2 className="text-base font-extrabold text-[#123C2A] flex items-center gap-2">
              <Home className="w-4 h-4" /> Household Pantry & Shopping Lists
            </h2>
            <HouseholdManagerSection />
          </div>
        </div>
      )}

      {tab === 'plans' && (
        <div className="space-y-6">
          <SubscriptionsSection />
          <Card className="p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-[#123C2A] text-sm">Active Price Drop Watchlist</h2>
              <Link to="/catalog" className="text-xs font-bold text-[#123C2A] hover:underline">Add more →</Link>
            </div>
            {!alerts?.length ? (
              <p className="text-xs text-[#778078] py-8 text-center">No price alerts yet. Open any product detail page to set a target price.</p>
            ) : (
              alerts.map((a: any) => (
                <div key={a._id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F7F3] text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#17231B] truncate">{a.productId?.name}</div>
                    <div className="text-[#778078]">Target: {formatINR(a.targetPricePaise)} • Current: {formatINR(a.productId?.sellingPricePaise || 0)}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={a.isTriggered ? 'lime' : 'amber'}>{a.isTriggered ? 'Price Dropped!' : 'Watching'}</Badge>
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

          <Card className="p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-[#123C2A] text-sm flex items-center gap-1.5">
                <BellRing className="w-4 h-4" /> Back-in-Stock Alerts
              </h2>
            </div>
            {!stockAlerts?.length ? (
              <p className="text-xs text-[#778078] py-6 text-center">No back-in-stock alerts yet. Tap &ldquo;Notify&rdquo; on any out-of-stock item.</p>
            ) : (
              stockAlerts.map((s: any) => (
                <div key={s._id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F7F3] text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#17231B] truncate">{s.productId?.name || 'Product'}</div>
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

      {tab === 'groups' && (
        <div className="space-y-3">
          {!groupCarts?.length ? (
            <EmptyState
              icon={<Users className="w-7 h-7" />}
              title="No shared Group Carts yet"
              description="Shop live with family or flatmates using a shared invite link and optional budget."
              action={<Link to="/group-cart"><Button>Create Group Cart</Button></Link>}
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {groupCarts.map((g: any) => (
                <Card key={g._id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-[#123C2A] truncate">{g.name}</div>
                    <div className="text-xs text-[#778078]">Code: <span className="font-mono font-bold">{g.inviteCode}</span> • {g.items?.length || 0} item(s)</div>
                  </div>
                  <Link to="/group-cart"><Button size="xs" variant="secondary">Open <ArrowRight className="w-3.5 h-3.5" /></Button></Link>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

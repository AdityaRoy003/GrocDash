import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowRight,
  Check,
  Clock,
  Headphones,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Users,
  Wallet,
  ClipboardList,
  RotateCcw,
} from 'lucide-react';
import { Badge, Button, Card, Skeleton } from '@grocdash/ui';
import { formatINR, formatUnitPrice, ORDER_STATUS_LABELS, type OrderStatus } from '@grocdash/shared-types';
import { api, getSocket } from '../lib/api';
import { pushToast, setCart, triggerCartBounce, type RootState } from '../store';
import { ProductCard } from './ProductCard';

/** Compact live order banner shown ONLY when the authenticated customer has an active order. */
export function LiveOrderBanner() {
  const user = useSelector((s: RootState) => s.auth.user);
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ['active-order-home', user?.id],
    enabled: Boolean(user),
    staleTime: 15_000,
    queryFn: async () => (await api.get<any[]>('/orders?status=active&limit=1')).data,
  });

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;
    const onUpdate = () => {
      qc.invalidateQueries({ queryKey: ['active-order-home'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
    };
    socket.on('order:updated', onUpdate);
    return () => {
      socket.off('order:updated', onUpdate);
    };
  }, [user, qc]);

  const order = data?.[0];
  if (!user || !order) return null;

  const statusLabel = ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status;
  const riderAssigned = Boolean(order.deliveryPartnerId);

  return (
    <section className="rounded-2xl bg-gradient-to-r from-[#09251A] to-[#123C2A] text-white p-4 shadow-md border border-[#A8E64C]/25">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold tracking-tight truncate">
                Order #{order.orderNumber}
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#A8E64C] text-[#09251A] whitespace-nowrap">
                {statusLabel}
              </span>
            </div>
            <div className="text-[11px] text-white/75 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{order.storeName || 'Assigned store'}</span>
              <span>• {riderAssigned ? 'Rider assigned' : 'Store preparing'}</span>
              {order.etaMinutes ? (
                <span className="text-[#A8E64C] font-bold inline-flex items-center gap-0.5">
                  <Clock className="w-3 h-3" /> Est. {order.etaMinutes} mins
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link to={`/orders/${order._id}`}>
            <Button size="xs" variant="secondary">Track Live</Button>
          </Link>
          <Link to="/orders">
            <Button size="xs" variant="outline" className="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20">
              <Headphones className="w-3.5 h-3.5" /> Support
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Curated grocery combos backed strictly by live catalogue products & store inventory. */
export function SmartCombosSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<Record<string, Set<string>>>({});
  const [addingId, setAddingId] = useState<string | null>(null);

  const { data: combos, isLoading } = useQuery({
    queryKey: ['combos', storeId],
    staleTime: 60_000,
    queryFn: async () => (await api.get<any[]>(`/combos${storeId ? `?storeId=${storeId}` : ''}`)).data,
  });

  function toggleItem(comboId: string, sku: string) {
    setExcluded((prev) => {
      const nextSet = new Set(prev[comboId] || []);
      if (nextSet.has(sku)) nextSet.delete(sku);
      else nextSet.add(sku);
      return { ...prev, [comboId]: nextSet };
    });
  }

  async function addComboToCart(combo: any) {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    const skipSet = excluded[combo.id] || new Set<string>();
    const selected = (combo.items || []).filter((i: any) => i.inStock && !skipSet.has(i.variantSku));
    if (!selected.length) {
      dispatch(pushToast({ message: 'No in-stock items selected in this bundle.', tone: 'info' }));
      return;
    }
    setAddingId(combo.id);
    try {
      const res = await api.post<any>('/cart/bulk-add', {
        storeId,
        items: selected.map((i: any) => ({
          productId: i.productId,
          variantSku: i.variantSku,
          name: i.name,
          quantity: 1,
        })),
      });
      dispatch(setCart(res.data.cart));
      dispatch(triggerCartBounce());
      dispatch(
        pushToast({
          message: `Added ${res.data.added.length} item(s) from ${combo.title}${
            res.data.skipped?.length ? ` (${res.data.skipped.length} unavailable)` : ''
          }`,
        })
      );
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not add bundle', tone: 'error' }));
    } finally {
      setAddingId(null);
    }
  }

  if (isLoading) {
    return (
      <section className="space-y-3">
        <div className="h-6 w-52 bg-white rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[1, 2, 3].map((n) => <Skeleton key={n} className="h-44" />)}
        </div>
      </section>
    );
  }
  if (!combos || combos.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#17231B]">Smart Grocery Combos</h2>
          <p className="text-xs text-[#778078]">Live bundles validated against your store's stock & verified MRP savings</p>
        </div>
      </div>

      <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
        {combos.map((combo: any) => {
          const skipSet = excluded[combo.id] || new Set<string>();
          const chosen = combo.items.filter((i: any) => i.inStock && !skipSet.has(i.variantSku));
          const chosenTotal = chosen.reduce((s: number, i: any) => s + i.sellingPricePaise, 0);
          const chosenMrp = chosen.reduce((s: number, i: any) => s + i.mrpPaise, 0);
          const verifiedSave = Math.max(0, chosenMrp - chosenTotal);
          const isOpen = expandedId === combo.id;

          return (
            <Card key={combo.id} className="w-[295px] shrink-0 md:w-auto p-4 flex flex-col justify-between gap-3 border-[#123C2A]/10">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Badge tone="lime">{combo.tag}</Badge>
                    <h3 className="text-sm font-extrabold text-[#123C2A] mt-1">{combo.title}</h3>
                    <p className="text-[11px] text-[#778078] line-clamp-1">{combo.subtitle}</p>
                  </div>
                  {verifiedSave > 0 && (
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#123C2A] text-[#A8E64C] text-[10px] font-extrabold">
                      Save {formatINR(verifiedSave)}
                    </span>
                  )}
                </div>

                {/* Product thumbnails preview */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {combo.items.map((item: any) => {
                    const active = item.inStock && !skipSet.has(item.variantSku);
                    return (
                      <div
                        key={item.variantSku}
                        title={`${item.name} — ${formatINR(item.sellingPricePaise)}`}
                        className={`h-11 w-11 rounded-xl border bg-[#F4F6F1] overflow-hidden shrink-0 ${
                          active ? 'border-[#123C2A]/15' : 'border-red-200 opacity-45 grayscale'
                        }`}
                      >
                        <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
                      </div>
                    );
                  })}
                </div>

                {/* Expandable item-level checklist */}
                {isOpen && (
                  <div className="divide-y divide-[#123C2A]/8 border-t border-b border-[#123C2A]/8 max-h-44 overflow-y-auto">
                    {combo.items.map((item: any) => {
                      const checked = item.inStock && !skipSet.has(item.variantSku);
                      const unitStr = formatUnitPrice(item.sellingPricePaise, item.weightGrams, item.unitLabel);
                      return (
                        <button
                          key={item.variantSku}
                          type="button"
                          disabled={!item.inStock}
                          onClick={() => toggleItem(combo.id, item.variantSku)}
                          className="w-full py-2 flex items-center justify-between gap-2 text-left text-[11px] disabled:opacity-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-4 w-4 rounded flex items-center justify-center shrink-0 border ${
                                checked ? 'bg-[#123C2A] border-[#123C2A] text-[#A8E64C]' : 'border-[#123C2A]/25 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-[#18251C] truncate">{item.name}</div>
                              <div className="text-[10px] text-[#778078]">
                                {item.unitLabel}{unitStr ? ` • ${unitStr}` : ''}{!item.inStock ? ' • Out of stock' : ''}
                              </div>
                            </div>
                          </div>
                          <span className="font-extrabold text-[#123C2A] shrink-0">{formatINR(item.sellingPricePaise)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#123C2A]/8 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-base font-extrabold text-[#123C2A]">{formatINR(chosenTotal)}</span>
                    {chosenMrp > chosenTotal && (
                      <span className="text-[11px] text-[#778078] line-through">{formatINR(chosenMrp)}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : combo.id)}
                    className="text-[10px] font-bold text-[#1f6a45] hover:underline cursor-pointer"
                  >
                    {isOpen ? 'Hide items' : `Customize ${chosen.length}/${combo.totalItemCount} items`}
                  </button>
                </div>
                <Button
                  size="sm"
                  loading={addingId === combo.id}
                  disabled={chosen.length === 0}
                  onClick={() => addComboToCart(combo)}
                >
                  <ShoppingBag className="w-3.5 h-3.5" /> Add Bundle
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

/** One cohesive Smart Shopping Hub reusing AI Shopping, Smart Basket, Group Cart, and Household Budget Tracker. */
export function SmartShoppingHubSection() {
  const user = useSelector((s: RootState) => s.auth.user);
  const { data: hhData } = useQuery({
    queryKey: ['household'],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => (await api.get<any>('/household')).data,
  });
  const { data: ordersData } = useQuery({
    queryKey: ['home-month-orders', user?.id],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => (await api.get<any[]>('/orders?limit=30')).data,
  });

  const now = new Date();
  const monthSpendPaise = (ordersData || [])
    .filter((o: any) => {
      if (['CANCELLED', 'PAYMENT_FAILED'].includes(o.status)) return false;
      const d = new Date(o.createdAt);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((s: number, o: any) => s + (o.pricing?.grandTotalPaise || 0), 0);

  const budgetPaise: number = hhData?.household?.monthlyBudgetPaise || 0;
  const pct = budgetPaise > 0 ? Math.min(100, Math.round((monthSpendPaise / budgetPaise) * 100)) : 0;
  const listCount: number = hhData?.lists?.length || 0;

  return (
    <section className="rounded-3xl bg-white border border-[#123C2A]/10 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Badge tone="lime">Unified Hub</Badge>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#123C2A] mt-1">Smart Shopping Hub</h2>
          <p className="text-xs text-[#778078]">Monthly essentials, AI picks, family carts, and real spending tracking — connected to one basket</p>
        </div>
        <Link to="/smart-basket?tab=plans" className="text-xs font-bold text-[#123C2A] hover:underline inline-flex items-center gap-1">
          Manage plans & lists <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link to="/smart-basket" className="rounded-2xl bg-[#123C2A] text-white p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-2">
          <RefreshCw className="w-5 h-5 text-[#A8E64C]" />
          <div>
            <div className="text-sm font-extrabold">Monthly Essentials</div>
            <div className="text-[11px] text-white/75 mt-0.5">Replenishment intervals from real orders</div>
          </div>
        </Link>

        <Link to="/ai-shopping" className="rounded-2xl bg-gradient-to-br from-[#A8E64C] to-[#87ce2f] text-[#123C2A] p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-2">
          <Sparkles className="w-5 h-5" />
          <div>
            <div className="text-sm font-extrabold">AI Recommendations</div>
            <div className="text-[11px] text-[#123C2A]/80 mt-0.5">Multilingual chat, voice & budget mode</div>
          </div>
        </Link>

        <Link to="/group-cart" className="rounded-2xl bg-[#FFB84D]/25 border border-[#FFB84D]/50 text-[#18251C] p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-2">
          <Users className="w-5 h-5 text-[#123C2A]" />
          <div>
            <div className="text-sm font-extrabold">Family Shopping</div>
            <div className="text-[11px] text-[#556058] mt-0.5">
              Live shared Group Cart{listCount > 0 ? ` • ${listCount} list${listCount > 1 ? 's' : ''}` : ''}
            </div>
          </div>
        </Link>

        <Link to="/smart-basket?tab=essentials" className="rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/10 text-[#18251C] p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <Wallet className="w-5 h-5 text-[#123C2A]" />
            {listCount > 0 && <ClipboardList className="w-4 h-4 text-[#778078]" />}
          </div>
          <div>
            <div className="text-sm font-extrabold">Budget Tracker</div>
            {user && budgetPaise > 0 ? (
              <div className="mt-1 space-y-1">
                <div className="text-[11px] font-bold text-[#123C2A]">
                  {formatINR(monthSpendPaise)} / {formatINR(budgetPaise)} ({pct}%)
                </div>
                <div className="h-1.5 rounded-full bg-[#123C2A]/12 overflow-hidden">
                  <div className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-[#123C2A]'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-[#556058] mt-0.5">
                {user ? `Spent ${formatINR(monthSpendPaise)} this month` : 'Sign in to track monthly spend'}
              </div>
            )}
          </div>
        </Link>
      </div>
    </section>
  );
}

/** Real recently viewed items from localStorage, hydrated against live catalogue stock & pricing. */
export function RecentlyViewedRail() {
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const [slugs] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('grocdash_recently_viewed') || '[]').slice(0, 6);
    } catch {
      return [];
    }
  });

  const { data: items } = useQuery({
    queryKey: ['recently-viewed', slugs.join(','), storeId],
    enabled: slugs.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const results = await Promise.all(
        slugs.map((slug) =>
          api
            .get<any>(`/products/${encodeURIComponent(slug)}${storeId ? `?storeId=${storeId}` : ''}`)
            .then((r) => r.data?.product)
            .catch(() => null)
        )
      );
      return results.filter(Boolean);
    },
  });

  if (!items || items.length === 0) return null;

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg sm:text-xl font-extrabold text-[#18251C]">Recently viewed</h2>
      </div>
      <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:gap-3.5 lg:overflow-visible">
        {items.slice(0, 5).map((p: any) => (
          <div key={p._id} className="w-[46%] sm:w-[31%] shrink-0 lg:w-auto lg:shrink">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Honest Trust & Transparency strip using real active store and platform pricing info. */
export function TrustTransparencyStrip({ activeStore }: { activeStore?: any }) {
  return (
    <section className="rounded-3xl bg-white border border-[#123C2A]/10 p-4 sm:p-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#A8E64C]/25 text-[#123C2A] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-[#123C2A]">Live Inventory Lock</div>
            <div className="text-[#556058] mt-0.5">Stock is validated and reserved atomically at checkout.</div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-[#123C2A]">
              {activeStore?.name || 'Verified Local Store'}
            </div>
            <div className="text-[#556058] mt-0.5">
              {activeStore
                ? `Prep ~${activeStore.prepTimeMinutes || 12}m • ${activeStore.address?.city || 'Local'}`
                : 'Honest ETAs from actual store prep & distance'}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-[#123C2A]">Fee Transparency</div>
            <div className="text-[#556058] mt-0.5">
              {activeStore
                ? `Delivery ${formatINR(activeStore.deliveryFeePaise ?? 2500)} • Free above ${formatINR(activeStore.freeDeliveryThresholdPaise ?? 39900)}`
                : 'All fees & verified MRP discounts shown upfront'}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-[#123C2A]">Returns & Order Support</div>
            <div className="text-[#556058] mt-0.5">
              <Link to="/orders" className="text-[#123C2A] font-bold hover:underline">Report item issues</Link> directly from any order for fast review.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { RefreshCw, ShoppingBag, CalendarClock } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

export function SmartBasketPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const dispatch = useDispatch();

  const { data, isLoading } = useQuery({
    queryKey: ['smart-basket', storeId],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>(`/smart-basket${storeId ? `?storeId=${storeId}` : ''}`)).data,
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
      <div className="max-w-xl mx-auto px-4 py-16">
        <EmptyState
          icon={<RefreshCw className="w-8 h-8" />}
          title="Log in to unlock Smart Basket"
          description="We analyze your real purchase history to predict replenishment intervals for milk, bread, eggs, rice and household essentials."
          action={<Link to="/auth"><Button size="lg">Log in / Sign up</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#123C2A] to-[#1e5c41] text-white p-6 md:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="lime" className="mb-2"><CalendarClock className="w-3 h-3" /> Predictive Replenishment</Badge>
          <h1 className="text-2xl md:text-3xl font-extrabold">Your Smart Basket</h1>
          <p className="text-sm text-white/75 mt-1 max-w-xl">
            Automatically calculated from your order frequency so you never run out of essentials.
          </p>
        </div>
        <Button variant="secondary" size="lg" onClick={addAllDue}>
          <ShoppingBag className="w-4 h-4" /> Approve & Add Essentials
        </Button>
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data || []).map((item: any) => (
            <Card key={item.variantSku} className="p-4 flex gap-3.5">
              <img src={item.image} alt="" className="h-20 w-20 rounded-2xl object-cover bg-[#F4F6F1] shrink-0" />
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Badge tone={item.isDueSoon ? 'amber' : 'neutral'}>
                    {item.isDueSoon ? 'Due Soon' : `In ${item.dueInDays}d`}
                  </Badge>
                  <span className="text-[11px] font-bold text-[#778078]">Every {item.estimatedIntervalDays}d</span>
                </div>
                <h3 className="text-sm font-bold text-[#18251C] mt-1.5 line-clamp-1">{item.name}</h3>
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
    </div>
  );
}

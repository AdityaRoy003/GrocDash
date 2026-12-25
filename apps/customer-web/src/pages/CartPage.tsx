import React, { Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { Minus, Plus, Trash2, Tag, ArrowRight, Bookmark, Clock, Sparkles } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { clearGuestCart, setGuestItemQty, toCartSummaryDTO } from '../lib/guestCart';
import { pushToast, setCart, type RootState } from '../store';

const GrocDashMascot3D = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.GrocDashMascot3D }))
);

export function CartPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const [couponInput, setCouponInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const { data: coupons } = useQuery({
    queryKey: ['coupons'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>('/cart/coupons')).data,
  });

  async function updateQty(productId: string, variantSku: string, quantity: number, savedForLater?: boolean) {
    if (!user) {
      const next = setGuestItemQty(productId, variantSku, quantity);
      dispatch(setCart(toCartSummaryDTO(next)));
      return;
    }
    setBusy(true);
    try {
      const res = await api.patch<any>('/cart/items', { productId, variantSku, quantity, savedForLater });
      dispatch(setCart(res.data));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setBusy(false);
    }
  }

  async function applyCoupon(code: string) {
    setBusy(true);
    try {
      const res = await api.post<any>('/cart/coupon', { code });
      dispatch(setCart(res.data));
      dispatch(pushToast({ message: `Coupon ${code.toUpperCase()} applied!` }));
      setCouponInput('');
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setBusy(false);
    }
  }

  async function removeCoupon() {
    const res = await api.delete<any>('/cart/coupon');
    dispatch(setCart(res.data));
  }

  if (!user && (!cart || cart.items.length === 0)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          title="Your basket is empty"
          description="Add groceries as a guest or log in to sync your saved cart across devices."
          action={<Link to="/catalog"><Button size="lg">Browse Groceries</Button></Link>}
        />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 text-center">
        <Suspense fallback={<Skeleton className="h-48 w-48 mx-auto rounded-3xl" />}>
          <GrocDashMascot3D className="h-56 w-56 mx-auto" mood="empty" />
        </Suspense>
        <h2 className="text-2xl font-extrabold text-[#123C2A] mt-2">Your GrocDash bag is empty</h2>
        <p className="text-sm text-[#778078] mt-1">Fill it up with fresh veggies, dairy, staples, or ask our AI assistant for a weekly basket.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-6">
          <Link to="/catalog"><Button size="lg">Browse Groceries</Button></Link>
          <Link to="/ai-shopping"><Button variant="secondary" size="lg"><Sparkles className="w-4 h-4" /> AI Basket Builder</Button></Link>
        </div>

        {cart?.savedItems && cart.savedItems.length > 0 && (
          <Card className="p-5 mt-8 text-left">
            <h3 className="font-bold text-sm mb-3">Saved for later ({cart.savedItems.length})</h3>
            {cart.savedItems.map((item) => (
              <div key={item.variantSku} className="flex items-center justify-between py-2 border-t border-[#123C2A]/6 first:border-0">
                <div className="flex items-center gap-3">
                  <img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover bg-[#F4F6F1]" />
                  <div>
                    <div className="text-sm font-bold">{item.name}</div>
                    <div className="text-xs text-[#778078]">{formatINR(item.unitPricePaise)}</div>
                  </div>
                </div>
                <Button size="xs" variant="outline" onClick={() => updateQty(item.productId, item.variantSku, item.quantity, false)}>
                  Move to Cart
                </Button>
              </div>
            ))}
          </Card>
        )}
      </div>
    );
  }

  const freeProgress = Math.min(100, Math.round((cart.subtotalPaise / Math.max(1, cart.freeDeliveryThresholdPaise)) * 100));

  return (
    <div className="max-w-7xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-[#18251C]">Your Basket ({cart.itemCount} items)</h1>
            {cart.eta?.serviceable && (
              <p className="text-xs text-[#1f6a45] font-semibold flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" /> Fulfilled by {cart.storeName} • Est. {cart.eta.estimatedMinutesMin}–{cart.eta.estimatedMinutesMax} mins
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setClearConfirmOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </Button>
        </div>

        {/* Free delivery progress */}
        <Card className="p-4 bg-gradient-to-r from-[#A8E64C]/20 to-white">
          <div className="flex items-center justify-between text-xs font-bold text-[#123C2A] mb-2">
            <span>
              {cart.amountForFreeDeliveryPaise > 0
                ? `Add ${formatINR(cart.amountForFreeDeliveryPaise)} more for FREE delivery`
                : '🎉 You unlocked FREE delivery!'}
            </span>
            <span>{freeProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#123C2A]/10 overflow-hidden">
            <div className="h-full bg-[#123C2A] rounded-full transition-all duration-300" style={{ width: `${freeProgress}%` }} />
          </div>
        </Card>

        {/* Cart items */}
        <Card className="divide-y divide-[#123C2A]/8">
          {cart.items.map((item) => (
            <div key={item.variantSku} className="p-4 flex items-center gap-4">
              <Link to={`/products/${item.slug}`} className="shrink-0">
                <img src={item.image} alt={item.name} className="h-16 w-16 rounded-xl object-cover bg-[#F4F6F1]" />
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={`/products/${item.slug}`} className="text-sm font-bold text-[#18251C] hover:text-[#123C2A] line-clamp-1">
                  {item.name}
                </Link>
                <div className="text-xs text-[#778078]">{item.unitLabel}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm font-extrabold text-[#123C2A]">{formatINR(item.unitPricePaise)}</span>
                  {item.mrpPaise > item.unitPricePaise && (
                    <span className="text-xs text-[#778078] line-through">{formatINR(item.mrpPaise)}</span>
                  )}
                  {!item.inStock && <Badge tone="red">Only {item.availableQty} left</Badge>}
                </div>
                <button
                  type="button"
                  onClick={() => updateQty(item.productId, item.variantSku, item.quantity, true)}
                  className="mt-1 text-[11px] font-semibold text-[#778078] hover:text-[#123C2A] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Bookmark className="w-3 h-3" /> Save for later
                </button>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="inline-flex items-center gap-1 bg-[#123C2A] text-white rounded-xl p-1">
                  <button
                    disabled={busy}
                    onClick={() => updateQty(item.productId, item.variantSku, item.quantity - 1)}
                    className="h-7 w-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold w-6 text-center">{item.quantity}</span>
                  <button
                    disabled={busy}
                    onClick={() => updateQty(item.productId, item.variantSku, item.quantity + 1)}
                    className="h-7 w-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs font-extrabold text-[#18251C]">{formatINR(item.lineTotalPaise)}</div>
              </div>
            </div>
          ))}
        </Card>

        {cart.savedItems.length > 0 && (
          <Card className="p-4">
            <h3 className="text-sm font-bold text-[#18251C] mb-2">Saved for later ({cart.savedItems.length})</h3>
            <div className="divide-y divide-[#123C2A]/6">
              {cart.savedItems.map((item) => (
                <div key={item.variantSku} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src={item.image} alt="" className="h-11 w-11 rounded-xl bg-[#F4F6F1]" />
                    <div>
                      <div className="text-sm font-semibold">{item.name}</div>
                      <div className="text-xs text-[#778078]">{formatINR(item.unitPricePaise)}</div>
                    </div>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => updateQty(item.productId, item.variantSku, item.quantity, false)}>
                    Move to Cart
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Bill Summary & Coupons */}
      <div className="lg:col-span-4 space-y-4">
        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-[#18251C] flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-[#123C2A]" /> Apply Coupon
          </h3>
          {cart.couponCode ? (
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#A8E64C]/25 border border-[#123C2A]/15">
              <div>
                <div className="text-xs font-extrabold text-[#123C2A]">{cart.couponCode} applied</div>
                <div className="text-[11px] text-[#1f6a45]">Saving {formatINR(cart.couponDiscountPaise)}</div>
              </div>
              <Button size="xs" variant="ghost" onClick={removeCoupon}>Remove</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. FRESH15)"
                className="flex-1 h-10 px-3 rounded-xl border border-[#123C2A]/15 text-xs uppercase"
              />
              <Button size="sm" onClick={() => applyCoupon(couponInput)} disabled={!couponInput.trim()}>
                Apply
              </Button>
            </div>
          )}

          {coupons && coupons.length > 0 && !cart.couponCode && (
            <div className="space-y-2 pt-1">
              {coupons.map((c: any) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => applyCoupon(c.code)}
                  className="w-full text-left p-2.5 rounded-xl border border-dashed border-[#123C2A]/25 hover:bg-[#F4F6F1] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#123C2A]">{c.code}</span>
                    <span className="text-[11px] font-bold text-[#399918]">TAP TO APPLY</span>
                  </div>
                  <div className="text-[11px] text-[#778078] mt-0.5">{c.description}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-[#18251C]">Bill Summary</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-[#556058]"><span>Item Total (MRP)</span><span>{formatINR(cart.mrpTotalPaise)}</span></div>
            <div className="flex justify-between text-[#1f6a45]"><span>Product Discount</span><span>-{formatINR(cart.productDiscountPaise)}</span></div>
            {cart.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-[#1f6a45]"><span>Coupon ({cart.couponCode})</span><span>-{formatINR(cart.couponDiscountPaise)}</span></div>
            )}
            <div className="flex justify-between text-[#556058]">
              <span>Delivery Fee</span>
              <span>{cart.deliveryFeePaise === 0 ? <strong className="text-[#1f6a45]">FREE</strong> : formatINR(cart.deliveryFeePaise)}</span>
            </div>
            <div className="flex justify-between text-[#556058]"><span>Platform Handling</span><span>{formatINR(cart.platformFeePaise)}</span></div>
            {cart.taxPaise > 0 && (
              <div className="flex justify-between text-[#556058]"><span>GST / Taxes</span><span>{formatINR(cart.taxPaise)}</span></div>
            )}
            <div className="pt-3 border-t border-[#123C2A]/10 flex justify-between text-base font-extrabold text-[#123C2A]">
              <span>Grand Total</span>
              <span>{formatINR(cart.grandTotalPaise)}</span>
            </div>
          </div>

          {cart.savingsPaise > 0 && (
            <div className="text-xs font-bold text-center text-[#123C2A] bg-[#A8E64C]/30 rounded-xl py-2">
              You're saving {formatINR(cart.savingsPaise)} on this order!
            </div>
          )}

          <Button size="lg" className="w-full" onClick={() => navigate(user ? '/checkout' : '/auth?next=/checkout')}>
            {user ? 'Proceed to Checkout' : 'Log in to Checkout'} <ArrowRight className="w-4 h-4" />
          </Button>
        </Card>
      </div>

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Clear your basket?"
        description="All items in your current cart will be removed. Saved-for-later items will stay untouched."
        confirmLabel="Clear Basket"
        onConfirm={async () => {
          setBusy(true);
          try {
            if (!user) {
              clearGuestCart();
              dispatch(setCart(null));
              dispatch(pushToast({ message: 'Guest basket cleared', tone: 'info' }));
              return;
            }
            const res = await api.delete<any>('/cart/clear');
            dispatch(setCart(res.data));
            dispatch(pushToast({ message: 'Basket cleared', tone: 'info' }));
          } catch (err: any) {
            dispatch(pushToast({ message: err.message || 'Could not clear basket', tone: 'error' }));
          } finally {
            setBusy(false);
            setClearConfirmOpen(false);
          }
        }}
      />
    </div>
  );
}

import React, { Suspense, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import {
  Minus,
  Plus,
  Trash2,
  Tag,
  ArrowRight,
  Bookmark,
  Clock,
  Sparkles,
  MapPin,
  ChevronDown,
  ArrowLeft,
  Banknote,
  Wallet,
  Smartphone,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Modal, Select, Skeleton } from '@grocdash/ui';
import { formatINR, SUBSTITUTION_PREFERENCES, SUBSTITUTION_PREFERENCE_LABELS, type PaymentMethod } from '@grocdash/shared-types';
import { api, isDemoMode } from '../lib/api';
import { clearGuestCart, setGuestItemQty, toCartSummaryDTO } from '../lib/guestCart';
import { pushToast, setCart, setUser, type RootState } from '../store';

const GrocDashMascot3D = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.GrocDashMascot3D }))
);
const SmartBasket3D = React.lazy(() =>
  import('../components/three/SmartBasket3D').then((m) => ({ default: m.SmartBasket3D }))
);

const PAY_METHODS: Array<{ id: PaymentMethod; label: string; short: string; icon: any }> = [
  { id: 'UPI', label: 'UPI (GPay / PhonePe / Paytm)', short: 'UPI', icon: Smartphone },
  { id: 'CARD', label: 'Credit / Debit Card', short: 'Card', icon: CreditCard },
  { id: 'WALLET', label: 'GrocDash Wallet', short: 'Wallet', icon: Wallet },
  { id: 'COD', label: 'Cash on Delivery', short: 'COD', icon: Banknote },
];

export function CartPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useSelector((s: RootState) => s.auth.user);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const billRef = useRef<HTMLDivElement>(null);
  const idempotencyKeyRef = useRef(`cart-${user?.id || 'guest'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const [couponInput, setCouponInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [show3DBasket, setShow3DBasket] = useState(false);
  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [addrSheetOpen, setAddrSheetOpen] = useState(false);
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newAddr, setNewAddr] = useState({ label: 'HOME', line1: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9762, lng: 77.6485 });
  const [savingAddr, setSavingAddr] = useState(false);
  const [deliverySlot, setDeliverySlot] = useState('Express (Store-calculated ETA)');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [contactless, setContactless] = useState(false);
  const [tipRupees, setTipRupees] = useState<number>(0);
  const [showAllCoupons, setShowAllCoupons] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [pendingPayment, setPendingPayment] = useState<{ order: any; paymentOrder: any } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);

  const { data: coupons } = useQuery({
    queryKey: ['coupons'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>('/cart/coupons')).data,
  });

  const { data: addresses, refetch: refetchAddresses } = useQuery({
    queryKey: ['addresses'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>('/auth/addresses')).data,
  });

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any>('/wallet')).data,
  });

  const { data: upsellRaw } = useQuery({
    queryKey: ['cart-upsell'],
    staleTime: 60_000,
    queryFn: async () => (await api.get<any>('/products?bestseller=true&limit=8')).data,
  });

  const tipPaise = tipRupees * 100;
  const effectiveTotalPaise = (cart?.grandTotalPaise || 0) + tipPaise;
  const inCartProductIds = new Set((cart?.items || []).map((i) => String(i.productId)));
  const upsellItems: any[] = (Array.isArray(upsellRaw) ? upsellRaw : upsellRaw?.items || [])
    .filter((p: any) => p && !inCartProductIds.has(String(p._id)))
    .slice(0, 6);

  const activeAddress = addresses?.find((a: any) => a._id === selectedAddressId) || addresses?.[0] || null;
  const activePayMeta = PAY_METHODS.find((m) => m.id === paymentMethod) || PAY_METHODS[3];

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

  async function saveNewAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!newAddr.line1.trim()) return;
    setSavingAddr(true);
    try {
      const res = await api.post<any>('/auth/addresses', newAddr);
      await refetchAddresses();
      setSelectedAddressId(res.data._id);
      setShowAddAddr(false);
      setAddrSheetOpen(false);
      setNewAddr({ label: 'HOME', line1: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9762, lng: 77.6485 });
      dispatch(pushToast({ message: 'Delivery address saved!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not save address', tone: 'error' }));
    } finally {
      setSavingAddr(false);
    }
  }

  async function handleQuickPlaceOrder() {
    if (!user) {
      navigate('/auth?next=/cart');
      return;
    }
    if (!activeAddress?._id) {
      setShowAddAddr(true);
      setAddrSheetOpen(true);
      dispatch(pushToast({ message: 'Please add a delivery address to place your order.', tone: 'info' }));
      return;
    }
    setPlacing(true);
    try {
      const combinedNote = [contactless ? 'Leave at door (contactless delivery)' : '', deliveryNote.trim()]
        .filter(Boolean)
        .join(' • ');
      const res = await api.post<any>('/orders/checkout', {
        addressId: activeAddress._id,
        paymentMethod,
        deliveryInstructions: combinedNote || undefined,
        scheduledSlot: deliverySlot,
        substitutionPreference: user.substitutionPreference || 'SIMILAR_BRAND',
        tipPaise,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (res.data.paymentOrder) {
        setPendingPayment({ order: res.data.order, paymentOrder: res.data.paymentOrder });
      } else {
        setConfirmedOrder(res.data.order);
        idempotencyKeyRef.current = `cart-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        dispatch(setCart(null));
        qc.invalidateQueries({ queryKey: ['orders'] });
        qc.invalidateQueries({ queryKey: ['wallet'] });
        dispatch(pushToast({ message: `Order ${res.data.order.orderNumber} placed!` }));
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not place order', tone: 'error' }));
    } finally {
      setPlacing(false);
    }
  }

  async function verifyDemoPayment() {
    if (!pendingPayment) return;
    setPlacing(true);
    try {
      const signed = await api.post<any>('/payments/demo-sign', {
        razorpayOrderId: pendingPayment.paymentOrder.providerOrderId,
      });
      const verified = await api.post<any>('/orders/payments/verify', {
        orderId: pendingPayment.order._id,
        razorpayOrderId: signed.data.razorpayOrderId,
        razorpayPaymentId: signed.data.razorpayPaymentId,
        razorpaySignature: signed.data.razorpaySignature,
      });
      setPendingPayment(null);
      setConfirmedOrder(verified.data.order);
      dispatch(setCart(null));
      qc.invalidateQueries({ queryKey: ['orders'] });
      dispatch(pushToast({ message: 'Payment verified on backend!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Payment verification failed', tone: 'error' }));
    } finally {
      setPlacing(false);
    }
  }

  function goBack() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) {
      navigate(-1);
    } else {
      navigate('/shop');
    }
  }

  // Instant 3D Order Success directly after paying from cart!
  if (confirmedOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8 text-center">
        <Card className="p-6 sm:p-8 space-y-4">
          <Suspense fallback={<Skeleton className="h-44 w-44 mx-auto" />}>
            <GrocDashMascot3D className="h-52 w-52 mx-auto" mood="celebrate" />
          </Suspense>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A8E64C]/35 text-[#123C2A] text-xs font-extrabold">
            <CheckCircle2 className="w-4 h-4" /> Order Confirmed!
          </div>
          <h1 className="text-2xl font-extrabold text-[#123C2A]">{confirmedOrder.orderNumber}</h1>
          <p className="text-xs sm:text-sm text-[#556058]">
            Fulfilling at <strong>{confirmedOrder.storeName}</strong> • Delivery OTP:{' '}
            <strong className="text-[#123C2A] tracking-widest">{confirmedOrder.deliveryOtp}</strong>
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <Link to={`/orders/${confirmedOrder._id}`}><Button size="md">Track Live Order →</Button></Link>
            <Link to="/shop"><Button variant="outline" size="md">Continue Shopping</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!user && (!cart || cart.items.length === 0)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-6">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 text-xs font-bold text-[#123C2A] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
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
      <div className="max-w-2xl mx-auto px-4 py-6 text-center">
        <div className="text-left mb-2">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 text-xs font-bold text-[#123C2A] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>
        <Suspense fallback={<Skeleton className="h-48 w-48 mx-auto rounded-3xl" />}>
          <GrocDashMascot3D className="h-56 w-56 mx-auto" mood="empty" />
        </Suspense>
        <h2 className="text-2xl font-extrabold text-[#123C2A] mt-2">Your GrocDash bag is empty</h2>
        <p className="text-sm text-[#778078] mt-1">Fill it up with fresh veggies, dairy, staples, or ask our AI assistant for a weekly basket.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-6">
          <Link to="/catalog"><Button size="lg">Browse Groceries</Button></Link>
          <Link to="/ai-shopping"><Button variant="secondary" size="lg"><Sparkles className="w-4 h-4" /> AI Basket Builder</Button></Link>
        </div>
        {cart && cart.savedItems.length > 0 && (
          <Card className="mt-8 p-4 text-left">
            <h3 className="font-bold text-sm mb-3">Saved for later ({cart.savedItems.length})</h3>
            {cart.savedItems.map((item) => (
              <div key={item.variantSku} className="flex items-center justify-between py-2 border-t border-[#123C2A]/6 gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={item.image} alt="" className="h-10 w-10 rounded-lg bg-[#F4F6F1] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{item.name}</div>
                    <div className="text-xs text-[#778078]">{formatINR(item.unitPricePaise)}</div>
                  </div>
                </div>
                <Button size="xs" className="shrink-0" onClick={() => updateQty(item.productId, item.variantSku, item.quantity, false)}>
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
    <div className="w-full min-h-screen bg-[#F4F6F1] overflow-x-hidden">
      {/* Dedicated Distraction-Free Cart Top Bar (like Zepto / Blinkit) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={goBack}
              aria-label="Go back"
              className="h-9 w-9 rounded-full bg-[#F4F6F1] hover:bg-[#123C2A] hover:text-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm sm:text-base font-extrabold text-[#18251C] truncate">
                Your Basket ({cart.itemCount})
              </h1>
              {cart.eta?.serviceable && (
                <p className="text-[11px] text-[#1f6a45] font-semibold flex items-center gap-1 truncate">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span className="truncate">{cart.eta.estimatedMinutesMin}–{cart.eta.estimatedMinutesMax} mins • {cart.storeName}</span>
                </p>
              )}
            </div>
          </div>
          <Button
            variant="ghost"
            size="xs"
            className="shrink-0"
            onClick={() => setClearConfirmOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </Button>
        </div>
      </header>

      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 pt-3.5 pb-32 lg:pb-10">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
          <div className="lg:col-span-8 min-w-0 space-y-4">

          {/* Free delivery progress */}
          <Card className="p-3.5 sm:p-4 bg-gradient-to-r from-[#A8E64C]/20 to-white">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#123C2A] mb-2">
              <span className="truncate">
                {cart.amountForFreeDeliveryPaise > 0
                  ? `Add ${formatINR(cart.amountForFreeDeliveryPaise)} more for FREE delivery`
                  : '🎉 You unlocked FREE delivery!'}
              </span>
              <span className="shrink-0">{freeProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#123C2A]/10 overflow-hidden">
              <div className="h-full bg-[#123C2A] rounded-full transition-all duration-300" style={{ width: `${freeProgress}%` }} />
            </div>
          </Card>

          {/* Cart items (shown FIRST — above the fold on mobile!) */}
          <Card className="divide-y divide-[#123C2A]/8">
            {cart.items.map((item) => (
              <div key={item.variantSku} className="p-3.5 sm:p-4 flex items-center gap-3 sm:gap-4 min-w-0">
                <Link to={`/products/${item.slug}`} className="shrink-0">
                  <img src={item.image} alt={item.name} className="h-14 w-14 sm:h-16 sm:w-16 rounded-xl object-cover bg-[#F4F6F1]" />
                </Link>
                <div className="flex-1 min-w-0">
                  <Link to={`/products/${item.slug}`} className="text-sm font-bold text-[#18251C] hover:text-[#123C2A] line-clamp-1">
                    {item.name}
                  </Link>
                  <div className="text-xs text-[#778078]">{item.unitLabel}</div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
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
                <div className="flex flex-col items-end gap-1.5 shrink-0">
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

          {/* "Forgot something?" Quick-Add Upsell Strip (real store bestsellers) */}
          {upsellItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#556058]">Forgot something?</h3>
                <span className="text-[11px] font-semibold text-[#778078]">Quick add</span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {upsellItems.map((p: any) => {
                  const v = p.variants?.[0];
                  const price = v?.sellingPricePaise ?? p.sellingPricePaise;
                  return (
                    <div key={p._id} className="shrink-0 w-32 bg-white rounded-2xl border border-[#123C2A]/8 p-2.5 flex flex-col gap-1.5">
                      <img src={p.images?.[0]} alt="" className="h-14 w-14 mx-auto rounded-xl object-cover bg-[#F4F6F1]" />
                      <div className="text-[11px] font-bold text-[#18251C] line-clamp-2 min-h-[2rem] leading-tight">{p.name}</div>
                      <div className="mt-auto flex items-center justify-between gap-1">
                        <span className="text-[11px] font-extrabold text-[#123C2A]">{formatINR(price)}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            if (!user) return navigate('/auth?next=/cart');
                            if (!v?.sku) return;
                            try {
                              const r = await api.post<any>('/cart/items', { productId: p._id, variantSku: v.sku, quantity: 1 });
                              dispatch(setCart(r.data));
                              dispatch(pushToast({ message: `Added ${p.name}` }));
                            } catch (err: any) {
                              dispatch(pushToast({ message: err.message, tone: 'error' }));
                            }
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[#A8E64C]/35 hover:bg-[#123C2A] text-[#123C2A] hover:text-[#A8E64C] text-[10px] font-extrabold cursor-pointer"
                        >
                          +ADD
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional collapsed-by-default 3D Smart Basket preview pill */}
          <div>
            <button
              type="button"
              onClick={() => setShow3DBasket((v) => !v)}
              className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#123C2A]/10 flex items-center justify-between text-xs font-bold text-[#123C2A] hover:bg-[#F4F6F1] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1f6a45]" />
                {show3DBasket ? 'Hide 3D Smart Basket' : 'Preview basket in 3D'}
              </span>
              <span className="text-[11px] text-[#778078]">{show3DBasket ? 'Close' : 'Interactive'}</span>
            </button>
            {show3DBasket && (
              <div className="mt-2.5">
                <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
                  <SmartBasket3D items={cart.items} totalPaise={cart.grandTotalPaise || cart.subtotalPaise} />
                </Suspense>
              </div>
            )}
          </div>

          {cart.savedItems.length > 0 && (
            <Card className="p-4">
              <h3 className="text-sm font-bold text-[#18251C] mb-2">Saved for later ({cart.savedItems.length})</h3>
              <div className="divide-y divide-[#123C2A]/6">
                {cart.savedItems.map((item) => (
                  <div key={item.variantSku} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={item.image} alt="" className="h-11 w-11 rounded-xl bg-[#F4F6F1] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{item.name}</div>
                        <div className="text-xs text-[#778078]">{formatINR(item.unitPricePaise)}</div>
                      </div>
                    </div>
                    <Button size="xs" variant="outline" className="shrink-0" onClick={() => updateQty(item.productId, item.variantSku, item.quantity, false)}>
                      Move to Cart
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Bill Summary & Coupons (Sticky on Desktop) */}
        <div className="lg:col-span-4 min-w-0 space-y-4">
          <div className="lg:sticky lg:top-24 space-y-4">
            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-extrabold text-[#18251C] flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-[#123C2A]" /> Apply Coupon
              </h3>
              {cart.couponCode ? (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#A8E64C]/25 border border-[#123C2A]/15">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#123C2A] truncate">{cart.couponCode} applied</div>
                    <div className="text-[11px] text-[#1f6a45]">Saving {formatINR(cart.couponDiscountPaise)}</div>
                  </div>
                  <Button size="xs" variant="ghost" className="shrink-0" onClick={removeCoupon}>Remove</Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. FRESH15)"
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-[#123C2A]/15 text-xs uppercase"
                  />
                  <Button size="sm" className="shrink-0" onClick={() => applyCoupon(couponInput)} disabled={!couponInput.trim()}>
                    Apply
                  </Button>
                </div>
              )}

              {coupons && coupons.length > 0 && !cart.couponCode && (
                <div className="space-y-2 pt-1">
                  {(showAllCoupons ? coupons : coupons.slice(0, 1)).map((c: any) => (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => applyCoupon(c.code)}
                      className="w-full text-left p-2.5 rounded-xl border border-dashed border-[#123C2A]/25 hover:bg-[#F4F6F1] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#123C2A]">{c.code}</span>
                        <span className="text-[11px] font-bold text-[#399918] shrink-0">TAP TO APPLY</span>
                      </div>
                      <div className="text-[11px] text-[#778078] mt-0.5">{c.description}</div>
                    </button>
                  ))}
                  {coupons.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowAllCoupons((v) => !v)}
                      className="text-[11px] font-bold text-[#123C2A] hover:underline cursor-pointer"
                    >
                      {showAllCoupons ? 'Show fewer coupons' : `View all ${coupons.length} coupons →`}
                    </button>
                  )}
                </div>
              )}
            </Card>

            {/* Inline Delivery Details (Slot & Instructions) */}
            {user && (
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-extrabold text-[#18251C] flex items-center gap-1.5 text-sm">
                    <MapPin className="w-4 h-4 text-[#123C2A]" /> Delivery Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddAddr(!activeAddress);
                      setAddrSheetOpen(true);
                    }}
                    className="text-xs font-bold text-[#1f6a45] hover:underline cursor-pointer"
                  >
                    {activeAddress ? 'Change' : '+ Add Address'}
                  </button>
                </div>
                {activeAddress ? (
                  <div className="p-2.5 rounded-xl bg-[#F4F6F1] text-xs">
                    <div className="font-extrabold text-[#123C2A]">{activeAddress.label}</div>
                    <div className="text-[#556058] mt-0.5">{activeAddress.line1}, {activeAddress.city} — {activeAddress.pincode}</div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddAddr(true);
                      setAddrSheetOpen(true);
                    }}
                    className="w-full p-3 rounded-xl border border-dashed border-[#123C2A]/30 text-xs font-bold text-[#123C2A] hover:bg-[#F4F6F1] cursor-pointer"
                  >
                    + Add Delivery Address
                  </button>
                )}
                <Select
                  label="Delivery Slot"
                  value={deliverySlot}
                  onChange={setDeliverySlot}
                  options={[
                    { value: 'Express (Store-calculated ETA)', label: 'Express (Store-calculated ETA)' },
                    { value: 'Today, 6:00 PM - 9:00 PM', label: 'Today, 6:00 PM - 9:00 PM' },
                    { value: 'Tomorrow, 7:00 AM - 9:00 AM', label: 'Tomorrow, 7:00 AM - 9:00 AM' },
                  ]}
                />
                <Input
                  label="Delivery Instructions (optional)"
                  placeholder="e.g. Ring bell, leave with security"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#18251C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contactless}
                    onChange={(e) => setContactless(e.target.checked)}
                    className="h-4 w-4 accent-[#123C2A]"
                  />
                  Leave at door (contactless delivery)
                </label>
                <div className="pt-1 space-y-1.5">
                  <div className="text-[11px] font-bold text-[#556058]">Tip your delivery partner (optional)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 10, 20, 30].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTipRupees(amt)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                          tipRupees === amt
                            ? 'bg-[#123C2A] text-[#A8E64C] border-[#123C2A]'
                            : 'bg-[#F4F6F1] text-[#18251C] border-[#123C2A]/12'
                        }`}
                      >
                        {amt === 0 ? 'No tip' : `₹${amt}`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="pt-2 border-t border-[#123C2A]/8">
                  <Select
                    label="If an item is unavailable"
                    value={user.substitutionPreference || 'SIMILAR_BRAND'}
                    onChange={async (val) => {
                      try {
                        const res = await api.patch<any>('/auth/me', { substitutionPreference: val });
                        dispatch(setUser(res.data));
                        dispatch(pushToast({ message: 'Substitution preference updated' }));
                      } catch (err: any) {
                        dispatch(pushToast({ message: err.message || 'Could not update preference', tone: 'error' }));
                      }
                    }}
                    options={SUBSTITUTION_PREFERENCES.map((pref) => ({
                      value: pref,
                      label: SUBSTITUTION_PREFERENCE_LABELS[pref],
                    }))}
                  />
                </div>
              </Card>
            )}

            <div ref={billRef}>
              <Card className="p-4 sm:p-5 space-y-3">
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
                  {tipPaise > 0 && (
                    <div className="flex justify-between text-[#1f6a45]"><span>Rider Tip</span><span>{formatINR(tipPaise)}</span></div>
                  )}
                  <div className="pt-3 border-t border-[#123C2A]/10 flex justify-between text-base font-extrabold text-[#123C2A]">
                    <span>Grand Total</span>
                    <span>{formatINR(effectiveTotalPaise)}</span>
                  </div>
                </div>

                {cart.savingsPaise > 0 && (
                  <div className="text-xs font-bold text-center text-[#123C2A] bg-[#A8E64C]/30 rounded-xl py-2">
                    You're saving {formatINR(cart.savingsPaise)} on this order!
                  </div>
                )}

                <div className="hidden lg:block space-y-3">
                  {user && (
                    <button
                      type="button"
                      onClick={() => setPaySheetOpen(true)}
                      className="w-full p-2.5 rounded-xl bg-[#F4F6F1] border border-[#123C2A]/10 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 font-bold text-[#123C2A]">
                        <activePayMeta.icon className="w-4 h-4" />
                        Pay via {activePayMeta.label}
                      </span>
                      <ChevronDown className="w-4 h-4 text-[#778078]" />
                    </button>
                  )}

                  <Button
                    size="lg"
                    className="w-full"
                    loading={placing}
                    onClick={handleQuickPlaceOrder}
                  >
                    {!user
                      ? 'Log in to Place Order'
                      : !activeAddress
                      ? 'Add Address to Order'
                      : paymentMethod === 'COD'
                      ? `Place Order • ${formatINR(effectiveTotalPaise)}`
                      : `Pay Now • ${formatINR(effectiveTotalPaise)}`}{' '}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Zepto / Blinkit-Style Sticky Mobile Checkout & Instant Pay Dock (flush at bottom — no bottom nav) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#123C2A]/12 shadow-[0_-8px_28px_rgba(9,37,26,0.12)] pb-safe">
        {/* Address strip */}
        {user && (
          <div className="px-3.5 py-1.5 bg-[#F4F6F1] border-b border-[#123C2A]/8 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setShowAddAddr(!activeAddress);
                setAddrSheetOpen(true);
              }}
              className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#123C2A] shrink-0" />
              <span className="font-bold text-[#123C2A] truncate">
                {activeAddress
                  ? `${activeAddress.label} • ${activeAddress.line1}, ${activeAddress.pincode}`
                  : 'Add delivery address to pay'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddAddr(!activeAddress);
                setAddrSheetOpen(true);
              }}
              className="font-extrabold text-[#1f6a45] shrink-0 cursor-pointer"
            >
              {activeAddress ? 'Change' : 'Add'}
            </button>
          </div>
        )}

        {/* Payment selector + One-Tap Pay CTA */}
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          {user ? (
            <button
              type="button"
              onClick={() => setPaySheetOpen(true)}
              className="flex flex-col items-start min-w-0 text-left cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#778078] flex items-center gap-0.5">
                <activePayMeta.icon className="w-3 h-3 text-[#123C2A]" /> PAY USING <ChevronDown className="w-3 h-3" />
              </span>
              <span className="text-xs font-extrabold text-[#123C2A] truncate">
                {activePayMeta.short}
                {paymentMethod === 'WALLET' && wallet ? ` (${formatINR(wallet.balancePaise)})` : ''}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => billRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="flex flex-col items-start min-w-0 text-left cursor-pointer"
            >
              <span className="text-[10px] font-bold text-[#778078] uppercase">Total Bill</span>
              <span className="text-sm font-extrabold text-[#123C2A]">{formatINR(cart.grandTotalPaise)}</span>
            </button>
          )}

          <button
            type="button"
            disabled={placing}
            onClick={handleQuickPlaceOrder}
            className="flex-1 max-w-[230px] h-11 px-4 rounded-2xl bg-[#123C2A] hover:bg-[#09251A] text-white flex items-center justify-between gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
          >
            <div className="text-left leading-tight">
              <div className="text-[10px] font-semibold text-white/75">
                {!user ? 'Continue' : activeAddress ? 'TOTAL' : 'Setup'}
              </div>
              <div className="text-xs font-extrabold text-[#A8E64C]">{formatINR(effectiveTotalPaise)}</div>
            </div>
            <span className="text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap">
              {placing
                ? 'Placing…'
                : !user
                ? 'Log in →'
                : !activeAddress
                ? 'Add Address →'
                : paymentMethod === 'COD'
                ? 'Place Order →'
                : 'Pay Now →'}
            </span>
          </button>
        </div>
      </div>

      {/* Quick Payment Method Picker Modal */}
      <Modal open={paySheetOpen} onClose={() => setPaySheetOpen(false)} title="Choose Payment Method">
        <div className="space-y-2.5">
          {PAY_METHODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setPaymentMethod(m.id);
                setPaySheetOpen(false);
              }}
              className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                paymentMethod === m.id ? 'bg-[#123C2A] text-white border-[#123C2A]' : 'bg-[#F4F6F1] text-[#18251C] border-[#123C2A]/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <m.icon className={`w-4 h-4 ${paymentMethod === m.id ? 'text-[#A8E64C]' : 'text-[#123C2A]'}`} />
                <div>
                  <div className="text-xs font-extrabold">{m.label}</div>
                  {m.id === 'WALLET' && wallet && (
                    <div className={`text-[11px] ${paymentMethod === m.id ? 'text-white/75' : 'text-[#778078]'}`}>
                      Available balance: {formatINR(wallet.balancePaise)}
                    </div>
                  )}
                </div>
              </div>
              {paymentMethod === m.id && <Badge tone="lime">Selected</Badge>}
            </button>
          ))}
        </div>
      </Modal>

      {/* Inline Address Picker & Add Form Modal */}
      <Modal
        open={addrSheetOpen}
        onClose={() => {
          setAddrSheetOpen(false);
          setShowAddAddr(false);
        }}
        title={showAddAddr ? 'Add Delivery Address' : 'Select Delivery Address'}
      >
        {showAddAddr ? (
          <form onSubmit={saveNewAddress} className="space-y-3 text-xs">
            <Select
              label="Address Label"
              value={newAddr.label}
              onChange={(val) => setNewAddr({ ...newAddr, label: val })}
              options={[
                { value: 'HOME', label: 'Home' },
                { value: 'OFFICE', label: 'Work / Office' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Input
              label="Flat / House / Street"
              required
              placeholder="e.g. 42, 12th Main Indiranagar"
              value={newAddr.line1}
              onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="City"
                required
                value={newAddr.city}
                onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
              />
              <Input
                label="Pincode"
                required
                maxLength={6}
                value={newAddr.pincode}
                onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
              />
            </div>
            <div className="flex gap-2 pt-1">
              {(addresses || []).length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddAddr(false)}>
                  Back
                </Button>
              )}
              <Button type="submit" size="sm" className="flex-1" loading={savingAddr}>
                Save & Deliver Here
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5">
            {(addresses || []).map((a: any) => (
              <button
                key={a._id}
                type="button"
                onClick={() => {
                  setSelectedAddressId(a._id);
                  setAddrSheetOpen(false);
                }}
                className={`w-full p-3.5 rounded-2xl border text-left text-xs transition-colors cursor-pointer ${
                  activeAddress?._id === a._id ? 'bg-[#A8E64C]/25 border-[#123C2A]' : 'bg-[#F4F6F1] border-[#123C2A]/10'
                }`}
              >
                <div className="font-extrabold text-[#123C2A]">{a.label}</div>
                <div className="text-[#556058] mt-0.5">{a.line1}, {a.city} — {a.pincode}</div>
              </button>
            ))}
            <Button size="sm" variant="outline" className="w-full" onClick={() => setShowAddAddr(true)}>
              + Add New Address
            </Button>
          </div>
        )}
      </Modal>

      {/* Instant Payment Verification Modal (UPI / Card via signed backend check) */}
      <Modal open={Boolean(pendingPayment)} onClose={() => setPendingPayment(null)} title="Complete Secure Payment">
        {pendingPayment && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#F4F6F1] flex items-center justify-between">
              <div>
                <div className="font-extrabold text-[#123C2A] text-sm">{pendingPayment.order.orderNumber}</div>
                <div className="text-[#778078]">{paymentMethod} • Backend HMAC Verification</div>
              </div>
              <div className="text-base font-extrabold text-[#123C2A]">
                {formatINR(pendingPayment.order.pricing?.grandTotalPaise || cart.grandTotalPaise)}
              </div>
            </div>
            <div className="flex items-start gap-2 text-[#1f6a45] bg-[#A8E64C]/20 p-3 rounded-xl">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isDemoMode
                  ? 'Demo Payment Mode: Clicking below simulates a signed Razorpay webhook and verifies the HMAC signature server-side.'
                  : 'Secure payment verification required before confirming your order.'}
              </span>
            </div>
            <Button size="lg" className="w-full" loading={placing} onClick={verifyDemoPayment}>
              Verify & Confirm Payment
            </Button>
          </div>
        )}
      </Modal>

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
    </div>
  );
}

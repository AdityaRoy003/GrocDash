import React, { Suspense, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, CreditCard, MapPin, Plus, ShieldCheck, Wallet, Banknote, Smartphone, Clock } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Skeleton, StatusBanner } from '@grocdash/ui';
import { formatINR, type PaymentMethod } from '@grocdash/shared-types';
import { api, isDemoMode } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

const GrocDashMascot3D = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.GrocDashMascot3D }))
);

export function CheckoutPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useSelector((s: RootState) => s.auth.user);
  const cart = useSelector((s: RootState) => s.cart.summary);

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [instructions, setInstructions] = useState('');
  const [slot, setSlot] = useState('Express (Store-calculated ETA)');
  const [placing, setPlacing] = useState(false);
  const idempotencyKeyRef = useRef(`chk-${user?.id || 'guest'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [pendingPayment, setPendingPayment] = useState<{ order: any; paymentOrder: any } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);
  const [addrModal, setAddrModal] = useState(false);
  const [newAddr, setNewAddr] = useState({ label: 'HOME', line1: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9762, lng: 77.6485 });

  const { data: addresses, refetch: refetchAddr } = useQuery({
    queryKey: ['addresses'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>('/auth/addresses')).data,
  });

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any>('/wallet')).data,
  });

  const activeAddressId = selectedAddressId || addresses?.[0]?._id || '';

  async function saveNewAddress(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.post<any>('/auth/addresses', newAddr);
      await refetchAddr();
      setSelectedAddressId(res.data._id);
      setAddrModal(false);
      dispatch(pushToast({ message: 'Address saved!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function handlePlaceOrder() {
    if (!activeAddressId) {
      dispatch(pushToast({ message: 'Please select or add a delivery address', tone: 'error' }));
      return;
    }
    setPlacing(true);
    try {
      const idempotencyKey = idempotencyKeyRef.current;
      const res = await api.post<any>('/orders/checkout', {
        addressId: activeAddressId,
        paymentMethod,
        deliveryInstructions: instructions || undefined,
        scheduledSlot: slot,
        idempotencyKey,
      });

      if (res.data.paymentOrder) {
        setPendingPayment({ order: res.data.order, paymentOrder: res.data.paymentOrder });
      } else {
        setConfirmedOrder(res.data.order);
        idempotencyKeyRef.current = `chk-${user?.id || 'guest'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        dispatch(setCart(null));
        qc.invalidateQueries({ queryKey: ['orders'] });
        qc.invalidateQueries({ queryKey: ['wallet'] });
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Checkout failed', tone: 'error' }));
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

  // 3D Order Success Celebration!
  if (confirmedOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10 text-center">
        <Card className="p-8 space-y-4">
          <Suspense fallback={<Skeleton className="h-48 w-48 mx-auto" />}>
            <GrocDashMascot3D className="h-56 w-56 mx-auto" mood="celebrate" />
          </Suspense>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A8E64C]/35 text-[#123C2A] text-xs font-extrabold">
            <CheckCircle2 className="w-4 h-4" /> Order Confirmed
          </div>
          <h1 className="text-3xl font-extrabold text-[#123C2A]">Thank you for ordering!</h1>
          <p className="text-sm text-[#556058]">
            Order <strong>{confirmedOrder.orderNumber}</strong> is confirmed and sent to your local GrocDash store.
          </p>
          <div className="grid grid-cols-2 gap-3 text-left bg-[#F4F6F1] rounded-2xl p-4 text-xs">
            <div>
              <div className="text-[#778078]">Estimated Delivery</div>
              <div className="font-extrabold text-[#123C2A] mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> ~{confirmedOrder.etaMinutes || 24} mins
              </div>
            </div>
            <div>
              <div className="text-[#778078]">Delivery OTP</div>
              <div className="font-extrabold text-[#123C2A] text-base tracking-widest">{confirmedOrder.deliveryOtp}</div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to={`/orders/${confirmedOrder._id}`}>
              <Button size="lg">Track Order Live</Button>
            </Link>
            <Link to="/">
              <Button size="lg" variant="outline">Back to Home</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <Button onClick={() => navigate('/auth?next=/checkout')}>Please log in to checkout</Button>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold">Your cart is empty</h2>
        <Link to="/catalog"><Button>Shop Groceries</Button></Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
      <div className="lg:col-span-7 space-y-5">
        <h1 className="text-2xl font-extrabold text-[#18251C]">Checkout</h1>

        {/* Address selection */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
              <MapPin className="w-4 h-4" /> Delivery Address
            </h3>
            <Button size="xs" variant="outline" onClick={() => setAddrModal(true)}>
              <Plus className="w-3.5 h-3.5" /> Add New
            </Button>
          </div>
          {!addresses?.length ? (
            <p className="text-xs text-[#778078]">No saved addresses yet. Add one to place your order.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {addresses.map((addr: any) => (
                <button
                  key={addr._id}
                  type="button"
                  onClick={() => setSelectedAddressId(addr._id)}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    activeAddressId === addr._id
                      ? 'border-[#123C2A] bg-[#A8E64C]/18'
                      : 'border-[#123C2A]/10 hover:border-[#123C2A]/30'
                  }`}
                >
                  <Badge tone={activeAddressId === addr._id ? 'lime' : 'neutral'}>{addr.label}</Badge>
                  <div className="text-xs font-bold text-[#18251C] mt-1.5">{addr.line1}</div>
                  <div className="text-[11px] text-[#778078]">{addr.city} — {addr.pincode}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Slot & instructions */}
        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-[#123C2A]">Delivery Slot & Instructions</h3>
          <div className="grid sm:grid-cols-3 gap-2">
            {['Express (Store-calculated ETA)', 'Today, 6 PM – 8 PM', 'Tomorrow, 8 AM – 10 AM'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlot(s)}
                className={`p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  slot === s ? 'bg-[#123C2A] text-[#A8E64C] border-[#123C2A]' : 'border-[#123C2A]/15 hover:bg-[#F4F6F1]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <Input
            placeholder="Delivery instructions (e.g. Ring bell, leave at security gate)"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </Card>

        {/* Payment Method */}
        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-[#123C2A]">Payment Method</h3>
          {isDemoMode && (
            <StatusBanner tone="amber">
              Test/Demo Payment Gateway active. Transactions are still HMAC-SHA256 verified on the backend.
            </StatusBanner>
          )}
          <div className="grid sm:grid-cols-2 gap-2.5">
            {[
              { id: 'UPI', label: 'UPI (GPay / PhonePe)', icon: Smartphone },
              { id: 'CARD', label: 'Credit / Debit Card', icon: CreditCard },
              { id: 'NETBANKING', label: 'Net Banking', icon: ShieldCheck },
              { id: 'WALLET', label: `GrocDash Wallet (${formatINR(wallet?.balancePaise ?? 0)})`, icon: Wallet },
              { id: 'COD', label: 'Cash on Delivery', icon: Banknote },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMethod(m.id as PaymentMethod)}
                className={`flex items-center gap-3 p-3.5 rounded-2xl border-2 text-left text-xs font-bold cursor-pointer ${
                  paymentMethod === m.id
                    ? 'border-[#123C2A] bg-[#A8E64C]/20 text-[#123C2A]'
                    : 'border-[#123C2A]/10 text-[#556058] hover:border-[#123C2A]/30'
                }`}
              >
                <m.icon className="w-4 h-4 shrink-0" />
                {m.label}
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Summary */}
      <div className="lg:col-span-5">
        <Card className="p-5 space-y-4 sticky top-[126px]">
          <h3 className="font-extrabold text-[#18251C]">Order Summary ({cart.itemCount} items)</h3>
          <div className="max-h-52 overflow-y-auto divide-y divide-[#123C2A]/6">
            {cart.items.map((item) => (
              <div key={item.variantSku} className="py-2 flex justify-between text-xs gap-2">
                <span className="text-[#18251C] truncate">{item.quantity} × {item.name}</span>
                <span className="font-bold shrink-0">{formatINR(item.lineTotalPaise)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 pt-3 border-t border-[#123C2A]/10 text-sm">
            <div className="flex justify-between text-[#556058]"><span>Subtotal</span><span>{formatINR(cart.subtotalPaise)}</span></div>
            {cart.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-[#1f6a45]"><span>Coupon Discount</span><span>-{formatINR(cart.couponDiscountPaise)}</span></div>
            )}
            <div className="flex justify-between text-[#556058]"><span>Delivery</span><span>{cart.deliveryFeePaise === 0 ? 'FREE' : formatINR(cart.deliveryFeePaise)}</span></div>
            <div className="flex justify-between text-[#556058]"><span>Platform Fee</span><span>{formatINR(cart.platformFeePaise)}</span></div>
            <div className="flex justify-between text-lg font-extrabold text-[#123C2A] pt-2 border-t border-[#123C2A]/10">
              <span>Total Payable</span>
              <span>{formatINR(cart.grandTotalPaise)}</span>
            </div>
          </div>
          <Button size="lg" className="w-full" loading={placing} onClick={handlePlaceOrder}>
            {paymentMethod === 'COD' ? 'Place Order (COD)' : `Pay ${formatINR(cart.grandTotalPaise)} & Place Order`}
          </Button>
          <p className="text-[11px] text-[#778078] text-center flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Server-verified stock & HMAC payment verification
          </p>
        </Card>
      </div>

      {/* Add Address Modal */}
      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Add delivery address">
        <form onSubmit={saveNewAddress} className="space-y-3">
          <div className="flex gap-2">
            {['HOME', 'OFFICE', 'OTHER'].map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setNewAddr((a) => ({ ...a, label: lbl }))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  newAddr.label === lbl ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <Input label="Street Address" required value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" required value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} />
            <Input label="Pincode" required maxLength={6} value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value.replace(/\D/g, '') })} />
          </div>
          <Button type="submit" className="w-full">Save Address</Button>
        </form>
      </Modal>

      {/* Backend-Verified Payment Confirmation Modal (Demo Gateway / Razorpay test adapter) */}
      <Modal open={Boolean(pendingPayment)} onClose={() => setPendingPayment(null)} title="Complete Payment Verification">
        {pendingPayment && (
          <div className="space-y-4">
            <StatusBanner tone="blue">
              Order <strong>{pendingPayment.order.orderNumber}</strong> created with atomic stock lock. Complete payment verification to confirm.
            </StatusBanner>
            <div className="p-4 rounded-2xl bg-[#F4F6F1] space-y-1 text-sm">
              <div className="flex justify-between"><span>Gateway Provider</span><strong>{pendingPayment.paymentOrder.provider}</strong></div>
              <div className="flex justify-between"><span>Gateway Order ID</span><code className="text-xs">{pendingPayment.paymentOrder.providerOrderId}</code></div>
              <div className="flex justify-between"><span>Amount</span><strong className="text-[#123C2A]">{formatINR(pendingPayment.paymentOrder.amountPaise)}</strong></div>
            </div>
            <p className="text-xs text-[#778078]">
              Clicking confirm obtains a server-signed test payload (DEMO_MODE only) and submits it to <code>POST /orders/payments/verify</code> for HMAC-SHA256 verification.
            </p>
            <Button size="lg" className="w-full" loading={placing} onClick={verifyDemoPayment}>
              Complete Test Payment & Verify Signature
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

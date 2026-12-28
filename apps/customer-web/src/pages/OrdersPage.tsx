import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { Package, RotateCcw, ArrowLeft, ArrowRight, FileText, HelpCircle } from 'lucide-react';
import { Button, Card, ConfirmDialog, EmptyState, Modal, OrderStatusBadge, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';
import { OrderSupportModal } from '../components/OrderSupportModal';

export function OrdersPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'active' | 'completed' | 'cancelled'>('all');
  const [invoiceOrder, setInvoiceOrder] = useState<any>(null);
  const [cancelOrder, setCancelOrder] = useState<any>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [supportTarget, setSupportTarget] = useState<{ order: any; itemKey?: string } | null>(null);

  const { data: rawOrders, isLoading } = useQuery({
    queryKey: ['orders', filter === 'active' ? 'active' : 'all'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>(`/orders${filter === 'active' ? '?status=active' : ''}`)).data,
  });

  const data = (rawOrders || []).filter((o: any) => {
    if (filter === 'completed') return o.status === 'DELIVERED';
    if (filter === 'cancelled') return ['CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'].includes(o.status);
    return true;
  });

  async function handleReorder(orderId: string) {
    try {
      const res = await api.post<any>(`/orders/${orderId}/reorder`);
      dispatch(setCart(res.data));
      dispatch(pushToast({ message: 'Items added back to your cart!' }));
      navigate('/cart');
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function handleCancel(orderId: string, reason?: string) {
    setCancelBusy(true);
    try {
      await api.post(`/orders/${orderId}/cancel`, { reason: reason || 'Cancelled by customer' });
      dispatch(pushToast({ message: 'Order cancelled', tone: 'info' }));
      setCancelOrder(null);
      qc.invalidateQueries({ queryKey: ['orders'] });
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setCancelBusy(false);
    }
  }

  function handleBackToAccount() {
    navigate('/profile');
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F6F1]">
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/10">
          <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              aria-label="Go back"
              className="h-9 w-9 rounded-full bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-extrabold text-[#17231B]">My Orders</h1>
          </div>
        </header>
        <div className="max-w-lg mx-auto px-4 py-14">
          <EmptyState title="Log in to view orders" action={<Link to="/auth?next=/orders"><Button>Log in</Button></Link>} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F1]">
      {/* Dedicated Distraction-Free Orders Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/10">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBackToAccount}
              aria-label="Back to account"
              className="h-9 w-9 rounded-full bg-[#F4F6F1] hover:bg-[#123C2A] hover:text-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-extrabold text-[#17231B] truncate">My Orders</h1>
          </div>
          {!isLoading && (
            <span className="text-[11px] font-bold text-[#778078] shrink-0">{data.length} order{data.length === 1 ? '' : 's'}</span>
          )}
        </div>
      </header>

      <div className="w-full max-w-5xl mx-auto px-3 sm:px-4 pt-3.5 pb-10 space-y-4">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 bg-white p-1 rounded-2xl border border-[#123C2A]/10 w-full sm:w-fit">
          {(['all', 'active', 'completed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`shrink-0 flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                filter === tab ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : !data?.length ? (
        <EmptyState
          icon={<Package className="w-8 h-8" />}
          title="No orders here yet"
          description="Place your first hyperlocal grocery order to see real-time tracking and invoices."
          action={<Link to="/catalog"><Button>Start Shopping</Button></Link>}
        />
      ) : (
        <div className="space-y-4">
          {data.map((order: any) => (
            <Card key={order._id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-[#123C2A] text-sm">{order.orderNumber}</span>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#778078] mt-1">
                    {order.storeName} • {new Date(order.createdAt).toLocaleString('en-IN')} • {order.paymentMethod}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base sm:text-lg font-extrabold text-[#123C2A]">{formatINR(order.pricing.grandTotalPaise)}</div>
                  <div className="text-[11px] text-[#778078]">{order.items.length} item(s)</div>
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                {order.items.slice(0, 6).map((item: any, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSupportTarget({ order, itemKey: String(item.variantSku || item.productId || idx) })}
                    title={`Get help with ${item.name}`}
                    className="flex items-center gap-2 bg-[#F4F6F1] hover:bg-[#A8E64C]/25 rounded-xl px-2.5 py-1.5 shrink-0 text-xs transition-colors cursor-pointer"
                  >
                    <img src={item.image} alt="" className="h-8 w-8 rounded-lg object-cover" />
                    <span className="font-semibold text-[#18251C] max-w-[140px] truncate">{item.quantity}× {item.name}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#123C2A]/6">
                <Link to={`/orders/${order._id}`}>
                  <Button size="xs">Track / Details <ArrowRight className="w-3.5 h-3.5" /></Button>
                </Link>
                <Button size="xs" variant="outline" onClick={() => handleReorder(order._id)}>
                  <RotateCcw className="w-3.5 h-3.5" /> Reorder
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setInvoiceOrder(order)}>
                  <FileText className="w-3.5 h-3.5" /> Invoice
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setSupportTarget({ order })}>
                  <HelpCircle className="w-3.5 h-3.5" /> Support
                </Button>
                {['CREATED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ACCEPTED'].includes(order.status) && (
                  <Button size="xs" variant="ghost" className="text-red-600 ml-auto" onClick={() => setCancelOrder(order)}>
                    Cancel Order
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <OrderSupportModal
        order={supportTarget?.order || null}
        initialItemKey={supportTarget?.itemKey}
        onClose={() => setSupportTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(cancelOrder)}
        onClose={() => setCancelOrder(null)}
        title={`Cancel order ${cancelOrder?.orderNumber || ''}?`}
        description="Eligible prepaid amounts are refunded automatically to your GrocDash Wallet."
        confirmLabel="Cancel Order"
        loading={cancelBusy}
        reasonLabel="Reason (optional)"
        reasonPlaceholder="e.g. Ordered by mistake / changed delivery plan"
        onConfirm={(reason) => cancelOrder && handleCancel(cancelOrder._id, reason)}
      />

      <Modal open={Boolean(invoiceOrder)} onClose={() => setInvoiceOrder(null)} title={`Tax Invoice — ${invoiceOrder?.orderNumber || ''}`}>
        {invoiceOrder && (
          <div className="space-y-4 text-sm">
            <div className="flex justify-between text-xs text-[#778078]">
              <div>
                <div className="font-bold text-[#123C2A]">GrocDash — Everyday Essentials. Delivered Smarter.</div>
                <div>{invoiceOrder.storeName}</div>
              </div>
              <div className="text-right">
                <div>Date: {new Date(invoiceOrder.createdAt).toLocaleDateString('en-IN')}</div>
                <div>Payment: {invoiceOrder.paymentMethod} ({invoiceOrder.paymentStatus})</div>
              </div>
            </div>
            <div className="border-t border-b border-[#123C2A]/10 py-3 space-y-2">
              {invoiceOrder.items.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between text-xs">
                  <span>{item.name} ({item.unitLabel}) × {item.quantity}</span>
                  <span className="font-bold">{formatINR(item.lineTotalPaise)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(invoiceOrder.pricing.subtotalPaise)}</span></div>
              <div className="flex justify-between"><span>Delivery Fee</span><span>{formatINR(invoiceOrder.pricing.deliveryFeePaise)}</span></div>
              <div className="flex justify-between"><span>Platform Fee</span><span>{formatINR(invoiceOrder.pricing.platformFeePaise)}</span></div>
              <div className="flex justify-between"><span>Taxes (GST)</span><span>{formatINR(invoiceOrder.pricing.taxPaise)}</span></div>
              <div className="flex justify-between font-extrabold text-sm text-[#123C2A] pt-2 border-t">
                <span>Total Paid</span><span>{formatINR(invoiceOrder.pricing.grandTotalPaise)}</span>
              </div>
            </div>
            <Button className="w-full" onClick={() => window.print()}>Print / Save PDF Invoice</Button>
          </div>
        )}
      </Modal>
      </div>
    </div>
  );
}

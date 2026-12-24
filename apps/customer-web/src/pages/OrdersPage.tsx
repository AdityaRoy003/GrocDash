import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { Package, RotateCcw, ArrowRight, FileText } from 'lucide-react';
import { Button, Card, EmptyState, Modal, OrderStatusBadge, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

export function OrdersPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'active' | 'past'>('all');
  const [invoiceOrder, setInvoiceOrder] = useState<any>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['orders', filter],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>(`/orders${filter !== 'all' ? `?status=${filter}` : ''}`)).data,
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

  async function handleCancel(orderId: string) {
    try {
      await api.post(`/orders/${orderId}/cancel`, { reason: 'Cancelled by customer' });
      dispatch(pushToast({ message: 'Order cancelled', tone: 'info' }));
      qc.invalidateQueries({ queryKey: ['orders'] });
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <EmptyState title="Log in to view orders" action={<Link to="/auth"><Button>Log in</Button></Link>} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 pt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#18251C]">My Orders</h1>
        <div className="flex gap-1.5 bg-white p-1 rounded-2xl border border-[#123C2A]/10">
          {(['all', 'active', 'past'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                filter === tab ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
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
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-extrabold text-[#123C2A]">{order.orderNumber}</span>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <div className="text-xs text-[#778078] mt-1">
                    {order.storeName} • {new Date(order.createdAt).toLocaleString('en-IN')} • {order.paymentMethod}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold text-[#123C2A]">{formatINR(order.pricing.grandTotalPaise)}</div>
                  <div className="text-[11px] text-[#778078]">{order.items.length} item(s)</div>
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                {order.items.slice(0, 6).map((item: any, idx: number) => (
                  <div key={idx} className="flex items-center gap-2 bg-[#F4F6F1] rounded-xl px-2.5 py-1.5 shrink-0 text-xs">
                    <img src={item.image} alt="" className="h-8 w-8 rounded-lg object-cover" />
                    <span className="font-semibold text-[#18251C] max-w-[140px] truncate">{item.quantity}× {item.name}</span>
                  </div>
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
                {['CREATED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ACCEPTED'].includes(order.status) && (
                  <Button size="xs" variant="ghost" className="text-red-600 ml-auto" onClick={() => handleCancel(order._id)}>
                    Cancel Order
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={Boolean(invoiceOrder)} onClose={() => setInvoiceOrder(null)} title={`Tax Invoice — ${invoiceOrder?.orderNumber || ''}`}>
        {invoiceOrder && (
          <div className="space-y-4 text-sm">
            <div className="flex justify-between text-xs text-[#778078]">
              <div>
                <div className="font-bold text-[#123C2A]">GrocDash Hyperlocal Retail</div>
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
  );
}

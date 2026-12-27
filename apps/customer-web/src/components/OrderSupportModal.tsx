import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { Package, CheckCircle2, ArrowRight, Camera, X } from 'lucide-react';
import { Button, Input, Modal, OrderStatusBadge, Select } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast } from '../store';

const QUICK_ISSUES: Record<string, string[]> = {
  PRODUCT: ['Damaged / spoiled item', 'Missing item', 'Wrong item delivered', 'Near expiry / quality issue'],
  DELIVERY: ['Order delayed', 'Rider unreachable', 'Delivered to wrong location', 'Incomplete handover'],
  PAYMENT: ['Double charged', 'Payment failed but debited', 'Coupon not applied'],
  REFUND: ['Refund pending', 'Partial refund amount mismatch'],
  ORDER: ['Need to modify order', 'Cancel / change address', 'Invoice issue'],
  OTHER: ['General query about this order'],
};

function getItemKey(item: any, idx: number) {
  return String(item.variantSku || item.productId || idx);
}

export function OrderSupportModal({
  order,
  initialItemKey,
  onClose,
}: {
  order: any | null;
  initialItemKey?: string;
  onClose: () => void;
}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [selectedItemKey, setSelectedItemKey] = useState<string>('ENTIRE_ORDER');
  const [category, setCategory] = useState<string>('PRODUCT');
  const [subject, setSubject] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<any>(null);

  useEffect(() => {
    if (!order) return;
    const items = order.items || [];
    const key = initialItemKey && initialItemKey !== 'ENTIRE_ORDER'
      ? initialItemKey
      : 'ENTIRE_ORDER';
    setSelectedItemKey(key);
    const chosenIdx = items.findIndex((it: any, i: number) => getItemKey(it, i) === key);
    const chosenItem = chosenIdx >= 0 ? items[chosenIdx] : null;
    const nextCat = chosenItem ? 'PRODUCT' : 'ORDER';
    setCategory(nextCat);
    setSubject(
      chosenItem
        ? `Issue with ${chosenItem.name} — ${order.orderNumber}`
        : `Help with order ${order.orderNumber}`
    );
    setMessage('');
    setAttachments([]);
    setCreatedTicket(null);
  }, [order, initialItemKey]);

  if (!order) return null;

  const items: any[] = order.items || [];
  const selectedItem =
    selectedItemKey === 'ENTIRE_ORDER'
      ? null
      : items.find((it, idx) => getItemKey(it, idx) === selectedItemKey) || null;

  function handleItemChange(val: string) {
    setSelectedItemKey(val);
    const nextItem =
      val === 'ENTIRE_ORDER'
        ? null
        : items.find((it, idx) => getItemKey(it, idx) === val) || null;
    if (nextItem) {
      setCategory('PRODUCT');
      setSubject(`Issue with ${nextItem.name} — ${order.orderNumber}`);
    } else {
      setCategory('ORDER');
      setSubject(`Help with order ${order.orderNumber}`);
    }
  }

  function applyQuickChip(chip: string) {
    const target = selectedItem ? ` (${selectedItem.quantity}× ${selectedItem.name})` : '';
    setSubject(`${chip}${target} — ${order.orderNumber}`.slice(0, 140));
    setMessage((prev) =>
      prev.trim()
        ? prev
        : `${chip} for ${selectedItem ? `${selectedItem.quantity}× ${selectedItem.name}` : `order ${order.orderNumber}`}. `
    );
  }

  function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 2 - attachments.length);
    for (const file of files) {
      if (!/^image\/(jpeg|jpg|png|webp)$/.test(file.type)) {
        dispatch(pushToast({ message: 'Please attach JPEG, PNG, or WebP images only.', tone: 'error' }));
        continue;
      }
      if (file.size > 400 * 1024) {
        dispatch(pushToast({ message: `${file.name} is over 400 KB. Please choose a smaller photo.`, tone: 'error' }));
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAttachments((prev) => (prev.length < 2 ? [...prev, reader.result as string] : prev));
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() || message.trim().length < 5) {
      dispatch(pushToast({ message: 'Please describe your issue (at least 5 characters).', tone: 'error' }));
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<any>('/support-tickets', {
        orderId: order._id,
        category,
        subject: subject.trim() || `Support for ${order.orderNumber}`,
        message: message.trim(),
        ...(attachments.length ? { attachments } : {}),
        ...(selectedItem
          ? {
              itemContext: {
                productId: selectedItem.productId ? String(selectedItem.productId) : undefined,
                variantSku: selectedItem.variantSku || undefined,
                name: String(selectedItem.name),
                unitLabel: selectedItem.unitLabel || undefined,
                quantity: selectedItem.quantity || 1,
                lineTotalPaise: typeof selectedItem.lineTotalPaise === 'number' ? selectedItem.lineTotalPaise : undefined,
              },
            }
          : {}),
      });
      setCreatedTicket(res.data);
      qc.invalidateQueries({ queryKey: ['support-tickets'] });
      dispatch(pushToast({ message: `Support ticket ${res.data.ticketNumber} created!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not create support ticket', tone: 'error' }));
    } finally {
      setSubmitting(false);
    }
  }

  const itemOptions = [
    { value: 'ENTIRE_ORDER', label: `Entire Order (${items.length} item${items.length === 1 ? '' : 's'})` },
    ...items.map((it, idx) => ({
      value: getItemKey(it, idx),
      label: `${it.quantity}× ${it.name}${it.unitLabel ? ` (${it.unitLabel})` : ''} — ${formatINR(it.lineTotalPaise || 0)}`,
    })),
  ];

  const chips = QUICK_ISSUES[category] || QUICK_ISSUES.OTHER;

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={createdTicket ? 'Support Ticket Submitted' : `Order Support — ${order.orderNumber}`}
    >
      {createdTicket ? (
        <div className="space-y-4 text-center py-2">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-[#A8E64C]/30 text-[#123C2A] flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div>
            <div className="text-base font-extrabold text-[#123C2A]">{createdTicket.ticketNumber}</div>
            <p className="text-xs text-[#556058] mt-1">
              Our support team has received your ticket linked to <strong>{order.orderNumber}</strong>
              {selectedItem ? <> ({selectedItem.name})</> : null}.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            <Button
              size="sm"
              onClick={() => {
                onClose();
                navigate('/profile?tab=support');
              }}
            >
              View My Tickets <ArrowRight className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="outline" onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Order summary strip */}
          <div className="p-3 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-[#123C2A] text-sm">{order.orderNumber}</span>
                <OrderStatusBadge status={order.status} />
              </div>
              <div className="text-[11px] text-[#778078] mt-0.5 truncate">
                {order.storeName} • {new Date(order.createdAt).toLocaleDateString('en-IN')}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-extrabold text-sm text-[#123C2A]">{formatINR(order.pricing?.grandTotalPaise || 0)}</div>
              <div className="text-[10px] text-[#778078]">{order.paymentMethod}</div>
            </div>
          </div>

          <Select
            label="Which item needs help?"
            value={selectedItemKey}
            onChange={handleItemChange}
            options={itemOptions}
          />

          {selectedItem && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-[#123C2A]/12">
              {selectedItem.image ? (
                <img src={selectedItem.image} alt="" className="h-11 w-11 rounded-lg object-cover bg-[#F4F6F1] shrink-0" />
              ) : (
                <div className="h-11 w-11 rounded-lg bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#18251C] truncate">{selectedItem.name}</div>
                <div className="text-[11px] text-[#778078]">
                  Qty: {selectedItem.quantity} • {selectedItem.unitLabel} • {formatINR(selectedItem.lineTotalPaise || 0)}
                </div>
              </div>
            </div>
          )}

          <Select
            label="Issue Category"
            value={category}
            onChange={(val) => setCategory(val)}
            options={[
              { value: 'PRODUCT', label: 'Product / Item Issue' },
              { value: 'DELIVERY', label: 'Delivery Issue' },
              { value: 'ORDER', label: 'Order Query' },
              { value: 'PAYMENT', label: 'Payment Issue' },
              { value: 'REFUND', label: 'Refund Request' },
              { value: 'OTHER', label: 'Other' },
            ]}
          />

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#556058]">Quick select issue</div>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => applyQuickChip(chip)}
                  className="px-2.5 py-1 rounded-full border border-[#123C2A]/15 bg-white hover:bg-[#A8E64C]/25 text-[#123C2A] text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Subject"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={140}
          />

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#18251C]">Describe the issue</label>
            <textarea
              required
              rows={3}
              minLength={5}
              placeholder="Tell us what went wrong so our team can resolve it quickly..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
            />
          </div>

          {/* Optional photo evidence upload (max 2 photos) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#18251C]">Attach Photos (optional, max 2)</label>
              {attachments.length < 2 && (
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F6F1] hover:bg-[#A8E64C]/25 text-[11px] font-bold text-[#123C2A] cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> Add Photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={handlePhotoPick} />
                </label>
              )}
            </div>
            {attachments.length > 0 && (
              <div className="flex gap-2">
                {attachments.map((src, idx) => (
                  <div key={idx} className="relative h-16 w-16 rounded-xl overflow-hidden border border-[#123C2A]/15">
                    <img src={src} alt={`Attachment ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove photo"
                      className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" loading={submitting}>Submit Support Ticket</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

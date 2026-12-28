import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronDown, ChevronUp, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../../lib/api';
import { setGuestItemQty, toCartSummaryDTO } from '../../lib/guestCart';
import { pushToast, setCart, type RootState } from '../../store';

export function AIBasketBar({ onNavigate }: { onNavigate?: () => void }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const [expanded, setExpanded] = useState(false);
  const [busySku, setBusySku] = useState('');

  if (!cart || !cart.items?.length) return null;

  async function updateQty(productId: string, variantSku: string, nextQty: number) {
    if (!user) {
      const next = setGuestItemQty(productId, variantSku, Math.max(0, nextQty));
      dispatch(setCart(toCartSummaryDTO(next)));
      return;
    }
    setBusySku(variantSku);
    try {
      const res = await api.patch<any>('/cart/items', {
        productId,
        variantSku,
        quantity: Math.max(0, nextQty),
      });
      dispatch(setCart(res.data));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not update basket', tone: 'error' }));
    } finally {
      setBusySku('');
    }
  }

  return (
    <div className="border-t border-[#123C2A]/12 bg-white shrink-0">
      {/* Expandable real synchronized basket sheet */}
      {expanded && (
        <div className="max-h-60 overflow-y-auto px-3.5 py-2.5 space-y-2 bg-[#F4F6F1]/70 border-b border-[#123C2A]/8">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-extrabold text-[#123C2A]">Live Smart Basket ({cart.items.length} products)</span>
            <button type="button" onClick={() => setExpanded(false)} className="text-[#556058] font-bold hover:underline cursor-pointer">
              Continue Shopping
            </button>
          </div>
          {cart.items.map((item) => (
            <div key={item.variantSku} className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#123C2A]/8 text-xs">
              {item.image && <img src={item.image} alt="" className="h-9 w-9 rounded-lg object-cover shrink-0 bg-[#F4F6F1]" />}
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#18251C] truncate">{item.name}</div>
                <div className="text-[10px] text-[#778078]">{item.unitLabel} • {formatINR(item.unitPricePaise)}</div>
              </div>
              <div className="inline-flex items-center gap-1 bg-[#123C2A] text-white rounded-lg p-0.5 shrink-0">
                <button
                  type="button"
                  disabled={busySku === item.variantSku}
                  onClick={() => updateQty(item.productId, item.variantSku, item.quantity - 1)}
                  aria-label="Remove one"
                  className="h-5 w-5 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
                >
                  {item.quantity === 1 ? <Trash2 className="w-2.5 h-2.5" /> : <Minus className="w-2.5 h-2.5" />}
                </button>
                <span className="text-[10px] font-bold w-4 text-center">{item.quantity}</span>
                <button
                  type="button"
                  disabled={busySku === item.variantSku}
                  onClick={() => updateQty(item.productId, item.variantSku, item.quantity + 1)}
                  aria-label="Add one"
                  className="h-5 w-5 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
          ))}
          <div className="pt-1 text-[11px] space-y-0.5 text-[#556058]">
            <div className="flex justify-between"><span>Subtotal</span><span className="font-bold text-[#18251C]">{formatINR(cart.subtotalPaise)}</span></div>
            {cart.productDiscountPaise > 0 && (
              <div className="flex justify-between text-[#1f6a45]"><span>Savings</span><span>-{formatINR(cart.productDiscountPaise)}</span></div>
            )}
            <div className="flex justify-between">
              <span>Delivery</span>
              <span>{cart.deliveryFeePaise === 0 ? <strong className="text-[#1f6a45]">FREE</strong> : formatINR(cart.deliveryFeePaise)}</span>
            </div>
            <div className="flex justify-between font-extrabold text-[#123C2A] pt-1 border-t border-[#123C2A]/10">
              <span>Est. Total (verified at checkout)</span>
              <span>{formatINR(cart.grandTotalPaise)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Compact Summary Bar */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-[#123C2A] text-white">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
        >
          <span className="h-7 w-7 rounded-lg bg-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] font-extrabold truncate">
              {cart.items.length} product{cart.items.length === 1 ? '' : 's'} ({cart.itemCount} qty) | {formatINR(cart.grandTotalPaise)}
            </div>
            <div className="text-[10px] text-[#A8E64C] font-semibold inline-flex items-center gap-0.5">
              {expanded ? <>Hide Basket <ChevronDown className="w-3 h-3" /></> : <>View Basket <ChevronUp className="w-3 h-3" /></>}
            </div>
          </div>
        </button>
        <Button
          size="xs"
          variant="secondary"
          className="shrink-0"
          onClick={() => {
            onNavigate?.();
            navigate('/cart');
          }}
        >
          Go to Cart →
        </Button>
      </div>
    </div>
  );
}

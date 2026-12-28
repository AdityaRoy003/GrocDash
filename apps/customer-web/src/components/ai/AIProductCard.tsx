import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Minus, Plus, RefreshCw, ShoppingBag, ExternalLink } from 'lucide-react';
import { Badge, Button } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../../lib/api';
import { addGuestItem, setGuestItemQty, toCartSummaryDTO } from '../../lib/guestCart';
import { pushToast, setCart, triggerCartBounce, type RootState } from '../../store';

export interface AIProductItem {
  productId: string;
  variantSku: string;
  slug?: string;
  name: string;
  brand?: string;
  category?: string;
  unitLabel: string;
  unitPricePaise: number;
  mrpPaise?: number;
  discountPercent?: number;
  availableQty?: number;
  inStock?: boolean;
  image?: string;
  quantity?: number;
}

export function AIProductCard({
  product,
  onFindAlternatives,
  compact = false,
}: {
  product: AIProductItem;
  onFindAlternatives?: (product: AIProductItem) => void;
  compact?: boolean;
}) {
  const dispatch = useDispatch();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const [busy, setBusy] = useState(false);

  const existing = cart?.items?.find(
    (i) => String(i.productId) === String(product.productId) && i.variantSku === product.variantSku
  );
  const qtyInCart = existing?.quantity || 0;
  const inStock = product.inStock !== false && (product.availableQty === undefined || product.availableQty > 0);
  const mrp = product.mrpPaise ?? product.unitPricePaise;
  const discountPct = product.discountPercent ?? (mrp > product.unitPricePaise ? Math.round(((mrp - product.unitPricePaise) / mrp) * 100) : 0);

  async function handleAdd() {
    if (!inStock) return;
    if (!user) {
      const next = addGuestItem({
        productId: product.productId,
        variantSku: product.variantSku,
        slug: product.slug || product.productId,
        name: product.name,
        unitLabel: product.unitLabel,
        image: product.image || '',
        unitPricePaise: product.unitPricePaise,
        mrpPaise: mrp,
      });
      dispatch(setCart(toCartSummaryDTO(next)));
      dispatch(triggerCartBounce());
      dispatch(pushToast({ message: `Added ${product.name}` }));
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<any>('/cart/items', {
        productId: product.productId,
        variantSku: product.variantSku,
        quantity: 1,
        storeId,
      });
      dispatch(setCart(res.data));
      dispatch(triggerCartBounce());
      dispatch(pushToast({ message: `Added ${product.name} to basket` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Product unavailable', tone: 'error' }));
      onFindAlternatives?.(product);
    } finally {
      setBusy(false);
    }
  }

  async function handleQty(nextQty: number) {
    if (!user) {
      const next = setGuestItemQty(product.productId, product.variantSku, Math.max(0, nextQty));
      dispatch(setCart(toCartSummaryDTO(next)));
      return;
    }
    setBusy(true);
    try {
      const res = await api.patch<any>('/cart/items', {
        productId: product.productId,
        variantSku: product.variantSku,
        quantity: Math.max(0, nextQty),
      });
      dispatch(setCart(res.data));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not update quantity', tone: 'error' }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`shrink-0 ${compact ? 'w-[172px]' : 'w-[192px] sm:w-[205px]'} bg-white rounded-2xl border border-[#123C2A]/10 p-2.5 flex flex-col gap-1.5 shadow-sm`}
    >
      <div className="relative aspect-square w-full rounded-xl bg-[#F4F6F1] overflow-hidden">
        {product.image && (
          <img src={product.image} alt={product.name} loading="lazy" className="w-full h-full object-cover" />
        )}
        {discountPct > 0 && (
          <span className="absolute top-1.5 left-1.5 bg-[#123C2A] text-[#A8E64C] text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
            {discountPct}% OFF
          </span>
        )}
        {!inStock && (
          <span className="absolute inset-0 bg-white/75 flex items-center justify-center text-[10px] font-extrabold text-red-600">
            Out of stock
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-1 text-[10px] text-[#778078]">
        <span className="truncate font-semibold">{product.brand || 'GrocDash'}</span>
        {product.category && <span className="truncate max-w-[68px]">{product.category}</span>}
      </div>

      <div className="text-xs font-bold text-[#18251C] line-clamp-2 min-h-[2rem] leading-tight">
        {product.name}
      </div>
      <div className="text-[10px] font-semibold text-[#778078] flex items-center justify-between gap-1">
        <span className="truncate">{product.unitLabel}</span>
        {inStock && product.availableQty !== undefined && product.availableQty <= 5 && (
          <span className="text-amber-700 font-bold shrink-0">Only {product.availableQty}</span>
        )}
      </div>

      <div className="mt-auto pt-1 flex items-center justify-between gap-1.5">
        <div className="leading-tight">
          <div className="text-xs font-extrabold text-[#123C2A]">{formatINR(product.unitPricePaise)}</div>
          {mrp > product.unitPricePaise && (
            <div className="text-[10px] text-[#778078] line-through">{formatINR(mrp)}</div>
          )}
        </div>

        {!inStock ? (
          <Badge tone="red">Out</Badge>
        ) : qtyInCart > 0 ? (
          <div className="inline-flex items-center gap-1 bg-[#123C2A] text-white rounded-lg p-0.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleQty(qtyInCart - 1)}
              aria-label="Decrease quantity"
              className="h-6 w-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-[11px] font-bold w-4 text-center">{qtyInCart}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleQty(qtyInCart + 1)}
              aria-label="Increase quantity"
              className="h-6 w-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleAdd}
            className="h-7 px-2.5 rounded-lg border border-[#123C2A] bg-[#A8E64C]/25 hover:bg-[#123C2A] text-[#123C2A] hover:text-[#A8E64C] text-[11px] font-extrabold transition-colors cursor-pointer"
          >
            ADD
          </button>
        )}
      </div>

      <div className="flex items-center justify-between pt-1 border-t border-[#123C2A]/6 text-[10px]">
        {product.slug ? (
          <Link to={`/products/${product.slug}`} className="inline-flex items-center gap-0.5 font-bold text-[#556058] hover:text-[#123C2A]">
            Details <ExternalLink className="w-2.5 h-2.5" />
          </Link>
        ) : (
          <span />
        )}
        {onFindAlternatives && (
          <button
            type="button"
            onClick={() => onFindAlternatives(product)}
            className="inline-flex items-center gap-0.5 font-bold text-[#1f6a45] hover:underline cursor-pointer"
          >
            <RefreshCw className="w-2.5 h-2.5" /> Alternatives
          </button>
        )}
      </div>
    </div>
  );
}

export function AIProductCarousel({
  products,
  totalEstimatedPaise,
  onAddAll,
  onFindAlternatives,
  compact = false,
}: {
  products: AIProductItem[];
  totalEstimatedPaise?: number;
  onAddAll?: (items: AIProductItem[]) => void;
  onFindAlternatives?: (product: AIProductItem) => void;
  compact?: boolean;
}) {
  if (!products?.length) return null;
  const available = products.filter((p) => p.inStock !== false);
  const est = totalEstimatedPaise ?? available.reduce((s, p) => s + p.unitPricePaise * (p.quantity || 1), 0);

  return (
    <div className="space-y-2 pt-2 border-t border-[#123C2A]/10">
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5">
        {products.map((p) => (
          <AIProductCard
            key={`${p.productId}-${p.variantSku}`}
            product={p}
            onFindAlternatives={onFindAlternatives}
            compact={compact}
          />
        ))}
      </div>
      {onAddAll && available.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#123C2A]">
            Est. {available.length} item(s): {formatINR(est)}
          </span>
          <Button size="xs" onClick={() => onAddAll(available)}>
            <ShoppingBag className="w-3 h-3" /> Add All Available
          </Button>
        </div>
      )}
    </div>
  );
}

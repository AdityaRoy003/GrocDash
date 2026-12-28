import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BellRing, Heart, Minus, Plus } from 'lucide-react';
import { formatINR, formatUnitPrice, type ProductDTO } from '@grocdash/shared-types';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../store';
import { pushToast, setCart, triggerCartBounce } from '../store';
import { api } from '../lib/api';
import { addGuestItem, setGuestItemQty, toCartSummaryDTO } from '../lib/guestCart';

export function ProductCard({ product }: { product: ProductDTO }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [popTick, setPopTick] = useState(0);
  const [alertSaved, setAlertSaved] = useState(false);

  const variants = product.variants?.length ? product.variants : [];
  const activeVariant = variants[selectedIdx] || variants[0];
  const sku = activeVariant?.sku || '';
  const unitPricePaise = activeVariant?.sellingPricePaise ?? product.sellingPricePaise;
  const mrpPaise = activeVariant?.mrpPaise ?? product.mrpPaise;
  const unitPriceLabel = formatUnitPrice(unitPricePaise, activeVariant?.weightGrams, activeVariant?.label || product.unitLabel);
  const cartItem = cart?.items?.find((i) => i.productId === product._id && i.variantSku === sku);
  const qtyInCart = cartItem?.quantity || 0;

  async function handleStockNotify(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return navigate('/auth');
    try {
      await api.post('/stock-alerts', { productId: product._id, variantSku: sku || product._id, storeId });
      setAlertSaved(true);
      dispatch(pushToast({ message: `We'll notify you when ${product.name} is back in stock!`, tone: 'success' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not save alert', tone: 'error' }));
    }
  }

  async function handleAdd(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setPopTick((n) => n + 1);

    if (!user) {
      const next = addGuestItem({
        productId: product._id,
        variantSku: sku,
        slug: product.slug,
        name: product.name,
        unitLabel: activeVariant?.label || product.unitLabel,
        image: product.images?.[0] || '',
        unitPricePaise,
        mrpPaise,
      });
      dispatch(setCart(toCartSummaryDTO(next)));
      dispatch(triggerCartBounce());
      dispatch(pushToast({ message: `Added ${product.name} to basket`, tone: 'success' }));
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<any>('/cart/items', {
        productId: product._id,
        variantSku: sku,
        quantity: 1,
        storeId,
      });
      dispatch(setCart(res.data));
      dispatch(triggerCartBounce());
      dispatch(pushToast({ message: `Added ${product.name} to basket`, tone: 'success' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not add item', tone: 'error' }));
    } finally {
      setBusy(false);
    }
  }

  async function handleQty(e: React.MouseEvent, nextQty: number) {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      const next = setGuestItemQty(product._id, sku, Math.max(0, nextQty));
      dispatch(setCart(toCartSummaryDTO(next)));
      if (nextQty > qtyInCart) {
        dispatch(triggerCartBounce());
        setPopTick((n) => n + 1);
      }
      return;
    }
    setBusy(true);
    try {
      const res = await api.patch<any>('/cart/items', {
        productId: product._id,
        variantSku: sku,
        quantity: Math.max(0, nextQty),
      });
      dispatch(setCart(res.data));
      if (nextQty > qtyInCart) {
        dispatch(triggerCartBounce());
        setPopTick((n) => n + 1);
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not update cart', tone: 'error' }));
    } finally {
      setBusy(false);
    }
  }

  async function handleWishlist(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const res = await api.post<{ inWishlist: boolean }>(`/wishlist/${product._id}`);
      setSaved(Boolean(res.data.inWishlist));
      dispatch(pushToast({ message: res.data.inWishlist ? 'Saved to wishlist' : 'Removed from wishlist', tone: 'info' }));
    } catch {
      // ignore
    }
  }

  return (
    <Link
      to={`/products/${product.slug}`}
      className="group bg-white rounded-2xl border border-[#123C2A]/8 p-3 flex flex-col hover:shadow-[0_12px_28px_rgba(18,60,42,0.09)] hover:-translate-y-0.5 transition-all duration-200 relative"
    >
      {/* Single clean discount badge + subtle wishlist heart */}
      <div className="flex items-start justify-between absolute top-3.5 left-3.5 right-3.5 z-10 pointer-events-none">
        <div>
          {product.discountPercent > 0 && (
            <span className="bg-[#123C2A] text-[#A8E64C] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
              {product.discountPercent}% OFF
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          aria-pressed={saved}
          className={`pointer-events-auto h-7 w-7 rounded-full bg-white/90 hover:bg-white shadow-sm flex items-center justify-center transition-colors cursor-pointer ${
            saved ? 'text-rose-500' : 'text-[#778078] hover:text-rose-500'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-rose-500' : ''}`} />
        </button>
      </div>

      {/* Product image */}
      <div className="aspect-square rounded-xl bg-[#F4F6F1] overflow-hidden mb-3 relative">
        <img
          src={product.images?.[0]}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {popTick > 0 && (
          <span
            key={popTick}
            className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-[#123C2A] text-[#A8E64C] text-[10px] font-extrabold animate-bounce shadow-lg"
          >
            +1 ✓
          </span>
        )}
      </div>

      <h3 className="text-[13px] sm:text-sm font-bold text-[#18251C] leading-snug line-clamp-2 min-h-[2.3rem]">{product.name}</h3>

      {/* Single compact weight / pack-size control (tap to cycle if multiple sizes) */}
      {variants.length > 1 ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setSelectedIdx((prev) => (prev + 1) % variants.length);
          }}
          title="Tap to switch pack size"
          className="mt-1 w-fit px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F4F6F1] text-[#123C2A] border border-[#123C2A]/12 hover:bg-[#A8E64C]/25 cursor-pointer"
        >
          {activeVariant?.label} ▾
        </button>
      ) : (
        <p className="text-[11px] text-[#778078] mt-0.5">{activeVariant?.label || product.unitLabel}</p>
      )}

      {/* Price + Add CTA */}
      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-sm font-extrabold text-[#123C2A]">{formatINR(unitPricePaise)}</span>
            {mrpPaise > unitPricePaise && (
              <span className="text-[11px] text-[#778078] line-through">{formatINR(mrpPaise)}</span>
            )}
          </div>
          {unitPriceLabel && (
            <div className="text-[10px] font-semibold text-[#556058] truncate">{unitPriceLabel}</div>
          )}
        </div>

        {!product.inStock ? (
          <button
            type="button"
            onClick={handleStockNotify}
            className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-1.5 rounded-xl cursor-pointer transition-colors shrink-0 ${
              alertSaved ? 'bg-[#A8E64C]/35 text-[#123C2A]' : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            <BellRing className="w-3 h-3" /> {alertSaved ? 'Saved' : 'Notify'}
          </button>
        ) : qtyInCart > 0 ? (
          <div
            onClick={(e) => e.preventDefault()}
            className="inline-flex items-center gap-1 bg-[#123C2A] text-white rounded-xl p-1 shadow-sm"
          >
            <button
              type="button"
              disabled={busy}
              onClick={(e) => handleQty(e, qtyInCart - 1)}
              aria-label="Decrease quantity"
              className="h-6 w-6 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold w-5 text-center">{qtyInCart}</span>
            <button
              type="button"
              disabled={busy}
              onClick={(e) => handleQty(e, qtyInCart + 1)}
              aria-label="Increase quantity"
              className="h-6 w-6 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleAdd}
            className="h-8 px-3.5 rounded-xl border-2 border-[#123C2A] bg-[#A8E64C]/25 hover:bg-[#123C2A] text-[#123C2A] hover:text-[#A8E64C] text-xs font-extrabold transition-colors active:scale-95 cursor-pointer"
          >
            ADD
          </button>
        )}
      </div>
    </Link>
  );
}

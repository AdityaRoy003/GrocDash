import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, Minus, Plus, Star, Box } from 'lucide-react';
import { formatINR, type ProductDTO } from '@grocdash/shared-types';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../store';
import { pushToast, setCart, triggerCartBounce } from '../store';
import { api } from '../lib/api';

export function ProductCard({ product }: { product: ProductDTO }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const primaryVariant = product.variants?.[0];
  const sku = primaryVariant?.sku || '';
  const cartItem = cart?.items?.find((i) => i.productId === product._id && i.variantSku === sku);
  const qtyInCart = cartItem?.quantity || 0;

  async function handleAdd(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      dispatch(pushToast({ message: 'Please log in to add items to your cart', tone: 'info' }));
      navigate(`/auth?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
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
    setBusy(true);
    try {
      const res = await api.patch<any>('/cart/items', {
        productId: product._id,
        variantSku: sku,
        quantity: Math.max(0, nextQty),
      });
      dispatch(setCart(res.data));
      if (nextQty > qtyInCart) dispatch(triggerCartBounce());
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
      {/* Top badges */}
      <div className="flex items-start justify-between absolute top-4 left-4 right-4 z-10 pointer-events-none">
        <div className="flex flex-col gap-1">
          {product.discountPercent > 0 && (
            <span className="bg-[#123C2A] text-[#A8E64C] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
              {product.discountPercent}% OFF
            </span>
          )}
          {product.has3DModel && (
            <span className="bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-0.5">
              <Box className="w-2.5 h-2.5" /> 3D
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
      <div className="aspect-square rounded-xl bg-[#F4F6F1] overflow-hidden mb-3">
        <img
          src={product.images?.[0]}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      </div>

      {/* Meta */}
      <div className="flex items-center justify-between text-[11px] text-[#778078] mb-1">
        <span className="font-medium truncate">{product.brand?.name || 'GrocDash'}</span>
        <span className="inline-flex items-center gap-0.5 font-semibold text-[#18251C]">
          <Star className="w-3 h-3 fill-[#FFB84D] text-[#FFB84D]" /> {product.rating}
        </span>
      </div>

      <h3 className="text-sm font-bold text-[#18251C] leading-snug line-clamp-2 min-h-[2.45rem]">{product.name}</h3>
      <p className="text-xs text-[#778078] mt-0.5">{primaryVariant?.label || product.unitLabel}</p>

      {/* Price + Add CTA */}
      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-extrabold text-[#123C2A]">{formatINR(product.sellingPricePaise)}</div>
          {product.mrpPaise > product.sellingPricePaise && (
            <div className="text-[11px] text-[#778078] line-through">{formatINR(product.mrpPaise)}</div>
          )}
        </div>

        {!product.inStock ? (
          <span className="text-[11px] font-bold text-red-600 bg-red-50 px-2.5 py-1.5 rounded-xl">Out</span>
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
            className="h-8 px-3.5 rounded-xl border-2 border-[#123C2A] bg-[#A8E64C]/25 hover:bg-[#123C2A] text-[#123C2A] hover:text-[#A8E64C] text-xs font-extrabold transition-colors cursor-pointer"
          >
            ADD
          </button>
        )}
      </div>
    </Link>
  );
}

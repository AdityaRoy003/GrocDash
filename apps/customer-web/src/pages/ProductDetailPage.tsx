import React, { Suspense, useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, BellRing, Box, Heart, ShieldCheck, Star, CheckCircle2, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, Input, Skeleton } from '@grocdash/ui';
import { formatINR, formatUnitPrice, SUBSTITUTION_PREFERENCE_LABELS } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, triggerCartBounce, type RootState } from '../store';
import { ProductCard } from '../components/ProductCard';

const Product3DShowcase = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.Product3DShowcase }))
);

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const qc = useQueryClient();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);

  const [selectedSku, setSelectedSku] = useState<string>('');
  const [view3D, setView3D] = useState(false);
  const [targetRupees, setTargetRupees] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [saved, setSaved] = useState(false);
  const [stockAlertSaved, setStockAlertSaved] = useState(false);

  // Track real recently viewed products in localStorage for homepage rail
  useEffect(() => {
    if (!slug) return;
    try {
      const prev: string[] = JSON.parse(localStorage.getItem('grocdash_recently_viewed') || '[]');
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 8);
      localStorage.setItem('grocdash_recently_viewed', JSON.stringify(next));
    } catch { /* ignore */ }
  }, [slug]);

  async function notifyBackInStock() {
    if (!user) return navigate('/auth');
    if (!product || !activeVariant) return;
    try {
      await api.post('/stock-alerts', { productId: product._id, variantSku: activeVariant.sku, storeId });
      setStockAlertSaved(true);
      dispatch(pushToast({ message: `We'll alert you when ${product.name} (${activeVariant.label}) is restocked!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not set alert', tone: 'error' }));
    }
  }

  async function toggleWishlist() {
    if (!user) return navigate('/auth');
    try {
      const res = await api.post<{ inWishlist: boolean }>(`/wishlist/${product._id}`);
      const next = Boolean(res.data?.inWishlist);
      setSaved(next);
      dispatch(pushToast({ message: next ? 'Saved to wishlist' : 'Removed from wishlist', tone: 'info' }));
    } catch {
      dispatch(pushToast({ message: 'Could not update wishlist', tone: 'error' }));
    }
  }

  const { data, isLoading } = useQuery({
    queryKey: ['product', slug, storeId],
    queryFn: async () => (await api.get<any>(`/products/${slug}${storeId ? `?storeId=${storeId}` : ''}`)).data,
  });

  const product = data?.product;
  const activeVariant = product?.variants?.find((v: any) => v.sku === selectedSku) || product?.variants?.[0];

  async function addToCart() {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const res = await api.post<any>('/cart/items', {
        productId: product._id,
        variantSku: activeVariant.sku,
        quantity: 1,
        storeId,
      });
      dispatch(setCart(res.data));
      dispatch(triggerCartBounce());
      dispatch(pushToast({ message: `Added ${product.name} (${activeVariant.label})` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not add item', tone: 'error' }));
    }
  }

  async function setPriceAlert() {
    if (!user) return navigate('/auth');
    const rupees = Number(targetRupees);
    if (!rupees || rupees <= 0) return;
    try {
      await api.post('/price-alerts', { productId: product._id, targetPricePaise: Math.round(rupees * 100) });
      dispatch(pushToast({ message: `Price drop alert set at ₹${rupees}!`, tone: 'success' }));
      setTargetRupees('');
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  const reviewMutation = useMutation({
    mutationFn: async () =>
      api.post(`/products/${product._id}/reviews`, { rating: reviewRating, comment: reviewText }),
    onSuccess: () => {
      setReviewText('');
      qc.invalidateQueries({ queryKey: ['product', slug] });
      dispatch(pushToast({ message: 'Thank you for your review!' }));
    },
    onError: (err: any) => dispatch(pushToast({ message: err.message, tone: 'error' })),
  });

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 pt-6 grid md:grid-cols-2 gap-8">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (!product) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center font-bold">Product not found.</div>;
  }

  return (
    <div className="min-h-screen bg-[#F4F6F1] pb-24 lg:pb-10">
      {/* Dedicated Distraction-Free Product Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
              if (idx > 0) navigate(-1);
              else navigate('/catalog');
            }}
            aria-label="Go back"
            className="h-9 w-9 rounded-full bg-[#F4F6F1] hover:bg-[#123C2A] hover:text-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="text-xs font-bold text-[#18251C] truncate px-2">{product.name}</div>
          <button
            type="button"
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={saved}
            onClick={toggleWishlist}
            className={`h-9 w-9 rounded-full bg-[#F4F6F1] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              saved ? 'text-rose-500' : 'text-[#123C2A]'
            }`}
          >
            <Heart className={`w-4 h-4 ${saved ? 'fill-rose-500' : ''}`} />
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-4 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Visual Gallery / 3D Viewer */}
        <div className="lg:col-span-5 space-y-3">
          <div className="bg-white rounded-3xl border border-[#123C2A]/10 overflow-hidden aspect-square relative flex items-center justify-center p-4">
            {view3D && product.has3DModel ? (
              <Suspense fallback={<Skeleton className="h-full w-full" />}>
                <Product3DShowcase type={product.model3DType || 'milk'} className="h-full w-full" />
              </Suspense>
            ) : (
              <img src={product.images?.[0]} alt={product.name} className="w-full h-full object-contain rounded-2xl" />
            )}

            {product.has3DModel && (
              <button
                type="button"
                onClick={() => setView3D((v) => !v)}
                className="absolute bottom-4 right-4 px-3.5 py-2 rounded-full bg-[#123C2A] text-[#A8E64C] text-xs font-extrabold flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Box className="w-4 h-4" /> {view3D ? 'View Photo' : 'Rotate in 3D'}
              </button>
            )}
          </div>
        </div>

        {/* Details Panel */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="lime">{product.category?.name}</Badge>
            <Badge tone="neutral">{product.brand?.name}</Badge>
            {(product.dietaryTags || []).map((t: string) => (
              <Badge key={t} tone="green">{t}</Badge>
            ))}
          </div>

          <h1 className="text-3xl font-extrabold text-[#18251C] tracking-tight">{product.name}</h1>

          <div className="flex items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1 font-bold text-[#123C2A]">
              <Star className="w-4 h-4 fill-[#FFB84D] text-[#FFB84D]" /> {product.rating}
            </span>
            <span className="text-[#778078]">({product.reviewCount} ratings)</span>
            <span className="text-[#1f6a45] font-semibold">
              {activeVariant?.availableQty > 0 ? `${activeVariant.availableQty} in stock` : 'Out of stock'}
            </span>
          </div>

          <p className="text-sm text-[#556058] leading-relaxed">{product.description}</p>

          {/* Variants with Unit Price Comparison */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#778078] mb-2">Choose pack size & compare unit price</div>
            <div className="flex flex-wrap gap-2.5">
              {(() => {
                const perUnitNums = product.variants.map((v: any) =>
                  v.weightGrams > 0 ? v.sellingPricePaise / v.weightGrams : Number.POSITIVE_INFINITY
                );
                const minPerUnit = Math.min(...perUnitNums);
                const showBestValue = product.variants.length > 1 && Number.isFinite(minPerUnit);
                return product.variants.map((v: any, idx: number) => {
                  const unitStr = formatUnitPrice(v.sellingPricePaise, v.weightGrams, v.label);
                  const isBest = showBestValue && perUnitNums[idx] === minPerUnit;
                  return (
                    <button
                      key={v.sku}
                      type="button"
                      onClick={() => { setSelectedSku(v.sku); setStockAlertSaved(false); }}
                      className={`px-4 py-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer relative ${
                        activeVariant?.sku === v.sku
                          ? 'border-[#123C2A] bg-[#A8E64C]/20'
                          : 'border-[#123C2A]/10 bg-white hover:border-[#123C2A]/30'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#18251C]">{v.label}</span>
                        {isBest && <span className="px-1.5 py-0.5 rounded bg-[#123C2A] text-[#A8E64C] text-[9px] font-extrabold">Best value</span>}
                      </div>
                      <div className="text-xs text-[#123C2A] font-bold">{formatINR(v.sellingPricePaise)}</div>
                      {unitStr && <div className="text-[10px] text-[#556058] font-medium">{unitStr}</div>}
                    </button>
                  );
                });
              })()}
            </div>
          </div>

          {/* Price & CTA */}
          <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl font-extrabold text-[#123C2A]">
                  {formatINR(activeVariant?.sellingPricePaise ?? product.sellingPricePaise)}
                </span>
                {(activeVariant?.mrpPaise ?? product.mrpPaise) > (activeVariant?.sellingPricePaise ?? product.sellingPricePaise) && (
                  <span className="text-sm text-[#778078] line-through">
                    {formatINR(activeVariant?.mrpPaise ?? product.mrpPaise)}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#778078] mt-0.5">
                {formatUnitPrice(activeVariant?.sellingPricePaise ?? product.sellingPricePaise, activeVariant?.weightGrams, activeVariant?.label || product.unitLabel)
                  ? `${formatUnitPrice(activeVariant?.sellingPricePaise ?? product.sellingPricePaise, activeVariant?.weightGrams, activeVariant?.label || product.unitLabel)} • `
                  : ''}
                Inclusive of applicable taxes
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {!activeVariant || activeVariant.availableQty <= 0 ? (
                <Button size="lg" variant="outline" onClick={notifyBackInStock} disabled={stockAlertSaved}>
                  <BellRing className="w-4 h-4" /> {stockAlertSaved ? 'Back-in-Stock Alert Set' : 'Notify Me When Back'}
                </Button>
              ) : (
                <Button size="lg" onClick={addToCart}>
                  Add to Basket
                </Button>
              )}
              <Button
                variant="outline"
                size="lg"
                onClick={toggleWishlist}
                aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                className={saved ? '!border-rose-300 !text-rose-500' : ''}
              >
                <Heart className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-500' : ''}`} />
              </Button>
            </div>
          </Card>

          {/* Substitution Preference Transparency */}
          <div className="text-[11px] text-[#556058] bg-white rounded-2xl border border-[#123C2A]/10 px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-[#123C2A] shrink-0" />
              If unavailable: <strong>{SUBSTITUTION_PREFERENCE_LABELS[user?.substitutionPreference || 'SIMILAR_BRAND']}</strong>
            </span>
            <Link to="/profile" className="font-bold text-[#123C2A] hover:underline shrink-0">Change</Link>
          </div>

          {/* Price Drop Alert */}
          <Card className="p-4 flex flex-wrap items-end gap-3 bg-[#F4F6F1]/70">
            <div className="flex-1 min-w-[200px]">
              <Input
                label="Price Drop Alert — notify me when price drops to (₹)"
                type="number"
                placeholder={`Below ${Math.round(product.sellingPricePaise / 100)}`}
                value={targetRupees}
                onChange={(e) => setTargetRupees(e.target.value)}
              />
            </div>
            <Button variant="outline" onClick={setPriceAlert}>
              <BellRing className="w-4 h-4" /> Set Alert
            </Button>
          </Card>

          {/* Nutrition & Details */}
          {product.nutrition && (
            <Card className="p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#123C2A] mb-3">Nutritional Information (per 100g)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {Object.entries(product.nutrition).map(([k, v]) => (
                  <div key={k} className="bg-[#F4F6F1] rounded-xl p-2.5">
                    <div className="text-[#778078]">{k}</div>
                    <div className="font-bold text-[#18251C] mt-0.5">{String(v)}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <div className="text-xs text-[#778078] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#123C2A]" /> Shelf life: approx. {product.shelfLifeDays || 30} days • Quality checked before packing.
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 space-y-3 h-fit">
          <h3 className="font-extrabold text-[#18251C]">Write a review</h3>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setReviewRating(n)} className="cursor-pointer">
                <Star className={`w-5 h-5 ${n <= reviewRating ? 'fill-[#FFB84D] text-[#FFB84D]' : 'text-gray-300'}`} />
              </button>
            ))}
          </div>
          <textarea
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            rows={3}
            placeholder="Share freshness, packaging, and taste feedback..."
            className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
          />
          <Button
            onClick={() => (user ? reviewMutation.mutate() : navigate('/auth'))}
            loading={reviewMutation.isPending}
            disabled={reviewText.trim().length < 3}
          >
            Submit Review
          </Button>
        </Card>

        <div className="lg:col-span-7 space-y-3">
          <h3 className="font-extrabold text-[#18251C]">Customer reviews ({data?.reviews?.length || 0})</h3>
          {(data?.reviews || []).length === 0 ? (
            <Card className="p-6 text-sm text-[#778078]">No reviews yet — be the first to review this item!</Card>
          ) : (
            data.reviews.map((r: any) => (
              <Card key={r._id} className="p-4">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#18251C]">{r.userName}</span>
                    {r.isVerifiedPurchase && (
                      <Badge tone="lime"><CheckCircle2 className="w-3 h-3" /> Verified</Badge>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#123C2A] flex items-center gap-0.5">
                    <Star className="w-3.5 h-3.5 fill-[#FFB84D] text-[#FFB84D]" /> {r.rating}
                  </span>
                </div>
                <p className="text-sm text-[#556058]">{r.comment}</p>
              </Card>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {data?.related?.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold text-[#18251C] mb-4">Related essentials</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
            {data.related.slice(0, 5).map((p: any) => <ProductCard key={p._id} product={p} />)}
          </div>
        </section>
      )}
      {/* Sticky Mobile Add-to-Basket Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#123C2A]/12 shadow-[0_-8px_24px_rgba(9,37,26,0.1)] px-4 py-3 flex items-center justify-between gap-3 pb-safe">
        <div className="leading-tight">
          <div className="text-[11px] font-semibold text-[#778078]">{activeVariant?.label || product.unitLabel}</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-[#123C2A]">
              {formatINR(activeVariant?.sellingPricePaise ?? product.sellingPricePaise)}
            </span>
            {(activeVariant?.mrpPaise ?? product.mrpPaise) > (activeVariant?.sellingPricePaise ?? product.sellingPricePaise) && (
              <span className="text-[11px] text-[#778078] line-through">
                {formatINR(activeVariant?.mrpPaise ?? product.mrpPaise)}
              </span>
            )}
          </div>
        </div>
        {!activeVariant || activeVariant.availableQty <= 0 ? (
          <Button
            size="md"
            variant="outline"
            onClick={notifyBackInStock}
            disabled={stockAlertSaved}
            className="px-5 shrink-0"
          >
            <BellRing className="w-4 h-4" />
            {stockAlertSaved ? 'Alert Set' : 'Notify Me'}
          </Button>
        ) : (
          <Button size="md" onClick={addToCart} className="px-6 shrink-0">
            Add to Basket
          </Button>
        )}
      </div>
      </div>
    </div>
  );
}

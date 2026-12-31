import React, { Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Sparkles,
  Clock,
  ShieldCheck,
  Users,
  ChefHat,
  Box,
  RefreshCw,
  Store,
  MapPin,
} from 'lucide-react';
import { Badge, Button, Card, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setLocation, type RootState } from '../store';
import { ProductCard } from '../components/ProductCard';
import {
  LiveOrderBanner,
  SmartCombosSection,
  SmartShoppingHubSection,
  RecentlyViewedRail,
  TrustTransparencyStrip,
} from '../components/HomeIntelligenceSections';

const HeroScooterScene = React.lazy(() =>
  import('../components/landing/Landing3D').then((m) => ({ default: m.HeroScooterScene }))
);
const Product3DShowcase = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.Product3DShowcase }))
);

export function HomePage() {
  const dispatch = useDispatch();
  const qc = useQueryClient();
  const user = useSelector((s: RootState) => s.auth.user);
  const location = useSelector((s: RootState) => s.location);
  const [selected3D, setSelected3D] = useState<any>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['home', location.storeId],
    queryFn: async () => {
      const qs = location.storeId ? `?storeId=${location.storeId}` : '';
      const res = await api.get<any>(`/home${qs}`);
      return res.data;
    },
  });

  const { data: zoneData } = useQuery({
    queryKey: ['location-zones'],
    staleTime: 60_000,
    queryFn: async () => (await api.get<any>('/location/zones')).data,
  });

  const active3DItem = selected3D || data?.featured3D?.[0];
  const nearbyStores: any[] = zoneData?.stores || [];

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 pt-4 sm:pt-5 space-y-8 sm:space-y-10">
      {/* Mobile: ultra-compact greeting strip so categories & products appear above the fold */}
      <section className="sm:hidden rounded-2xl bg-[#123C2A] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-extrabold truncate">
            {user ? `Hi ${user.name.split(' ')[0]} 👋` : 'Fresh essentials delivered'}
          </div>
          <div className="text-[11px] text-[#A8E64C] font-semibold flex items-center gap-1 truncate">
            <Clock className="w-3 h-3 shrink-0" />
            {location.eta
              ? location.eta.serviceable
                ? `Est. ${location.eta.estimatedMinutesMin}–${location.eta.estimatedMinutesMax} mins • ${location.eta.storeName}`
                : 'Address outside delivery zone'
              : 'Live local store stock'}
          </div>
        </div>
        <Link to="/ai-shopping" className="shrink-0 px-3 py-1.5 rounded-full bg-[#A8E64C] text-[#123C2A] text-[11px] font-extrabold inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> AI
        </Link>
      </section>

      {/* Desktop: Realistic 3D Brand Hero */}
      <section className="hidden sm:block rounded-3xl bg-gradient-to-br from-[#09251A] via-[#123C2A] to-[#0c2e20] text-white overflow-hidden relative shadow-xl">
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-[#A8E64C]/12 blur-3xl pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-4 sm:gap-6 px-5 py-6 md:px-10 md:py-8 relative z-10">
          <div className="lg:col-span-6 space-y-3.5 sm:space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A8E64C] text-[#123C2A] text-[11px] font-extrabold">
                <Clock className="w-3.5 h-3.5" />
                {location.eta
                  ? location.eta.serviceable
                    ? `Est. ${location.eta.estimatedMinutesMin}–${location.eta.estimatedMinutesMax} mins • ${location.eta.storeName}`
                    : 'Address not serviceable — update location'
                  : 'Honest Store-Based ETAs'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-white text-[11px] font-semibold">
                Everyday Essentials. Delivered Smarter.
              </span>
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.08]"
            >
              Fresh Groceries.{' '}
              <span className="text-[#A8E64C]">Everyday Essentials.</span>
              <br />
              Delivered.
            </motion.h1>

            <p className="text-xs sm:text-sm text-white/75 max-w-lg leading-relaxed">
              {user ? `Hi ${user.name.split(' ')[0]} — ` : ''}Shop smarter with GrocDash. Discover fresh products, verified local stores, and AI-powered baskets backed by live inventory.
            </p>

            <div className="flex flex-wrap gap-2.5 pt-0.5">
              <Link to="/catalog">
                <Button variant="secondary" size="md">
                  Start Shopping <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/ai-shopping">
                <Button variant="outline" size="md" className="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20">
                  <Sparkles className="w-4 h-4 text-[#A8E64C]" /> Ask AI Assistant
                </Button>
              </Link>
            </div>

            <div className="hidden sm:grid grid-cols-3 gap-3 pt-1 max-w-md text-[11px] text-white/75">
              <div className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-[#A8E64C] shrink-0" /> Atomic stock lock</div>
              <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-[#A8E64C] shrink-0" /> Group Cart</div>
              <div className="flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 text-[#A8E64C] shrink-0" /> Smart Basket</div>
            </div>
          </div>

          <div className="lg:col-span-6 hidden sm:block">
            <Suspense fallback={<div className="h-[260px] rounded-2xl bg-white/5 animate-pulse" />}>
              <div className="h-[240px] lg:h-[300px] w-full rounded-2xl overflow-hidden">
                <HeroScooterScene scrollProgress={0.18} />
              </div>
            </Suspense>
          </div>
        </div>
      </section>

      {/* Live Active Order Tracking Banner (hidden automatically if no active order) */}
      <LiveOrderBanner />

      {/* Shop by Category — Horizontal scroll rail on mobile */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#17231B]">Shop by category</h2>
          <Link to="/catalog" className="text-xs font-bold text-[#123C2A] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {isLoading ? (
          <div className="flex gap-3 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-24 w-24 shrink-0 sm:w-auto" />)}
          </div>
        ) : (
          <div className="flex overflow-x-auto no-scrollbar gap-2.5 pb-1 sm:grid sm:grid-cols-5 lg:grid-cols-7 sm:gap-3 sm:overflow-visible">
            {(data?.categories || []).map((cat: any) => (
              <Link
                key={cat._id}
                to={`/catalog?category=${cat.slug}`}
                className="group w-[92px] shrink-0 sm:w-auto sm:shrink bg-white rounded-2xl border border-[#123C2A]/8 p-2.5 sm:p-3 text-center hover:shadow-md hover:-translate-y-0.5 transition-all"
              >
                <div
                  className="h-12 w-12 mx-auto rounded-2xl flex items-center justify-center text-2xl mb-1.5 group-hover:scale-110 transition-transform"
                  style={{ backgroundColor: cat.color || '#F5F7F3' }}
                >
                  {cat.icon}
                </div>
                <div className="text-[11px] sm:text-xs font-bold text-[#17231B] leading-tight line-clamp-2">{cat.name}</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recently Purchased (if logged in) */}
      {data?.recentlyPurchased?.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-[#18251C]">Buy it again</h2>
            <Link to="/orders" className="text-xs font-bold text-[#123C2A] hover:underline">Order history</Link>
          </div>
          <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:gap-3.5 lg:overflow-visible">
            {data.recentlyPurchased.slice(0, 5).map((p: any) => (
              <div key={p._id} className="w-[46%] sm:w-[31%] shrink-0 lg:w-auto lg:shrink">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bestsellers (shown BEFORE feature promo cards so shoppers browse immediately!) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#18251C]">Bestsellers near you</h2>
            <p className="text-xs text-[#778078]">Most ordered everyday essentials from your local store</p>
          </div>
          <Link to="/catalog?bestseller=true" className="text-xs font-bold text-[#123C2A] hover:underline whitespace-nowrap shrink-0">See all</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {isLoading
            ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-64" />)
            : (data?.bestsellers || []).slice(0, 10).map((p: any) => <ProductCard key={p._id} product={p} />)}
        </div>
      </section>

      {/* Innovation: Unified Smart Shopping Hub (reuses Smart Basket, AI Shop, Group Cart, Budget Tracker) */}
      <SmartShoppingHubSection />

      {/* Personalized For You (derived strictly from real order history & categories) */}
      {(data?.recommendations?.length > 0 || data?.favoriteBrands?.length > 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#18251C]">Recommended for you</h2>
              <p className="text-xs text-[#778078]">Picked strictly from categories in your real order history</p>
            </div>
            <Link to="/profile" className="text-xs font-bold text-[#123C2A] hover:underline">Manage preferences</Link>
          </div>
          {data?.favoriteBrands?.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#778078] shrink-0">Your brands:</span>
              {data.favoriteBrands.map((b: any) => (
                <Link
                  key={b.slug}
                  to={`/catalog?brand=${b.slug}`}
                  className="px-3 py-1 rounded-full bg-white border border-[#123C2A]/12 text-[11px] font-bold text-[#123C2A] hover:bg-[#A8E64C]/25 shrink-0"
                >
                  {b.name}
                </Link>
              ))}
            </div>
          )}
          {data?.recommendations?.length > 0 && (
            <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:gap-3.5 lg:overflow-visible">
              {data.recommendations.slice(0, 5).map((p: any) => (
                <div key={p._id} className="w-[46%] sm:w-[31%] shrink-0 lg:w-auto lg:shrink">
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Smart Grocery Combos (validated against live store stock & verified MRP savings) */}
      <SmartCombosSection />

      {/* Interactive 3D Product Showcase (desktop only — keeps mobile feed clean & fast!) */}
      {active3DItem && (
        <section className="hidden md:block rounded-3xl bg-white border border-[#123C2A]/10 p-6 md:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <div>
              <Badge tone="amber" className="mb-1.5"><Box className="w-3 h-3" /> Interactive 3D Showcase</Badge>
              <h2 className="text-2xl font-extrabold text-[#18251C]">Inspect featured products in 3D</h2>
              <p className="text-xs text-[#778078]">Drag to rotate, scroll to zoom. Optimized models load lazily for featured items.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(data?.featured3D || []).map((item: any) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSelected3D(item)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    active3DItem._id === item._id
                      ? 'bg-[#123C2A] text-[#A8E64C]'
                      : 'bg-[#F4F6F1] text-[#18251C] hover:bg-[#A8E64C]/30'
                  }`}
                >
                  {item.name.split(' ').slice(0, 2).join(' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <Suspense fallback={<Skeleton className="h-72" />}>
              <Product3DShowcase type={active3DItem.model3DType || 'milk'} className="h-72 md:h-80 w-full" />
            </Suspense>
            <div className="space-y-4">
              <Badge tone="lime">{active3DItem.brand?.name || 'GrocDash Fresh'}</Badge>
              <h3 className="text-2xl font-extrabold text-[#123C2A]">{active3DItem.name}</h3>
              <p className="text-sm text-[#556058] leading-relaxed">{active3DItem.description}</p>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-extrabold text-[#123C2A]">{formatINR(active3DItem.sellingPricePaise)}</span>
                {active3DItem.mrpPaise > active3DItem.sellingPricePaise && (
                  <span className="text-sm text-[#778078] line-through">{formatINR(active3DItem.mrpPaise)}</span>
                )}
                <Badge tone="green">{active3DItem.unitLabel}</Badge>
              </div>
              <Link to={`/products/${active3DItem.slug}`}>
                <Button size="lg">View Details & Order <ArrowRight className="w-4 h-4" /></Button>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Daily Deals */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold text-[#18251C]">Daily Deals & Trending</h2>
          <Link to="/catalog?trending=true" className="text-xs font-bold text-[#123C2A] hover:underline">Explore</Link>
        </div>
        <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:gap-3.5 lg:overflow-visible">
          {(data?.trending || []).slice(0, 5).map((p: any) => (
            <div key={p._id} className="w-[46%] sm:w-[31%] shrink-0 lg:w-auto lg:shrink">
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </section>

      {/* Nearby Verified Store Discovery */}
      {nearbyStores.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#17231B] flex items-center gap-2">
                <Store className="w-5 h-5 text-[#123C2A]" /> Stores near you
              </h2>
              <p className="text-xs text-[#778078]">Verified local dark stores & kirana partners with real stock</p>
            </div>
          </div>
          <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 md:grid md:grid-cols-3 md:overflow-visible">
            {nearbyStores.map((st: any) => {
              const selected = location.storeId === st._id;
              return (
                <button
                  key={st._id}
                  type="button"
                  onClick={async () => {
                    const pin = st.address?.pincode || st.serviceablePincodes?.[0] || '560038';
                    const lat = st.location?.lat ?? 12.9762;
                    const lng = st.location?.lng ?? 77.6485;
                    const label = st.address?.city ? `${st.name.split('—')[1]?.trim() || st.address.city}` : st.name;
                    try {
                      const res = await api.get<any>(
                        `/location/check?pincode=${encodeURIComponent(pin)}&lat=${lat}&lng=${lng}&preferredStoreId=${encodeURIComponent(st._id)}`
                      );
                      dispatch(
                        setLocation({
                          label,
                          pincode: pin,
                          lat,
                          lng,
                          storeId: st._id,
                          eta: res.data,
                        })
                      );
                      qc.invalidateQueries({ queryKey: ['home'] });
                      qc.invalidateQueries({ queryKey: ['products'] });
                      qc.invalidateQueries({ queryKey: ['combos'] });
                      qc.invalidateQueries({ queryKey: ['smart-basket'] });
                      qc.invalidateQueries({ queryKey: ['cart'] });
                      dispatch(pushToast({ message: `Browsing live stock from ${st.name}`, tone: 'info' }));
                    } catch (err: any) {
                      dispatch(pushToast({ message: err.message || 'Could not switch store', tone: 'error' }));
                    }
                  }}
                  className={`w-[260px] shrink-0 md:w-auto text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#123C2A] text-white border-[#123C2A] shadow-md'
                      : 'bg-white border-[#123C2A]/10 hover:border-[#123C2A]/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`font-extrabold text-sm leading-snug ${selected ? 'text-white' : 'text-[#123C2A]'}`}>{st.name}</div>
                    <Badge tone={selected ? 'lime' : 'green'}>{selected ? 'Active' : `Prep ${st.prepTimeMinutes || 15}m`}</Badge>
                  </div>
                  <div className={`text-[11px] mt-1.5 flex items-center gap-1 ${selected ? 'text-white/75' : 'text-[#778078]'}`}>
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{st.address?.line1 || st.address?.city} • {st.serviceRadiusKm || 6} km radius</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recipe to Cart Recommendations */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#18251C] flex items-center gap-2">
              <ChefHat className="w-5 h-5 text-[#123C2A]" /> Cook tonight — Recipe to Cart
            </h2>
            <p className="text-xs text-[#778078]">One-click ingredient matching against real store inventory</p>
          </div>
          <Link to="/ai-shopping?tab=recipes" className="text-xs font-bold text-[#123C2A] hover:underline">All recipes</Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(data?.recipes || []).map((r: any) => (
            <Link key={r._id} to={`/ai-shopping?tab=recipes&recipe=${r.slug}`}>
              <Card className="overflow-hidden hover:shadow-md transition-shadow h-full flex flex-col">
                <img src={r.image} alt={r.title} className="h-36 w-full object-cover bg-[#F4F6F1]" />
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge tone="lime">{r.prepTimeMinutes} min</Badge>
                    <Badge tone="neutral">{r.dietaryTag}</Badge>
                  </div>
                  <h3 className="font-bold text-[#18251C]">{r.title}</h3>
                  <p className="text-xs text-[#778078] mt-1 line-clamp-2 flex-1">{r.description}</p>
                  <div className="mt-3 text-xs font-extrabold text-[#123C2A] flex items-center gap-1">
                    Match ingredients <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>
      {/* New Arrivals */}
      {data?.newArrivals?.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-[#18251C]">New arrivals</h2>
            <Link to="/catalog?sort=newest" className="text-xs font-bold text-[#123C2A] hover:underline whitespace-nowrap shrink-0">See all</Link>
          </div>
          <div className="flex overflow-x-auto no-scrollbar gap-3 pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:gap-3.5 lg:overflow-visible">
            {data.newArrivals.slice(0, 5).map((p: any) => (
              <div key={p._id} className="w-[46%] sm:w-[31%] shrink-0 lg:w-auto lg:shrink">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed (real client browsing history hydrated from live stock) */}
      <RecentlyViewedRail />

      {/* Trust & Transparency Strip */}
      <TrustTransparencyStrip activeStore={data?.activeStore} />
    </div>
  );
}

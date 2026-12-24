import React, { Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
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
} from 'lucide-react';
import { Badge, Button, Card, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import type { RootState } from '../store';
import { ProductCard } from '../components/ProductCard';
import { MascotFallback } from '../components/three/MascotFallback';

const HeroGroceryScene = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.HeroGroceryScene }))
);
const Product3DShowcase = React.lazy(() =>
  import('../components/three/GrocDash3D').then((m) => ({ default: m.Product3DShowcase }))
);

export function HomePage() {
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

  const active3DItem = selected3D || data?.featured3D?.[0];

  return (
    <div className="max-w-7xl mx-auto px-4 pt-5 space-y-10">
      {/* Immersive 3D Brand Hero */}
      <section className="rounded-[28px] bg-gradient-to-br from-[#123C2A] via-[#195038] to-[#0d2d1f] text-white overflow-hidden relative shadow-xl">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#A8E64C]/18 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-12 w-72 h-72 rounded-full bg-[#FFB84D]/15 blur-3xl pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-6 px-6 py-8 md:px-12 md:py-10 relative z-10">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A8E64C] text-[#123C2A] text-xs font-extrabold">
                <Clock className="w-3.5 h-3.5" />
                {location.eta?.serviceable
                  ? `Est. ${location.eta.estimatedMinutesMin}–${location.eta.estimatedMinutesMax} mins • ${location.eta.storeName}`
                  : 'Honest Store-Based ETAs • Bengaluru'}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/12 text-white text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-[#FFB84D]" /> AI-Powered 3D Mart
              </span>
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08]"
            >
              {user ? `Hi ${user.name.split(' ')[0]}, fresh` : 'Fresh'}{' '}
              <span className="text-[#A8E64C]">Groceries.</span>
              <br />
              Essentials. Delivered.
            </motion.h1>

            <p className="text-sm sm:text-base text-white/80 max-w-lg leading-relaxed">
              Shop 110+ Indian daily essentials with real store inventory, AI budget baskets, recipe-to-cart matching, live collaborative Group Carts, and interactive 3D previews.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/catalog">
                <Button variant="secondary" size="lg">
                  Start Shopping <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/ai-shopping">
                <Button variant="outline" size="lg" className="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20">
                  <Sparkles className="w-4 h-4 text-[#A8E64C]" /> Ask AI Assistant
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 max-w-md text-xs text-white/75">
              <div className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#A8E64C] shrink-0" /> Atomic stock lock</div>
              <div className="flex items-center gap-1.5"><Users className="w-4 h-4 text-[#A8E64C] shrink-0" /> Shared Group Cart</div>
              <div className="flex items-center gap-1.5"><RefreshCw className="w-4 h-4 text-[#A8E64C] shrink-0" /> Smart Basket</div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Suspense fallback={<MascotFallback size="lg" className="h-[340px]" />}>
              <HeroGroceryScene className="h-[300px] sm:h-[360px] lg:h-[400px] w-full" />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Categories Rail */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold text-[#18251C]">Shop by category</h2>
          <Link to="/catalog" className="text-xs font-bold text-[#123C2A] hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-3">
            {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-3">
            {(data?.categories || []).map((cat: any) => (
              <Link
                key={cat._id}
                to={`/catalog?category=${cat.slug}`}
                className="group bg-white rounded-2xl border border-[#123C2A]/8 p-3 text-center hover:shadow-md hover:-translate-y-0.5 transition-all"
              >
                <div
                  className="h-12 w-12 mx-auto rounded-2xl flex items-center justify-center text-2xl mb-2 group-hover:scale-110 transition-transform"
                  style={{ backgroundColor: cat.color || '#F4F6F1' }}
                >
                  {cat.icon}
                </div>
                <div className="text-xs font-bold text-[#18251C] leading-tight line-clamp-2">{cat.name}</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Innovation Feature Banner Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/ai-shopping" className="rounded-3xl bg-gradient-to-br from-[#A8E64C] to-[#82c928] p-6 text-[#123C2A] hover:shadow-lg transition-shadow">
          <Sparkles className="w-7 h-7 mb-3" />
          <h3 className="text-lg font-extrabold">AI Budget Assistant</h3>
          <p className="text-xs mt-1 text-[#123C2A]/80">
            "Groceries for 4 people for a week under ₹2,000" — grounded in live store stock.
          </p>
        </Link>
        <Link to="/smart-basket" className="rounded-3xl bg-gradient-to-br from-[#123C2A] to-[#1e5c41] p-6 text-white hover:shadow-lg transition-shadow">
          <RefreshCw className="w-7 h-7 text-[#A8E64C] mb-3" />
          <h3 className="text-lg font-extrabold">Smart Basket</h3>
          <p className="text-xs mt-1 text-white/75">
            Predicts when milk, bread, eggs & rice run low from your real order history.
          </p>
        </Link>
        <Link to="/group-cart" className="rounded-3xl bg-gradient-to-br from-[#FFB84D] to-[#f29f24] p-6 text-[#18251C] hover:shadow-lg transition-shadow">
          <Users className="w-7 h-7 mb-3" />
          <h3 className="text-lg font-extrabold">Collaborative Group Cart</h3>
          <p className="text-xs mt-1 text-[#18251C]/80">
            Share a live invite code with family or flatmates. Syncs instantly over Socket.IO.
          </p>
        </Link>
      </section>

      {/* Recently Purchased (if logged in) */}
      {data?.recentlyPurchased?.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-[#18251C]">Buy it again</h2>
            <Link to="/orders" className="text-xs font-bold text-[#123C2A] hover:underline">Order history</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {data.recentlyPurchased.slice(0, 5).map((p: any) => <ProductCard key={p._id} product={p} />)}
          </div>
        </section>
      )}

      {/* Bestsellers */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#18251C]">Bestsellers near you</h2>
            <p className="text-xs text-[#778078]">Most ordered everyday essentials from your local store</p>
          </div>
          <Link to="/catalog?bestseller=true" className="text-xs font-bold text-[#123C2A] hover:underline">See all</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {isLoading
            ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-64" />)
            : (data?.bestsellers || []).slice(0, 10).map((p: any) => <ProductCard key={p._id} product={p} />)}
        </div>
      </section>

      {/* Interactive 3D Product Showcase (featured items only!) */}
      {active3DItem && (
        <section className="rounded-3xl bg-white border border-[#123C2A]/10 p-6 md:p-8 shadow-sm">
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
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {(data?.trending || []).slice(0, 5).map((p: any) => <ProductCard key={p._id} product={p} />)}
        </div>
      </section>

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
    </div>
  );
}

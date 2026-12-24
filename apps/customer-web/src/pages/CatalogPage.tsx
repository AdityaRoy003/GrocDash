import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button, EmptyState, Skeleton } from '@grocdash/ui';
import { api } from '../lib/api';
import type { RootState } from '../store';
import { ProductCard } from '../components/ProductCard';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const storeId = useSelector((s: RootState) => s.location.storeId);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const brand = searchParams.get('brand') || '';
  const sort = searchParams.get('sort') || '';
  const dietary = searchParams.get('dietary') || '';
  const page = Number(searchParams.get('page') || 1);
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setMaxPrice(searchParams.get('maxPrice') || '');
  }, [searchParams]);

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<any[]>('/categories')).data,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await api.get<any[]>('/brands')).data,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['products', q, category, brand, sort, dietary, page, maxPrice, storeId, searchParams.get('trending'), searchParams.get('bestseller')],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (category) p.set('category', category);
      if (brand) p.set('brand', brand);
      if (sort) p.set('sort', sort);
      if (dietary) p.set('dietary', dietary);
      if (searchParams.get('trending')) p.set('trending', 'true');
      if (searchParams.get('bestseller')) p.set('bestseller', 'true');
      if (maxPrice) p.set('maxPrice', String(Number(maxPrice) * 100));
      if (storeId) p.set('storeId', storeId);
      p.set('page', String(page));
      p.set('limit', '20');
      return api.get<any[]>(`/products?${p.toString()}`);
    },
  });

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  }

  const activeFilterCount = [category, brand, dietary, searchParams.get('maxPrice')].filter(Boolean).length;

  return (
    <div className="max-w-7xl mx-auto px-4 pt-5 lg:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
      {/* Mobile Filter Toggle Button */}
      <div className="lg:hidden flex items-center justify-between gap-2">
        <Button size="sm" variant="outline" onClick={() => setFiltersOpen((v) => !v)}>
          <SlidersHorizontal className="w-4 h-4" /> Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
        </Button>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={() => { setSearchParams({}); setFiltersOpen(false); }}
            className="text-xs font-bold text-red-600 cursor-pointer"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Sidebar Filters */}
      <aside className={`lg:col-span-3 space-y-5 ${filtersOpen ? 'block' : 'hidden lg:block'}`}>
        <div className="bg-white rounded-2xl border border-[#123C2A]/8 p-4 space-y-4 sticky top-[126px]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#123C2A] flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4" /> Filters
            </h3>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="text-xs font-semibold text-[#778078] hover:text-red-600 cursor-pointer flex items-center gap-0.5"
            >
              <X className="w-3.5 h-3.5" /> Reset
            </button>
          </div>

          <div>
            <div className="text-xs font-bold text-[#18251C] mb-2">Categories</div>
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              <button
                type="button"
                onClick={() => updateParam('category', '')}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  !category ? 'bg-[#123C2A] text-[#A8E64C]' : 'hover:bg-[#F4F6F1] text-[#556058]'
                }`}
              >
                All Categories
              </button>
              {(categories || []).map((c: any) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => updateParam('category', c.slug)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                    category === c.slug ? 'bg-[#123C2A] text-[#A8E64C]' : 'hover:bg-[#F4F6F1] text-[#556058]'
                  }`}
                >
                  <span>{c.icon}</span>
                  <span className="truncate">{c.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#18251C] mb-2">Brand</div>
            <select
              value={brand}
              onChange={(e) => updateParam('brand', e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#123C2A]/15 text-xs bg-white"
            >
              <option value="">All Brands</option>
              {(brands || []).map((b: any) => (
                <option key={b._id} value={b.slug}>{b.name}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs font-bold text-[#18251C] mb-2">Dietary</div>
            <div className="flex flex-wrap gap-1.5">
              {['veg', 'vegan', 'high-protein', 'gluten-free'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => updateParam('dietary', dietary === tag ? '' : tag)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize cursor-pointer ${
                    dietary === tag ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#18251C] mb-2">Max Price (₹)</div>
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="e.g. 200"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="flex-1 h-9 px-3 rounded-xl border border-[#123C2A]/15 text-xs"
              />
              <Button size="xs" onClick={() => updateParam('maxPrice', maxPrice)}>Go</Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Grid */}
      <div className="lg:col-span-9 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-[#123C2A]/8 px-4 py-3">
          <div>
            <h1 className="text-lg font-extrabold text-[#18251C]">
              {q ? `Results for "${q}"` : category ? categories?.find((c: any) => c.slug === category)?.name || 'Catalogue' : 'All Groceries & Essentials'}
            </h1>
            <p className="text-xs text-[#778078]">{data?.meta?.total ?? 0} live products in stock</p>
          </div>
          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#123C2A]/15 text-xs font-semibold bg-[#F4F6F1]"
          >
            <option value="">Sort: Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64" />)}
          </div>
        ) : !data?.data?.length ? (
          <EmptyState
            title="No matching products found"
            description="Try removing a filter or searching with another keyword."
            action={<Button onClick={() => setSearchParams({})}>Clear all filters</Button>}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {data.data.map((p: any) => <ProductCard key={p._id} product={p} />)}
            </div>

            {data.meta && data.meta.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => updateParam('page', String(page - 1))}>
                  Previous
                </Button>
                <span className="text-xs font-bold text-[#123C2A] px-3">
                  Page {page} of {data.meta.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.meta.totalPages}
                  onClick={() => updateParam('page', String(page + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { ArrowLeft, Check, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button, EmptyState, Skeleton } from '@grocdash/ui';
import { api } from '../lib/api';
import type { RootState } from '../store';
import { ProductCard } from '../components/ProductCard';

function FilterSelect({
  value,
  options,
  placeholder,
  onChange,
  fullWidth = false,
  align = 'left',
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  placeholder: string;
  onChange: (val: string) => void;
  fullWidth?: boolean;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeLabel = options.find((o) => o.value === value)?.label || placeholder;

  return (
    <div ref={ref} className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          fullWidth
            ? 'w-full bg-white border-[#123C2A]/15 text-[#18251C]'
            : 'bg-[#F4F6F1] border-[#123C2A]/15 text-[#18251C] hover:border-[#123C2A]/35 min-w-[148px]'
        } ${open ? 'ring-2 ring-[#A8E64C] border-[#123C2A]' : ''}`}
      >
        <span className="truncate">{activeLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-[#556058] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          className={`absolute top-10 z-30 bg-white rounded-2xl border border-[#123C2A]/12 shadow-xl py-1.5 max-h-60 overflow-y-auto ${
            fullWidth ? 'left-0 right-0' : align === 'right' ? 'right-0 min-w-[190px]' : 'left-0 min-w-[190px]'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active ? 'bg-[#123C2A] text-[#A8E64C] font-bold' : 'text-[#18251C] hover:bg-[#F4F6F1] font-medium'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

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
  const [catSearchOpen, setCatSearchOpen] = useState(false);
  const [catQuery, setCatQuery] = useState(category ? q : '');

  useEffect(() => {
    setMaxPrice(searchParams.get('maxPrice') || '');
  }, [searchParams]);

  // Keep Category Search strictly separate from Global Search:
  // When navigating between categories or arriving from top Global Search, keep the in-category box closed.
  useEffect(() => {
    if (!category) {
      setCatSearchOpen(false);
      setCatQuery('');
    } else {
      setCatQuery(q);
    }
  }, [category, q]);

  // Debounce ONLY in-category search (never fires for global top-bar search!)
  useEffect(() => {
    if (!category || !catSearchOpen) return;
    const t = setTimeout(() => {
      const trimmed = catQuery.trim();
      if (trimmed !== q) {
        const next = new URLSearchParams(searchParams);
        if (trimmed) next.set('q', trimmed);
        else next.delete('q');
        next.delete('page');
        next.delete('track');
        setSearchParams(next, { replace: true });
      }
    }, 280);
    return () => clearTimeout(t);
  }, [category, catSearchOpen, catQuery, q, searchParams, setSearchParams]);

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
      if (searchParams.get('track') === '1' && !category) p.set('trackSearch', 'true');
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
  const activeCategoryObj = categories?.find((c: any) => c.slug === category);
  const isGlobalSearch = Boolean(q) && !category;
  const activeTitle = category
    ? activeCategoryObj?.name || category.replace(/-/g, ' ')
    : isGlobalSearch
      ? `Search results for "${q}"`
      : 'All Groceries & Essentials';

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 pt-4 lg:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
      {/* Mobile / Tablet Quick Category Bar (Zepto / Blinkit style) */}
      <div className="lg:hidden space-y-2.5">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-2 pb-0.5">
          <button
            type="button"
            onClick={() => updateParam('category', '')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              !category ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'
            }`}
          >
            All Categories
          </button>
          {(categories || []).map((c: any) => (
            <button
              key={c._id}
              type="button"
              onClick={() => updateParam('category', c.slug)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                category === c.slug ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'
              }`}
            >
              <span>{c.icon}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button size="sm" variant="outline" onClick={() => setFiltersOpen((v) => !v)}>
            <SlidersHorizontal className="w-4 h-4" /> Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </Button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => { setSearchParams({}); setFiltersOpen(false); setCatQuery(''); }}
              className="text-xs font-bold text-red-600 cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>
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
            <FilterSelect
              fullWidth
              value={brand}
              placeholder="All Brands"
              onChange={(val) => updateParam('brand', val)}
              options={[
                { value: '', label: 'All Brands' },
                ...(brands || []).map((b: any) => ({ value: b.slug, label: b.name })),
              ]}
            />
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
        <div className="bg-white rounded-2xl border border-[#123C2A]/8 px-3.5 sm:px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {category && (
                <button
                  type="button"
                  onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.delete('category');
                    next.delete('page');
                    setSearchParams(next);
                  }}
                  aria-label="Back to all categories"
                  className="h-9 w-9 rounded-xl bg-[#F4F6F1] hover:bg-[#A8E64C]/30 text-[#123C2A] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold text-[#18251C] truncate capitalize flex items-center gap-1.5">
                  {activeCategoryObj?.icon && <span className="text-lg">{activeCategoryObj.icon}</span>}
                  <span>{activeTitle}</span>
                </h1>
                <p className="text-[11px] sm:text-xs text-[#778078]">
                  {data?.meta?.total ?? 0} live product(s){q ? ` matching "${q}"` : ' in stock'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Category-scoped search icon ONLY inside a specific category (Global Search uses the top header bar!) */}
              {category ? (
                <button
                  type="button"
                  onClick={() => {
                    setCatSearchOpen((v) => !v);
                    if (catSearchOpen && catQuery) {
                      setCatQuery('');
                      const next = new URLSearchParams(searchParams);
                      next.delete('q');
                      next.delete('page');
                      setSearchParams(next, { replace: true });
                    }
                  }}
                  aria-label={catSearchOpen ? 'Close category search' : `Search in ${activeTitle}`}
                  className={`h-9 w-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                    catSearchOpen || q
                      ? 'bg-[#123C2A] text-[#A8E64C] border-[#123C2A]'
                      : 'bg-[#F4F6F1] text-[#123C2A] border-[#123C2A]/12 hover:bg-[#A8E64C]/25'
                  }`}
                >
                  {catSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                </button>
              ) : isGlobalSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.delete('q');
                    next.delete('track');
                    next.delete('page');
                    setSearchParams(next);
                  }}
                  className="h-9 px-3 rounded-xl border border-[#123C2A]/15 bg-[#F4F6F1] hover:bg-[#123C2A] hover:text-[#A8E64C] text-xs font-bold text-[#123C2A] transition-colors cursor-pointer"
                >
                  Clear search
                </button>
              ) : null}

              <div className="hidden sm:block">
                <FilterSelect
                  value={sort}
                  align="right"
                  placeholder="Sort: Relevance"
                  onChange={(val) => updateParam('sort', val)}
                  options={[
                    { value: '', label: 'Sort: Relevance' },
                    { value: 'price_asc', label: 'Price: Low to High' },
                    { value: 'price_desc', label: 'Price: High to Low' },
                    { value: 'rating', label: 'Highest Rated' },
                    { value: 'name', label: 'Name (A–Z)' },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Expandable Search-Inside-Category Input (shown strictly inside a category) */}
          {category && catSearchOpen && (
            <div className="flex items-center h-10 rounded-xl bg-[#F4F6F1] border border-[#123C2A]/15 px-3 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#A8E64C] focus-within:border-[#123C2A] transition-all">
              <Search className="w-4 h-4 text-[#778078] shrink-0 mr-2" />
              <input
                autoFocus
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCatQuery('');
                    setCatSearchOpen(false);
                  }
                }}
                placeholder={`Search in ${activeTitle}...`}
                aria-label={`Search in ${activeTitle}`}
                className="flex-1 bg-transparent text-xs sm:text-sm text-[#18251C] placeholder:text-[#778078] focus:outline-none min-w-0"
              />
              {catQuery && (
                <button
                  type="button"
                  onClick={() => setCatQuery('')}
                  aria-label="Clear search"
                  className="h-6 w-6 rounded-full hover:bg-[#123C2A]/10 text-[#778078] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Compact mobile sort bar (no duplicate Back link — top ← icon handles navigation) */}
          <div className="sm:hidden flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-semibold text-[#778078]">
              {activeFilterCount > 0 ? `${activeFilterCount} filter(s) active` : 'Sort products'}
            </span>
            <FilterSelect
              value={sort}
              align="right"
              placeholder="Sort: Relevance"
              onChange={(val) => updateParam('sort', val)}
              options={[
                { value: '', label: 'Sort: Relevance' },
                { value: 'price_asc', label: 'Price: Low to High' },
                { value: 'price_desc', label: 'Price: High to Low' },
                { value: 'rating', label: 'Highest Rated' },
                { value: 'name', label: 'Name (A–Z)' },
              ]}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64" />)}
          </div>
        ) : !data?.data?.length ? (
          <EmptyState
            className="py-8 sm:py-12"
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

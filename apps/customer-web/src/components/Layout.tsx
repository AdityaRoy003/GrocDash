import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Search,
  MapPin,
  ShoppingBag,
  Sparkles,
  Home,
  Grid,
  User,
  Mic,
  MicOff,
  Bell,
  Users,
  Clock,
  RefreshCw,
  Tag,
  Package,
  ChevronDown,
  X,
  Crosshair,
} from 'lucide-react';
import { GrocDashLogo, Button, Modal, Badge, Input } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import type { RootState } from '../store';
import { pushToast, removeToast, setLocation, setLocationModal } from '../store';
import { api, APP_URLS, getSocket } from '../lib/api';

function LocationModal() {
  const dispatch = useDispatch();
  const open = useSelector((s: RootState) => s.ui.locationModalOpen);
  const current = useSelector((s: RootState) => s.location);
  const [pincode, setPincode] = useState(current.pincode);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<any>(null);

  async function checkPincode(code: string, lat?: number, lng?: number) {
    setChecking(true);
    try {
      const qs = lat && lng ? `lat=${lat}&lng=${lng}&pincode=${code}` : `pincode=${code}`;
      const res = await api.get<any>(`/location/check?${qs}`);
      setResult(res.data);
      if (res.data.serviceable) {
        dispatch(
          setLocation({
            label: res.data.zoneName || `${code}, ${res.data.city || 'Bengaluru'}`,
            pincode: code,
            lat: lat ?? 12.9762,
            lng: lng ?? 77.6485,
            storeId: res.data.storeId,
            eta: res.data,
          })
        );
        dispatch(pushToast({ message: `Delivering from ${res.data.storeName}`, tone: 'success' }));
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Location check failed', tone: 'error' }));
    } finally {
      setChecking(false);
    }
  }

  function handleGps() {
    if (!navigator.geolocation) {
      dispatch(pushToast({ message: 'Geolocation not supported in this browser', tone: 'error' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => checkPincode(pincode || '560038', pos.coords.latitude, pos.coords.longitude),
      () => dispatch(pushToast({ message: 'Location permission denied. Enter pincode manually.', tone: 'info' }))
    );
  }

  return (
    <Modal open={open} onClose={() => dispatch(setLocationModal(false))} title="Choose delivery location" description="ETAs are calculated from real store prep time, distance, and rider availability.">
      <div className="space-y-4">
        <Button variant="outline" className="w-full justify-center" onClick={handleGps} loading={checking}>
          <Crosshair className="w-4 h-4 text-[#123C2A]" /> Detect my GPS location
        </Button>

        <div className="flex gap-2">
          <Input
            placeholder="Enter 6-digit pincode (e.g. 560038)"
            value={pincode}
            maxLength={6}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          />
          <Button onClick={() => checkPincode(pincode)} loading={checking} disabled={pincode.length !== 6}>
            Check
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Indiranagar', pin: '560038', lat: 12.9762, lng: 77.6485 },
            { label: 'Koramangala', pin: '560034', lat: 12.9372, lng: 77.6295 },
            { label: 'Whitefield', pin: '560066', lat: 12.9698, lng: 77.7499 },
          ].map((preset) => (
            <button
              key={preset.pin}
              type="button"
              onClick={() => {
                setPincode(preset.pin);
                checkPincode(preset.pin, preset.lat, preset.lng);
              }}
              className="px-3 py-1.5 rounded-full bg-[#F4F6F1] hover:bg-[#A8E64C]/30 text-xs font-semibold text-[#123C2A] cursor-pointer"
            >
              {preset.label} ({preset.pin})
            </button>
          ))}
        </div>

        {result && (
          <div className={`p-4 rounded-2xl border text-sm ${result.serviceable ? 'bg-[#A8E64C]/20 border-[#123C2A]/15' : 'bg-red-50 border-red-200'}`}>
            {result.serviceable ? (
              <div className="space-y-1">
                <div className="font-bold text-[#123C2A]">Serviceable! Store assigned: {result.storeName}</div>
                <div className="text-xs text-[#18251C]/80">
                  Estimated delivery: <strong>{result.estimatedMinutesMin}–{result.estimatedMinutesMax} mins</strong> ({result.distanceKm} km away • Prep {result.prepMinutes}m + Travel {result.travelMinutes}m • {result.availableRiders} riders online)
                </div>
              </div>
            ) : (
              <div className="text-red-700 font-medium">{result.reason || 'Area not serviceable yet.'}</div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function SearchBarWithAutocomplete() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<any>({ suggestions: [], trendingSearches: [], recentSearches: [] });
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await api.get<any>(`/products/suggestions?q=${encodeURIComponent(query)}`);
        setSuggestions(res.data);
      } catch {
        // ignore
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  function submitSearch(q: string) {
    setOpen(false);
    navigate(`/catalog?q=${encodeURIComponent(q)}`);
  }

  function startVoice() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      dispatch(pushToast({ message: 'Voice search is not supported on this browser', tone: 'info' }));
      return;
    }
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (evt: any) => {
      const text = evt.results?.[0]?.[0]?.transcript || '';
      setQuery(text);
      setListening(false);
      if (text) {
        dispatch(pushToast({ message: `Heard: "${text}" — review results below`, tone: 'info' }));
        submitSearch(text);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div ref={boxRef} className="relative flex-1 max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitSearch(query);
        }}
        className="flex items-center h-11 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/10 px-3 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#A8E64C] focus-within:border-[#123C2A] transition-all"
      >
        <Search className="w-4 h-4 text-[#778078] shrink-0 mr-2" />
        <input
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder='Search "milk", "atta", "paneer" or speak...'
          aria-label="Search groceries"
          className="flex-1 bg-transparent text-sm text-[#18251C] placeholder:text-[#778078] focus:outline-none min-w-0"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="h-6 w-6 rounded-full hover:bg-[#123C2A]/10 text-[#778078] flex items-center justify-center mr-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setVoiceLang((l) => (l === 'en-IN' ? 'hi-IN' : 'en-IN'))}
          title="Toggle Voice Language (English / Hindi)"
          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#123C2A]/10 text-[#123C2A] mr-1 cursor-pointer hidden sm:inline"
        >
          {voiceLang === 'en-IN' ? 'EN' : 'HI'}
        </button>
        <button
          type="button"
          onClick={startVoice}
          aria-label="Voice search"
          className={`h-8 w-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            listening ? 'bg-red-500 text-white animate-pulse' : 'text-[#123C2A] hover:bg-[#A8E64C]/30'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-12 bg-white rounded-2xl shadow-xl border border-[#123C2A]/10 p-3 z-50 max-h-96 overflow-y-auto">
          {query && suggestions.suggestions?.length > 0 ? (
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-bold text-[#778078] px-2 pb-1">Products</div>
              {suggestions.suggestions.map((item: any) => (
                <Link
                  key={item.slug}
                  to={`/products/${item.slug}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#F4F6F1] transition-colors"
                >
                  <img src={item.image} alt="" className="h-9 w-9 rounded-lg object-cover bg-[#F4F6F1]" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#18251C] truncate">{item.label}</div>
                    <div className="text-xs text-[#778078]">{item.unitLabel}</div>
                  </div>
                  <div className="text-xs font-extrabold text-[#123C2A]">{formatINR(item.sellingPricePaise)}</div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="space-y-3 p-1">
              {suggestions.recentSearches?.length > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#778078] mb-1.5">Recent</div>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.recentSearches.map((t: string) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => { setQuery(t); submitSearch(t); }}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F1] hover:bg-[#A8E64C]/30 text-xs font-medium text-[#18251C] cursor-pointer"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#778078] mb-1.5">Trending searches</div>
                <div className="flex flex-wrap gap-1.5">
                  {(suggestions.trendingSearches || ['Milk', 'Atta', 'Paneer', 'Eggs', 'Banana']).map((t: string) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => { setQuery(t); submitSearch(t); }}
                      className="px-2.5 py-1 rounded-full bg-[#A8E64C]/22 hover:bg-[#A8E64C]/45 text-xs font-semibold text-[#123C2A] cursor-pointer"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ToastEntry({ toast, onDismiss }: { toast: { id: string; message: string; tone: string }; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), 3400);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold border ${
        toast.tone === 'error'
          ? 'bg-red-600 text-white border-red-700'
          : toast.tone === 'info'
            ? 'bg-[#123C2A] text-white border-[#195038]'
            : 'bg-[#123C2A] text-[#A8E64C] border-[#A8E64C]/30'
      }`}
    >
      <span>{toast.message}</span>
      <button onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification" className="opacity-70 hover:opacity-100 cursor-pointer">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function ToastStack() {
  const dispatch = useDispatch();
  const toasts = useSelector((s: RootState) => s.ui.toasts);
  const dismiss = React.useCallback((id: string) => dispatch(removeToast(id)), [dispatch]);

  return (
    <div aria-live="polite" className="fixed bottom-36 md:bottom-6 right-4 z-[60] flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {toasts.map((toast) => (
        <ToastEntry key={toast.id} toast={toast} onDismiss={dismiss} />
      ))}
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch();
  const user = useSelector((s: RootState) => s.auth.user);
  const location = useSelector((s: RootState) => s.location);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const bounceTick = useSelector((s: RootState) => s.cart.bounceTick);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bouncing, setBouncing] = useState(false);

  useEffect(() => {
    if (bounceTick > 0) {
      setBouncing(true);
      const t = setTimeout(() => setBouncing(false), 550);
      return () => clearTimeout(t);
    }
  }, [bounceTick]);

  useEffect(() => {
    if (!user) return;
    api.get<any>('/notifications').then((r) => setUnreadCount(r.data.unreadCount || 0)).catch(() => {});
    const socket = getSocket();
    if (!socket) return;
    const onNotif = () => setUnreadCount((c) => c + 1);
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('notification:new', onNotif);
    };
  }, [user]);

  const etaText = location.eta?.serviceable
    ? `${location.eta.estimatedMinutesMin}–${location.eta.estimatedMinutesMax} mins`
    : 'Set location';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F1]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/8">
        <div className="max-w-7xl mx-auto px-4 h-[70px] flex items-center gap-3 md:gap-5">
          <Link to="/shop" className="shrink-0">
            <GrocDashLogo size="md" subtitle="Delivered Fresh" />
          </Link>

          {/* Location & ETA pill */}
          <button
            type="button"
            onClick={() => dispatch(setLocationModal(true))}
            className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#F4F6F1] hover:bg-[#A8E64C]/25 border border-[#123C2A]/10 text-left transition-colors shrink-0 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#123C2A] shrink-0" />
            <div className="leading-tight">
              <div className="text-[11px] font-extrabold text-[#123C2A] flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#399918]" /> {etaText}
              </div>
              <div className="text-[11px] text-[#778078] max-w-[140px] truncate flex items-center gap-0.5">
                {location.label} <ChevronDown className="w-3 h-3" />
              </div>
            </div>
          </button>

          {/* Search */}
          <div className="hidden md:flex flex-1 min-w-0">
            <SearchBarWithAutocomplete />
          </div>

          {/* Right actions */}
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Link
              to="/ai-shopping"
              className="hidden xl:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-2xl bg-[#A8E64C]/30 hover:bg-[#A8E64C]/55 text-[#123C2A] text-xs font-extrabold transition-colors"
            >
              <Sparkles className="w-4 h-4" /> AI Shop
            </Link>

            {user ? (
              <>
                <Link
                  to="/profile?tab=notifications"
                  className="relative h-10 w-10 rounded-2xl bg-[#F4F6F1] hover:bg-[#123C2A]/10 flex items-center justify-center text-[#123C2A]"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  to="/profile"
                  className="hidden sm:inline-flex items-center gap-2 h-10 px-3 rounded-2xl bg-[#F4F6F1] hover:bg-[#123C2A]/10 text-xs font-bold text-[#123C2A]"
                >
                  <User className="w-4 h-4" />
                  <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                </Link>
              </>
            ) : (
              <Link to="/auth">
                <Button size="sm" variant="outline">Log in</Button>
              </Link>
            )}

            <Link
              to="/cart"
              className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-2xl bg-[#123C2A] text-white hover:bg-[#195038] text-xs font-extrabold transition-transform ${
                bouncing ? 'scale-110 ring-4 ring-[#A8E64C]' : ''
              }`}
            >
              <ShoppingBag className="w-4 h-4 text-[#A8E64C]" />
              <span className="hidden sm:inline">
                {cart?.itemCount ? `${cart.itemCount} • ${formatINR(cart.grandTotalPaise)}` : 'Cart'}
              </span>
              {cart?.itemCount ? <span className="sm:hidden">{cart.itemCount}</span> : null}
            </Link>
          </div>
        </div>

        {/* Desktop Secondary Navigation Bar */}
        <nav className="hidden md:block border-t border-[#123C2A]/6 bg-white">
          <div className="max-w-7xl mx-auto px-4 h-10 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { to: '/shop', label: 'Home', icon: Home, end: true },
              { to: '/catalog', label: 'Categories', icon: Grid },
              { to: '/catalog?trending=true', label: 'Offers & Deals', icon: Tag },
              { to: '/smart-basket', label: 'Smart Basket', icon: RefreshCw },
              { to: '/ai-shopping', label: 'AI Shopping', icon: Sparkles },
              { to: '/group-cart', label: 'Group Cart', icon: Users },
              { to: '/orders', label: 'Orders', icon: Package },
              { to: '/profile', label: 'Profile', icon: User },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058] hover:bg-[#F4F6F1] hover:text-[#123C2A]'
                  }`
                }
              >
                <item.icon className="w-3.5 h-3.5" />
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Mobile Location & ETA Strip + Search Bar */}
        <div className="lg:hidden px-4 pb-2 pt-0.5 flex items-center">
          <button
            type="button"
            onClick={() => dispatch(setLocationModal(true))}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#123C2A] bg-[#F4F6F1] px-2.5 py-1 rounded-full max-w-full cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{location.label}</span>
            <span className="text-[#399918] shrink-0">• {etaText}</span>
            <ChevronDown className="w-3 h-3 shrink-0" />
          </button>
        </div>
        <div className="md:hidden px-4 pb-3">
          <SearchBarWithAutocomplete />
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 md:pb-8 overflow-x-hidden ${cart?.itemCount ? 'pb-36' : 'pb-24'}`}>{children}</main>

      {/* Footer */}
      <footer className="hidden md:block bg-[#123C2A] text-white/80 mt-10">
        <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div>
            <GrocDashLogo variant="dark" size="md" subtitle="Groceries. Essentials. Delivered." />
            <p className="text-xs text-white/65 mt-3 leading-relaxed">
              Hyperlocal grocery delivery powered by honest store-based ETAs, AI shopping intelligence, collaborative Group Carts, and optimized 3D experiences.
            </p>
          </div>
          <div>
            <h4 className="font-bold text-white mb-3 text-xs uppercase tracking-wider">Shop</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/catalog" className="hover:text-[#A8E64C]">All Categories</Link></li>
              <li><Link to="/smart-basket" className="hover:text-[#A8E64C]">Smart Basket</Link></li>
              <li><Link to="/ai-shopping" className="hover:text-[#A8E64C]">AI Shopping & Recipes</Link></li>
              <li><Link to="/group-cart" className="hover:text-[#A8E64C]">Group Cart</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-white mb-3 text-xs uppercase tracking-wider">Ecosystem Apps</h4>
            <ul className="space-y-2 text-xs">
              <li><a href={APP_URLS.store} target="_blank" rel="noreferrer" className="hover:text-[#A8E64C]">Store Partner Dashboard →</a></li>
              <li><a href={APP_URLS.delivery} target="_blank" rel="noreferrer" className="hover:text-[#A8E64C]">Delivery Partner App →</a></li>
              <li><a href={APP_URLS.admin} target="_blank" rel="noreferrer" className="hover:text-[#A8E64C]">Super Admin Console →</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-white mb-3 text-xs uppercase tracking-wider">Initial Launch</h4>
            <Badge tone="lime">Bengaluru • 3 Dark Stores</Badge>
            <p className="text-xs text-white/60 mt-2">Honest ETAs calculated from prep time, distance & rider availability.</p>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-white/50">
          © {new Date().getFullYear()} GrocDash India. Built for real hyperlocal commerce.
        </div>
      </footer>

      {/* Floating Mobile View Cart Bar */}
      {cart && cart.itemCount > 0 && (
        <div className="md:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-40">
          <Link
            to="/cart"
            className="flex items-center justify-between gap-3 bg-[#123C2A] text-white px-4 py-3 rounded-2xl shadow-xl border border-[#A8E64C]/25"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#A8E64C] text-[#123C2A] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <div className="text-xs font-extrabold">{cart.itemCount} item{cart.itemCount > 1 ? 's' : ''} in basket</div>
                <div className="text-[11px] text-[#A8E64C] font-bold">{formatINR(cart.grandTotalPaise)}</div>
              </div>
            </div>
            <span className="text-xs font-extrabold text-[#A8E64C] shrink-0">View Cart →</span>
          </Link>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#123C2A]/10 pb-safe">
        <div className="h-16 grid grid-cols-5 items-center px-1">
          {[
            { to: '/shop', label: 'Home', icon: Home, end: true },
            { to: '/catalog', label: 'Categories', icon: Grid },
            { to: '/ai-shopping', label: 'AI Shop', icon: Sparkles },
            { to: '/smart-basket', label: 'Smart', icon: RefreshCw },
            { to: user ? '/profile' : '/auth', label: 'Account', icon: User },
          ].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold py-1 ${
                  isActive ? 'text-[#123C2A]' : 'text-[#778078]'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <LocationModal />
      <ToastStack />
    </div>
  );
}

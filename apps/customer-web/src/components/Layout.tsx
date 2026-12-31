import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  CheckCheck,
  CreditCard,
  Truck,
  RotateCcw,
  BellRing,
  Megaphone,
  Info,
  ArrowLeft,
} from 'lucide-react';
import { GrocDashLogo, Button, Modal, Badge, Input } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import type { RootState } from '../store';
import { pushToast, removeToast, setCart, setLocation, setLocationModal } from '../store';
import { api, APP_URLS, getSocket } from '../lib/api';
import { AIOrbMini } from './three/AIOrb3D';
import { AIAssistantPopup } from './AIAssistantPopup';

function LocationModal() {
  const dispatch = useDispatch();
  const qc = useQueryClient();
  const open = useSelector((s: RootState) => s.ui.locationModalOpen);
  const current = useSelector((s: RootState) => s.location);
  const user = useSelector((s: RootState) => s.auth.user);
  const [pincode, setPincode] = useState(current.pincode);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<any>(current.eta || null);

  const { data: savedAddresses } = useQuery({
    queryKey: ['addresses'],
    enabled: open && Boolean(user),
    queryFn: async () => (await api.get<any[]>('/auth/addresses')).data,
  });

  async function refreshLocationDependentData(storeId?: string) {
    qc.invalidateQueries({ queryKey: ['home'] });
    qc.invalidateQueries({ queryKey: ['products'] });
    qc.invalidateQueries({ queryKey: ['combos'] });
    qc.invalidateQueries({ queryKey: ['smart-basket'] });
    if (user) {
      try {
        const cartRes = await api.get<any>(`/cart${storeId ? `?storeId=${storeId}` : ''}`);
        dispatch(setCart(cartRes.data));
      } catch {
        qc.invalidateQueries({ queryKey: ['cart'] });
      }
    }
  }

  async function checkPincode(code: string, lat?: number, lng?: number, preferredStoreId?: string, labelOverride?: string) {
    setChecking(true);
    try {
      const parts: string[] = [];
      if (code) parts.push(`pincode=${encodeURIComponent(code)}`);
      if (lat !== undefined && lng !== undefined) {
        parts.push(`lat=${lat}`, `lng=${lng}`);
      }
      if (preferredStoreId) {
        parts.push(`preferredStoreId=${encodeURIComponent(preferredStoreId)}`);
      }
      const res = await api.get<any>(`/location/check?${parts.join('&')}`);
      setResult(res.data);
      if (res.data.serviceable) {
        dispatch(
          setLocation({
            label: labelOverride || res.data.zoneName || (code ? `${code}, ${res.data.city || ''}` : res.data.city || 'Detected area').trim(),
            pincode: code || res.data.zonePincode || current.pincode,
            lat: lat ?? res.data.zoneCenter?.lat ?? current.lat ?? 12.9762,
            lng: lng ?? res.data.zoneCenter?.lng ?? current.lng ?? 77.6485,
            storeId: res.data.storeId,
            eta: res.data,
          })
        );
        await refreshLocationDependentData(res.data.storeId);
        dispatch(pushToast({ message: `Delivering from ${res.data.storeName}`, tone: 'success' }));
      } else {
        // Persist unserviceable state explicitly so UI never displays a stale delivery promise
        dispatch(
          setLocation({
            label: labelOverride || `${code} (Not serviceable)`,
            pincode: code,
            lat: lat ?? current.lat ?? 12.9762,
            lng: lng ?? current.lng ?? 77.6485,
            storeId: undefined,
            eta: { ...res.data, serviceable: false },
          })
        );
        await refreshLocationDependentData(undefined);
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
      // Send pure GPS coords without stale saved pincode so another city's GPS never matches an old pincode!
      (pos) => checkPincode('', pos.coords.latitude, pos.coords.longitude),
      () => dispatch(pushToast({ message: 'Location permission denied. Enter pincode manually.', tone: 'info' }))
    );
  }

  const eligibleStores: any[] = result?.eligibleStores || [];

  return (
    <Modal open={open} onClose={() => dispatch(setLocationModal(false))} title="Choose delivery location" description="ETAs are calculated from real store prep time, distance, and rider availability.">
      <div className="space-y-4">
        <Button variant="outline" className="w-full justify-center" onClick={handleGps} loading={checking}>
          <Crosshair className="w-4 h-4 text-[#123C2A]" /> Detect my GPS location
        </Button>

        {/* Saved Customer Addresses */}
        {savedAddresses && savedAddresses.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#778078]">Saved addresses</div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {savedAddresses.map((addr: any) => (
                <button
                  key={addr._id}
                  type="button"
                  onClick={() => {
                    setPincode(addr.pincode);
                    checkPincode(
                      addr.pincode,
                      addr.location?.lat,
                      addr.location?.lng,
                      undefined,
                      `${addr.label}: ${addr.line1.split(',')[0]}`
                    );
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl border border-[#123C2A]/10 bg-[#F4F6F1]/70 hover:bg-[#A8E64C]/20 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#123C2A] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{addr.label}</span>
                      {addr.isDefault && <Badge tone="lime">Default</Badge>}
                    </div>
                    <div className="text-[11px] text-[#556058] truncate">{addr.line1}, {addr.city} — {addr.pincode}</div>
                  </div>
                  <span className="text-[10px] font-extrabold text-[#123C2A] shrink-0">Use</span>
                </button>
              ))}
            </div>
          </div>
        )}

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
                  Estimated delivery: <strong>{result.estimatedMinutesMin}–{result.estimatedMinutesMax} mins</strong> ({Number(result.distanceKm || 0).toFixed(1)} km away • Prep {result.prepMinutes}m + Travel {result.travelMinutes}m • {result.availableRiders} riders online)
                </div>
                {result.pricing && (
                  <div className="text-[11px] text-[#123C2A]/80 font-semibold pt-0.5">
                    Delivery fee: {formatINR(result.pricing.deliveryFeePaise)} (Free above {formatINR(result.pricing.freeDeliveryThresholdPaise)})
                  </div>
                )}
              </div>
            ) : (
              <div className="text-red-700 font-medium text-xs">
                {result.reason || 'This address is currently outside our active delivery zones.'} No delivery promise is shown until a serviceable address is selected.
              </div>
            )}
          </div>
        )}

        {/* Store Selection when multiple verified stores serve the address */}
        {eligibleStores.length > 1 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#778078]">Choose serving store ({eligibleStores.length} available)</div>
            <div className="space-y-1.5">
              {eligibleStores.map((st: any) => {
                const active = current.storeId === st._id;
                return (
                  <button
                    key={st._id}
                    type="button"
                    onClick={() => checkPincode(pincode, current.lat, current.lng, st._id, current.label)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active ? 'bg-[#123C2A] text-white border-[#123C2A]' : 'bg-white border-[#123C2A]/12 hover:bg-[#F4F6F1]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">{st.name}</div>
                      <div className={`text-[11px] ${active ? 'text-white/75' : 'text-[#778078]'}`}>
                        {st.distanceKm} km • Prep {st.prepTimeMinutes}m • {st.availableRiders} riders online
                      </div>
                    </div>
                    <Badge tone={active ? 'lime' : 'green'}>
                      {st.estimatedMinutesMin}–{st.estimatedMinutesMax}m
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function SearchBarWithAutocomplete() {
  const navigate = useNavigate();
  const routeLoc = useLocation();
  const dispatch = useDispatch();
  const user = useSelector((s: RootState) => s.auth.user);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<any>({ suggestions: [], trendingSearches: [], recentSearches: [] });
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [localRecent, setLocalRecent] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('grocdash_recent_searches') || '[]'); } catch { return []; }
  });
  const boxRef = useRef<HTMLDivElement>(null);

  // Sync top global search input with URL ONLY during global search (never overwrite with category-scoped filter)
  useEffect(() => {
    if (routeLoc.pathname !== '/catalog') return;
    const sp = new URLSearchParams(routeLoc.search);
    if (!sp.get('category')) {
      setQuery(sp.get('q') || '');
    } else {
      setQuery('');
    }
  }, [routeLoc.pathname, routeLoc.search]);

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
    const clean = q.trim();
    if (clean) {
      const next = [clean, ...localRecent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      setLocalRecent(next);
      try { localStorage.setItem('grocdash_recent_searches', JSON.stringify(next)); } catch { /* ignore */ }
    }
    setOpen(false);
    navigate(clean ? `/catalog?q=${encodeURIComponent(clean)}&track=1` : '/catalog');
  }

  async function clearRecentSearches() {
    setLocalRecent([]);
    setSuggestions((prev: any) => ({ ...prev, recentSearches: [] }));
    try { localStorage.removeItem('grocdash_recent_searches'); } catch { /* ignore */ }
    if (user) {
      try { await api.delete('/products/recent-searches'); } catch { /* ignore */ }
    }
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
              {(() => {
                const merged = Array.from(new Set([...localRecent, ...(suggestions.recentSearches || [])])).slice(0, 6);
                if (!merged.length) return null;
                return (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-[#778078]">Recent</span>
                    {(localRecent.length > 0 || (suggestions.recentSearches?.length ?? 0) > 0) && (
                      <button type="button" onClick={clearRecentSearches} className="text-[10px] font-bold text-[#123C2A] hover:underline cursor-pointer">
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {merged.map((t: string) => (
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
                );
              })()}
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

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getNotifMeta(type?: string) {
  switch (type) {
    case 'ORDER':
      return { Icon: Package, bg: 'bg-[#123C2A]/10 text-[#123C2A]' };
    case 'PAYMENT':
      return { Icon: CreditCard, bg: 'bg-emerald-100 text-emerald-800' };
    case 'DELIVERY':
      return { Icon: Truck, bg: 'bg-[#A8E64C]/35 text-[#123C2A]' };
    case 'REFUND':
      return { Icon: RotateCcw, bg: 'bg-sky-100 text-sky-800' };
    case 'PRICE_DROP':
      return { Icon: BellRing, bg: 'bg-[#FFB84D]/30 text-[#7a4a00]' };
    case 'PROMO':
      return { Icon: Megaphone, bg: 'bg-purple-100 text-purple-800' };
    default:
      return { Icon: Info, bg: 'bg-[#F4F6F1] text-[#556058]' };
  }
}

function NotificationSheet({
  open,
  onClose,
  notifications,
  unreadCount,
  onMarkAllRead,
  onReadOne,
  markingRead,
}: {
  open: boolean;
  onClose: () => void;
  notifications: any[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onReadOne: (n: any) => void;
  markingRead: boolean;
}) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const shown = filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-start md:justify-end bg-[#09251A]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:w-[400px] md:mt-[76px] md:mr-4 bg-white rounded-t-[28px] md:rounded-3xl shadow-2xl border border-[#123C2A]/10 flex flex-col max-h-[82vh] md:max-h-[calc(100vh-100px)] overflow-hidden">
        {/* Drag handle (mobile) */}
        <div className="md:hidden pt-2.5 flex justify-center">
          <div className="h-1 w-10 rounded-full bg-[#123C2A]/15" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3.5 pb-3 border-b border-[#123C2A]/8 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base font-extrabold text-[#123C2A]">Updates & Alerts</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingRead}
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#A8E64C]/30 hover:bg-[#A8E64C]/55 text-[#123C2A] text-[11px] font-extrabold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {markingRead ? 'Clearing...' : 'Mark all read'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="h-8 w-8 rounded-full hover:bg-[#F4F6F1] text-[#556058] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter pills */}
        <div className="px-5 py-2.5 flex items-center gap-2 border-b border-[#123C2A]/6 shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
              filter === 'all' ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
              filter === 'unread' ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#123C2A]/6 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-2">
          {shown.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <div className="h-12 w-12 mx-auto rounded-2xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[#18251C]">
                {filter === 'unread' ? "You're all caught up!" : 'No notifications yet'}
              </div>
              <p className="text-xs text-[#778078]">
                Order updates, live delivery alerts, refunds, and price drops appear here instantly.
              </p>
            </div>
          ) : (
            shown.map((n: any) => {
              const { Icon, bg } = getNotifMeta(n.type);
              return (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => {
                    onReadOne(n);
                    onClose();
                    if (n.link) navigate(n.link);
                  }}
                  className={`w-full px-5 py-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    n.isRead ? 'bg-white hover:bg-[#F4F6F1]/70' : 'bg-[#A8E64C]/12 hover:bg-[#A8E64C]/22'
                  }`}
                >
                  <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${bg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className={`text-xs leading-snug ${n.isRead ? 'font-bold text-[#18251C]' : 'font-extrabold text-[#123C2A]'}`}>
                        {n.title}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-medium text-[#778078] whitespace-nowrap">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                        {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#399918]" aria-label="Unread" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#556058] mt-0.5 leading-relaxed line-clamp-2">{n.message}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch();
  const qc = useQueryClient();
  const routeLoc = useLocation();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const location = useSelector((s: RootState) => s.location);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const bounceTick = useSelector((s: RootState) => s.cart.bounceTick);
  const [notifOpen, setNotifOpen] = useState(false);
  const [aiPopupOpen, setAiPopupOpen] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [bouncing, setBouncing] = useState(false);

  // Share the exact same ['notifications'] React Query key as ProfilePage so badge clears instantaneously everywhere!
  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    enabled: Boolean(user),
    staleTime: 15_000,
    queryFn: async () => (await api.get<any>('/notifications')).data,
  });

  const notifications = notifData?.notifications || [];
  const unreadCount: number = notifData?.unreadCount ?? 0;

  useEffect(() => {
    if (bounceTick > 0) {
      setBouncing(true);
      const t = setTimeout(() => setBouncing(false), 550);
      return () => clearTimeout(t);
    }
  }, [bounceTick]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;
    const onNotif = () => qc.invalidateQueries({ queryKey: ['notifications'] });
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('notification:new', onNotif);
    };
  }, [user, qc]);

  async function handleReadOne(n: any) {
    if (!n || n.isRead) return;
    // Optimistically mark this single notification read and decrease floating badge by 1
    qc.setQueryData(['notifications'], (prev: any) => {
      if (!prev) return prev;
      const list = (prev.notifications || []).map((item: any) =>
        item._id === n._id ? { ...item, isRead: true } : item
      );
      const nextUnread = list.filter((item: any) => !item.isRead).length;
      return { ...prev, notifications: list, unreadCount: nextUnread };
    });
    try {
      await api.patch(`/notifications/${n._id}/read`);
      qc.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    }
  }

  async function handleMarkAllRead() {
    setMarkingRead(true);
    // Optimistically clear floating badge & mark items read immediately
    qc.setQueryData(['notifications'], (prev: any) =>
      prev
        ? {
            ...prev,
            unreadCount: 0,
            notifications: (prev.notifications || []).map((n: any) => ({ ...n, isRead: true })),
          }
        : prev
    );
    try {
      await api.patch('/notifications/read-all');
      await qc.invalidateQueries({ queryKey: ['notifications'] });
      dispatch(pushToast({ message: 'All notifications marked as read', tone: 'info' }));
    } catch (err: any) {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
      dispatch(pushToast({ message: err.message || 'Could not mark notifications read', tone: 'error' }));
    } finally {
      setMarkingRead(false);
    }
  }

  const isCartPage = routeLoc.pathname.startsWith('/cart');
  const isFocusPage =
    isCartPage ||
    routeLoc.pathname.startsWith('/auth') ||
    routeLoc.pathname.startsWith('/reset-password') ||
    routeLoc.pathname.startsWith('/products/') ||
    routeLoc.pathname.startsWith('/orders');
  const catalogParams = routeLoc.pathname === '/catalog' ? new URLSearchParams(routeLoc.search) : null;
  const isCategoryView = Boolean(catalogParams?.get('category'));
  const hideMobileSearch =
    isCategoryView ||
    ['/profile', '/orders', '/cart', '/checkout', '/auth', '/reset-password', '/group-cart', '/products/'].some((p) =>
      routeLoc.pathname.startsWith(p)
    );
  const hideFloatingCart = isFocusPage || routeLoc.pathname.startsWith('/checkout');
  const showFloatingCart = Boolean(cart && cart.itemCount > 0 && !hideFloatingCart);

  // Show a crisp, consistent Back button on subpages that don't already render their own inline back link
  const hasOwnBackButton =
    isFocusPage ||
    routeLoc.pathname.startsWith('/checkout') ||
    (routeLoc.pathname === '/catalog' && new URLSearchParams(routeLoc.search).has('category'));
  const showGlobalBack =
    routeLoc.pathname !== '/' &&
    routeLoc.pathname !== '/shop' &&
    !hasOwnBackButton;

  function handleSmartBack() {
    const p = routeLoc.pathname;
    if (p.startsWith('/group-cart')) return navigate('/smart-basket');
    if (p.startsWith('/smart-basket') || p.startsWith('/ai-shopping') || p.startsWith('/profile') || p.startsWith('/catalog')) {
      return navigate('/shop');
    }
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) {
      navigate(-1);
    } else {
      navigate('/shop');
    }
  }

  const etaText = location.eta
    ? location.eta.serviceable
      ? `${location.eta.estimatedMinutesMin}–${location.eta.estimatedMinutesMax} mins`
      : 'Not serviceable'
    : 'Set location';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-[#F4F6F1]">
      {/* Sticky Top Header (hidden on distraction-free focus pages) */}
      {!isFocusPage && (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#123C2A]/8">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-[64px] sm:h-[70px] flex items-center gap-2 sm:gap-3 md:gap-5">
          <Link to="/shop" className="shrink-0 min-w-0">
            <GrocDashLogo size="sm" className="sm:hidden" />
            <GrocDashLogo size="md" subtitle="Everyday Essentials. Delivered Smarter." className="hidden sm:inline-flex" />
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
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className="relative h-10 w-10 rounded-2xl bg-[#F4F6F1] hover:bg-[#123C2A]/10 flex items-center justify-center text-[#123C2A] cursor-pointer"
                  aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold flex items-center justify-center shadow-sm">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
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
              { to: '/catalog?trending=true', label: 'Deals', icon: Tag },
              { to: '/ai-shopping', label: 'AI Shop', icon: Sparkles },
              { to: '/smart-basket', label: 'Smart', icon: RefreshCw },
            ].map((item) =>
              item.to === '/ai-shopping' ? (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => setAiPopupOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors text-[#556058] hover:bg-[#F4F6F1] hover:text-[#123C2A] cursor-pointer"
                >
                  <AIOrbMini size={16} active={aiPopupOpen} />
                  {item.label}
                </button>
              ) : (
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
              )
            )}
          </div>
        </nav>

        {/* Mobile Location & ETA Strip + Search Bar (hidden on utility pages for more breathing room) */}
        {!hideMobileSearch && (
          <>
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
          </>
        )}
      </header>
      )}

      {/* Main Content */}
      <main className={`flex-1 overflow-x-hidden ${isFocusPage ? 'pb-0' : `md:pb-8 ${showFloatingCart ? 'pb-36' : 'pb-24'}`}`}>
        {showGlobalBack && (
          <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-3 pb-0">
            <button
              type="button"
              onClick={handleSmartBack}
              aria-label="Go back"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 hover:bg-[#123C2A] hover:text-[#A8E64C] text-xs font-bold text-[#123C2A] shadow-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          </div>
        )}
        {children}
      </main>

      {/* Footer (hidden on distraction-free focus pages) */}
      {!isFocusPage && (
      <footer className="hidden md:block bg-[#123C2A] text-white/80 mt-10">
        <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div>
            <GrocDashLogo variant="dark" size="md" subtitle="Everyday Essentials. Delivered Smarter." />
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
      )}

      {/* Floating Mobile View Cart Bar (hidden on /cart, /checkout, /auth, /reset-password) */}
      {showFloatingCart && cart && (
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

      {/* Mobile Bottom Nav (hidden on distraction-free focus pages) */}
      {!isFocusPage && (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#123C2A]/10 pb-safe">
        <div className="h-16 grid grid-cols-5 items-center px-1">
          {[
            { to: '/shop', label: 'Home', icon: Home, end: true },
            { to: '/catalog', label: 'Categories', icon: Grid },
            { to: '/ai-shopping', label: 'AI Shop', icon: Sparkles },
            { to: '/smart-basket', label: 'Smart', icon: RefreshCw },
            { to: user ? '/profile' : '/auth', label: 'Account', icon: User },
          ].map((item) => {
            if (item.to === '/ai-shopping') {
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => setAiPopupOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold py-1 cursor-pointer"
                >
                  <span className="-mt-4 p-0.5 rounded-full bg-white shadow-md">
                    <AIOrbMini size={34} active={aiPopupOpen} />
                  </span>
                  <span className="font-extrabold text-[#123C2A]">{item.label}</span>
                </button>
              );
            }
            return (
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
              <span>{item.label}</span>
            </NavLink>
            );
          })}
        </div>
      </nav>
      )}

      <LocationModal />
      <NotificationSheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkAllRead={handleMarkAllRead}
        onReadOne={handleReadOne}
        markingRead={markingRead}
      />
      <AIAssistantPopup open={aiPopupOpen} onClose={() => setAiPopupOpen(false)} />
      <ToastStack />
    </div>
  );
}

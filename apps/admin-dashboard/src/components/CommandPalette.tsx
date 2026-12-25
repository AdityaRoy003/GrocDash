import { useEffect, useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';

interface NavEntry {
  id: string;
  label: string;
}

export function CommandPalette({
  open,
  navItems,
  onClose,
  onJump,
}: {
  open: boolean;
  navItems: NavEntry[];
  onClose: () => void;
  onJump: (tabId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Array<{ group: string; label: string; sub: string; tab: string }>>([]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setHits([]);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setHits([]);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const q = query.trim().toLowerCase();
      try {
        const [orders, users, stores, products] = await Promise.all([
          api.get<any[]>('/admin/orders').then((r) => r.data).catch(() => []),
          api.get<any[]>('/admin/users?limit=40').then((r) => r.data).catch(() => []),
          api.get<any[]>('/admin/stores').then((r) => r.data).catch(() => []),
          api.get<any[]>('/admin/products?limit=40').then((r) => r.data).catch(() => []),
        ]);
        if (!alive) return;
        const found: Array<{ group: string; label: string; sub: string; tab: string }> = [];
        orders.filter((o) => o.orderNumber?.toLowerCase().includes(q) || o.customerId?.name?.toLowerCase().includes(q)).slice(0, 3).forEach((o) =>
          found.push({ group: 'Order', label: o.orderNumber, sub: `${o.customerId?.name || 'Customer'} • ${o.status}`, tab: 'orders' })
        );
        stores.filter((s) => s.name?.toLowerCase().includes(q) || s.code?.toLowerCase().includes(q)).slice(0, 3).forEach((s) =>
          found.push({ group: 'Store', label: s.name, sub: `${s.code} • ${s.verificationStatus}`, tab: 'stores' })
        );
        users.filter((u) => u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)).slice(0, 3).forEach((u) =>
          found.push({ group: 'User', label: u.name, sub: `${u.email} • ${u.role}`, tab: 'users' })
        );
        products.filter((p) => p.name?.toLowerCase().includes(q)).slice(0, 3).forEach((p) =>
          found.push({ group: 'Product', label: p.name, sub: p.unitLabel || 'SKU', tab: 'products' })
        );
        setHits(found);
      } catch {
        // ignore
      }
    }, 180);
    return () => { alive = false; clearTimeout(t); };
  }, [open, query]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedNav = navItems.filter((n) => !q || n.label.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#09251A]/55 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#123C2A]/12 overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#123C2A]/10">
          <Search className="w-4 h-4 text-[#778078] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, order #, store, user, or product..."
            className="flex-1 text-sm text-[#18251C] focus:outline-none bg-transparent"
          />
          <kbd className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F4F6F1] text-[#556058]">ESC</kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {matchedNav.length > 0 && (
            <>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#778078] px-3 pt-2 pb-1">Modules</div>
              {matchedNav.slice(0, 8).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => { onJump(n.id); onClose(); }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-[#18251C] hover:bg-[#A8E64C]/25 cursor-pointer"
                >
                  <span>{n.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#123C2A]" />
                </button>
              ))}
            </>
          )}

          {hits.length > 0 && (
            <>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#778078] px-3 pt-3 pb-1">Live Records</div>
              {hits.map((h, i) => (
                <button
                  key={`${h.group}-${i}`}
                  type="button"
                  onClick={() => { onJump(h.tab); onClose(); }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left hover:bg-[#F4F6F1] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#123C2A] truncate">{h.label}</div>
                    <div className="text-[11px] text-[#778078] truncate">{h.sub}</div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#123C2A]/10 text-[#123C2A] shrink-0">
                    {h.group}
                  </span>
                </button>
              ))}
            </>
          )}

          {matchedNav.length === 0 && hits.length === 0 && (
            <div className="text-xs text-[#778078] text-center py-8">No matching modules or records.</div>
          )}
        </div>
      </div>
    </div>
  );
}

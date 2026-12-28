import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import {
  Home,
  Users,
  Plus,
  RefreshCw,
  Trash2,
  ClipboardList,
  ShoppingBag,
  CalendarClock,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

export function HouseholdManagerSection() {
  const qc = useQueryClient();
  const dispatch = useDispatch();
  const storeId = useSelector((s: RootState) => s.location.storeId);

  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState('1');
  const [newItemDays, setNewItemDays] = useState('7');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [listName, setListName] = useState('');
  const [listItemsText, setListItemsText] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [estimates, setEstimates] = useState<Record<string, any>>({});
  const [estimatingId, setEstimatingId] = useState<string | null>(null);

  async function checkListEstimate(listId: string) {
    setEstimatingId(listId);
    try {
      const res = await api.get<any>(`/shopping-lists/${listId}/estimate${storeId ? `?storeId=${storeId}` : ''}`);
      setEstimates((prev) => ({ ...prev, [listId]: res.data }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not estimate list', tone: 'error' }));
    } finally {
      setEstimatingId(null);
    }
  }

  const { data, isLoading } = useQuery({
    queryKey: ['household'],
    queryFn: async () => (await api.get<any>('/household')).data,
  });

  async function syncFromOrders() {
    setSyncing(true);
    try {
      const res = await api.post<any>('/household/inventory/sync-orders');
      dispatch(pushToast({ message: `Synced ${res.data.syncedCount} essential(s) from your real order history.` }));
      qc.invalidateQueries({ queryKey: ['household'] });
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setSyncing(false);
    }
  }

  async function addPantryItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemName.trim()) return;
    try {
      await api.post('/household/inventory', {
        name: newItemName.trim(),
        quantityRemaining: Number(newItemQty) || 1,
        avgConsumptionDays: Number(newItemDays) || 7,
      });
      setNewItemName('');
      qc.invalidateQueries({ queryKey: ['household'] });
      dispatch(pushToast({ message: 'Added to digital pantry (marked as User Entered).' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function inviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteName.trim()) return;
    try {
      await api.post('/household/invite', { name: inviteName.trim(), email: inviteEmail.trim() || undefined });
      setInviteName('');
      setInviteEmail('');
      qc.invalidateQueries({ queryKey: ['household'] });
      dispatch(pushToast({ message: 'Household member added!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function createList(e: React.FormEvent) {
    e.preventDefault();
    const names = listItemsText.split(/,|\n/).map((s) => s.trim()).filter(Boolean);
    if (!listName.trim() || !names.length) return;
    try {
      await api.post('/shopping-lists', {
        name: listName.trim(),
        items: names.map((n) => ({ name: n, quantity: 1 })),
        isShared: true,
      });
      setListName('');
      setListItemsText('');
      qc.invalidateQueries({ queryKey: ['household'] });
      dispatch(pushToast({ message: 'Smart shopping list created!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function convertListToCart(listId: string) {
    try {
      const res = await api.post<any>(`/shopping-lists/${listId}/to-cart`, { storeId });
      const cartRes = await api.get<any>('/cart');
      dispatch(setCart(cartRes.data));
      dispatch(
        pushToast({
          message: `Added ${res.data.addedCount} item(s) to cart${res.data.unmatched?.length ? ` (${res.data.unmatched.length} unmatched)` : ''}.`,
        })
      );
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  if (isLoading) return <Skeleton className="h-64" />;
  const household = data?.household;
  const inventory = data?.inventory || [];
  const lists = data?.lists || [];

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-4 sm:p-5 space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
                <Home className="w-4 h-4" /> {household?.name || 'My Household'}
              </h3>
              <p className="text-xs text-[#778078]">
                {household?.memberCount || 2} member(s) • User-entered quantities are never overwritten by AI estimates.
              </p>
            </div>
            <Button size="xs" variant="outline" loading={syncing} onClick={syncFromOrders}>
              <RefreshCw className="w-3.5 h-3.5" /> Sync from Orders
            </Button>
          </div>

          <form onSubmit={addPantryItem} className="grid sm:grid-cols-4 gap-2 pt-2 border-t border-[#123C2A]/8">
            <Input placeholder="Item (e.g. Milk, Atta)" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} required />
            <Input type="number" step="0.5" min="0" placeholder="Qty left" value={newItemQty} onChange={(e) => setNewItemQty(e.target.value)} />
            <Input type="number" min="1" placeholder="Days cycle" value={newItemDays} onChange={(e) => setNewItemDays(e.target.value)} />
            <Button type="submit" size="sm"><Plus className="w-3.5 h-3.5" /> Add Item</Button>
          </form>

          {inventory.length === 0 ? (
            <p className="text-xs text-[#778078] py-6 text-center">
              Your digital pantry is empty. Add items above or click <strong>Sync from Orders</strong> to estimate replenishment from past purchases.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2.5">
              {inventory.map((it: any) => {
                const daysLeft = it.estimatedDepletionAt
                  ? Math.max(0, Math.ceil((new Date(it.estimatedDepletionAt).getTime() - Date.now()) / 86_400_000))
                  : null;
                return (
                  <div key={it._id} className="p-3 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/8 flex items-start justify-between gap-2 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="font-extrabold text-[#123C2A] truncate">{it.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={it.quantitySource === 'USER_ENTERED' ? 'green' : 'amber'}>
                          {it.quantitySource === 'USER_ENTERED' ? 'User Entered' : 'AI Estimated'}
                        </Badge>
                        {daysLeft !== null && (
                          <span className={`font-bold ${daysLeft <= 2 ? 'text-red-600' : 'text-[#556058]'}`}>
                            {daysLeft === 0 ? 'Due today' : `~${daysLeft}d left`}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#778078]">
                        Qty: {it.quantityRemaining} ({it.unitLabel}) • Cycle: every {it.avgConsumptionDays}d
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.delete(`/household/inventory/${it._id}`);
                        qc.invalidateQueries({ queryKey: ['household'] });
                      }}
                      className="text-[#778078] hover:text-red-600 p-1 cursor-pointer"
                      aria-label="Remove pantry item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5 space-y-3">
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
            <Users className="w-4 h-4" /> Household Members
          </h3>
          <div className="space-y-2">
            {(household?.members || []).map((m: any, i: number) => (
              <div key={i} className="p-2.5 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#18251C]">{m.name}</div>
                  {m.email && <div className="text-[10px] text-[#778078]">{m.email}</div>}
                </div>
                <Badge tone={m.role === 'OWNER' ? 'lime' : 'neutral'}>{m.role}</Badge>
              </div>
            ))}
          </div>
          <form onSubmit={inviteMember} className="space-y-2 pt-2 border-t border-[#123C2A]/8">
            <Input placeholder="Member name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} required />
            <Input placeholder="Email (optional)" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            <Button type="submit" size="xs" variant="outline" className="w-full"><Plus className="w-3.5 h-3.5" /> Invite Member</Button>
          </form>
        </Card>
      </div>

      {/* Smart Shopping Lists */}
      <Card className="p-4 sm:p-5 space-y-4">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <ClipboardList className="w-4 h-4" /> Smart Shopping Lists
        </h3>
        <form onSubmit={createList} className="grid sm:grid-cols-3 gap-2">
          <Input placeholder="List name (e.g. Weekly Essentials)" value={listName} onChange={(e) => setListName(e.target.value)} required />
          <Input placeholder="Items (comma-separated: Milk, Bread, Eggs)" value={listItemsText} onChange={(e) => setListItemsText(e.target.value)} required />
          <Button type="submit" size="sm"><Plus className="w-3.5 h-3.5" /> Create List</Button>
        </form>
        {lists.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-3">
            {lists.map((l: any) => (
              <div key={l._id} className="p-3.5 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/8 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#123C2A]">{l.name}</span>
                  {l.shareCode && <Badge tone="lime">Share: {l.shareCode}</Badge>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(l.items || []).map((it: any, idx: number) => (
                    <span key={idx} className="px-2 py-0.5 rounded-full bg-white text-[11px] font-semibold">
                      {it.quantity}× {it.name}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="xs" onClick={() => convertListToCart(l._id)}>
                    <ShoppingBag className="w-3.5 h-3.5" /> Add to Cart
                  </Button>
                  <Button size="xs" variant="outline" loading={estimatingId === l._id} onClick={() => checkListEstimate(l._id)}>
                    Check Estimate
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    className="text-red-600"
                    onClick={async () => {
                      await api.delete(`/shopping-lists/${l._id}`);
                      qc.invalidateQueries({ queryKey: ['household'] });
                    }}
                  >
                    Delete
                  </Button>
                </div>
                {estimates[l._id] && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#123C2A]/10 space-y-1 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#123C2A]">
                        Est. Total: {formatINR(estimates[l._id].estimatedTotalPaise)}
                      </span>
                      <span className="text-[#556058]">
                        {estimates[l._id].availableCount} in stock
                        {estimates[l._id].missingCount > 0 ? ` • ${estimates[l._id].missingCount} missing` : ''}
                      </span>
                    </div>
                    {estimates[l._id].items?.some((it: any) => it.missing) && (
                      <div className="text-red-600 font-semibold">
                        Unavailable: {estimates[l._id].items.filter((it: any) => it.missing).map((it: any) => it.name).join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function SubscriptionsSection() {
  const qc = useQueryClient();
  const dispatch = useDispatch();
  const [name, setName] = useState('Morning Milk & Bread');
  const [frequency, setFrequency] = useState('WEEKLY');
  const [windowLabel, setWindowLabel] = useState('07:00 AM - 09:00 AM');
  const [consent, setConsent] = useState(false);

  const { data: subs, isLoading } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: async () => (await api.get<any[]>('/subscriptions')).data,
  });

  const { data: catalogData } = useQuery({
    queryKey: ['sub-sample-products'],
    queryFn: async () => (await api.get<any>('/products?limit=6')).data,
  });

  async function createQuickSubscription(e: React.FormEvent) {
    e.preventDefault();
    const products = catalogData?.items || catalogData || [];
    const pick = products.slice(0, 2).map((p: any) => ({
      productId: p._id,
      variantSku: p.variants?.[0]?.sku,
      quantity: 1,
    })).filter((x: any) => x.variantSku);
    if (!pick.length) {
      dispatch(pushToast({ message: 'No catalog items available yet.', tone: 'error' }));
      return;
    }
    if (!consent) {
      dispatch(pushToast({ message: 'Please check the payment & reminder consent box.', tone: 'error' }));
      return;
    }
    try {
      await api.post('/subscriptions', {
        name,
        frequency,
        preferredWindow: windowLabel,
        items: pick,
        paymentConsentConfirmed: true,
        paymentMethod: 'COD',
      });
      setConsent(false);
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      dispatch(pushToast({ message: 'Recurring essentials subscription activated!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <CalendarClock className="w-4 h-4" /> Create Recurring Essentials Subscription
        </h3>
        <form onSubmit={createQuickSubscription} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Plan Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Select
              label="Frequency"
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: 'DAILY', label: 'Daily Essentials' },
                { value: 'WEEKLY', label: 'Weekly Groceries' },
                { value: 'MONTHLY', label: 'Monthly Household' },
              ]}
            />
            <Select
              label="Delivery Window"
              value={windowLabel}
              onChange={setWindowLabel}
              options={[
                { value: '07:00 AM - 09:00 AM', label: '07:00 AM - 09:00 AM' },
                { value: '09:00 AM - 12:00 PM', label: '09:00 AM - 12:00 PM' },
                { value: '06:00 PM - 09:00 PM', label: '06:00 PM - 09:00 PM' },
              ]}
            />
          </div>
          <label className="flex items-start gap-2 cursor-pointer text-[11px] text-[#556058]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[#123C2A]" />
            <span>
              I authorize GrocDash to send pre-delivery reminders for this recurring basket (COD / confirm before charge — never auto-charged silently).
            </span>
          </label>
          <Button type="submit" size="sm">Activate Subscription</Button>
        </form>
      </Card>

      {isLoading ? (
        <Skeleton className="h-32" />
      ) : !(subs || []).length ? (
        <Card className="p-8 text-center text-xs text-[#778078]">No recurring subscriptions yet.</Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {subs!.map((s: any) => {
            const estTotal = (s.items || []).reduce((sum: number, it: any) => sum + (it.lastUnitPricePaise || 0) * (it.quantity || 1), 0);
            return (
              <Card key={s._id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-[#123C2A] text-sm">{s.name}</div>
                    <div className="text-[11px] text-[#778078]">
                      {s.frequency} • Next: {new Date(s.nextDeliveryDate).toLocaleDateString('en-IN')} • {s.preferredWindow}
                    </div>
                  </div>
                  <Badge tone={s.status === 'ACTIVE' ? 'green' : s.status === 'PAUSED' ? 'amber' : 'red'}>{s.status}</Badge>
                </div>
                <div className="text-[11px] text-[#556058]">
                  {(s.items || []).map((i: any) => `${i.quantity}× ${i.name}`).join(', ')} • Est. {formatINR(estTotal)}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {s.status === 'ACTIVE' && (
                    <>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={async () => {
                          await api.post(`/subscriptions/${s._id}/skip`);
                          qc.invalidateQueries({ queryKey: ['subscriptions'] });
                          dispatch(pushToast({ message: 'Skipped upcoming delivery.' }));
                        }}
                      >
                        <SkipForward className="w-3.5 h-3.5" /> Skip Next
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={async () => {
                          await api.patch(`/subscriptions/${s._id}`, { status: 'PAUSED' });
                          qc.invalidateQueries({ queryKey: ['subscriptions'] });
                        }}
                      >
                        <Pause className="w-3.5 h-3.5" /> Pause
                      </Button>
                    </>
                  )}
                  {s.status === 'PAUSED' && (
                    <Button
                      size="xs"
                      onClick={async () => {
                        await api.patch(`/subscriptions/${s._id}`, { status: 'ACTIVE' });
                        qc.invalidateQueries({ queryKey: ['subscriptions'] });
                      }}
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </Button>
                  )}
                  {s.status !== 'CANCELLED' && (
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-red-600"
                      onClick={async () => {
                        await api.patch(`/subscriptions/${s._id}`, { status: 'CANCELLED' });
                        qc.invalidateQueries({ queryKey: ['subscriptions'] });
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

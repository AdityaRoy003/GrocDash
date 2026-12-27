import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { Users, Copy, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api, getSocket } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

export function GroupCartPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [newName, setNewName] = useState('');
  const [newBudgetRs, setNewBudgetRs] = useState('1500');
  const [inviteCode, setInviteCode] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [productSearch, setProductSearch] = useState('');

  const { data: carts } = useQuery({
    queryKey: ['group-carts'],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<any[]>('/group-carts')).data,
  });

  const { data: searchResults } = useQuery({
    queryKey: ['gc-search', productSearch],
    enabled: productSearch.trim().length >= 2,
    queryFn: async () => (await api.get<any[]>(`/products?q=${encodeURIComponent(productSearch)}&limit=6`)).data,
  });

  const activeCart = carts?.find((c: any) => c._id === selectedId) || carts?.[0];

  useEffect(() => {
    if (!activeCart?._id) return;
    const socket = getSocket();
    if (!socket) return;
    socket.emit('join:group_cart', activeCart._id);
    const onSync = (payload: any) => {
      if (payload.groupCartId === activeCart._id) {
        qc.invalidateQueries({ queryKey: ['group-carts'] });
        dispatch(pushToast({ message: `${payload.actorName}: ${payload.action}`, tone: 'info' }));
      }
    };
    socket.on('group_cart:updated', onSync);
    return () => {
      socket.emit('leave:group_cart', activeCart._id);
      socket.off('group_cart:updated', onSync);
    };
  }, [activeCart?._id, qc, dispatch]);

  async function createCart() {
    if (!newName.trim()) return;
    try {
      const res = await api.post<any>('/group-carts', {
        name: newName,
        budgetPaise: Number(newBudgetRs) ? Number(newBudgetRs) * 100 : undefined,
      });
      await qc.invalidateQueries({ queryKey: ['group-carts'] });
      setSelectedId(res.data._id);
      setNewName('');
      dispatch(pushToast({ message: `Group cart created! Code: ${res.data.inviteCode}` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function joinCart() {
    if (!inviteCode.trim()) return;
    try {
      const res = await api.post<any>('/group-carts/join', { inviteCode: inviteCode.trim() });
      await qc.invalidateQueries({ queryKey: ['group-carts'] });
      setSelectedId(res.data._id);
      setInviteCode('');
      dispatch(pushToast({ message: `Joined "${res.data.name}"!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function addItem(product: any) {
    if (!activeCart) return;
    try {
      await api.post(`/group-carts/${activeCart._id}/items`, {
        productId: product._id,
        variantSku: product.variants[0].sku,
        quantity: 1,
      });
      qc.invalidateQueries({ queryKey: ['group-carts'] });
      setProductSearch('');
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function removeItem(sku: string) {
    if (!activeCart) return;
    await api.delete(`/group-carts/${activeCart._id}/items/${sku}`);
    qc.invalidateQueries({ queryKey: ['group-carts'] });
  }

  async function ownerCheckout() {
    if (!activeCart) return;
    try {
      const res = await api.post<any>(`/group-carts/${activeCart._id}/move-to-checkout`);
      dispatch(setCart(res.data));
      dispatch(pushToast({ message: 'Moved shared cart to basket!' }));
      navigate('/cart');
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <EmptyState
          icon={<Users className="w-8 h-8" />}
          title="Collaborative Group Cart"
          description="Shop together in real time with family or flatmates using a shared budget and invite link."
          action={<Link to="/auth"><Button size="lg">Log in to start</Button></Link>}
        />
      </div>
    );
  }

  const isOwner = activeCart && String(activeCart.ownerId) === user.id;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-4 pb-10 space-y-5 overflow-x-hidden">
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Plus className="w-4 h-4" /> Create a Shared Cart</h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input placeholder="e.g. Weekend House Party" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Input placeholder="Budget ₹" type="number" className="sm:w-32" value={newBudgetRs} onChange={(e) => setNewBudgetRs(e.target.value)} />
            <Button onClick={createCart}>Create</Button>
          </div>
        </Card>
        <Card className="p-5 space-y-3">
          <h2 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Users className="w-4 h-4" /> Join with Invite Code</h2>
          <div className="flex gap-2">
            <Input placeholder="Enter 6-char invite code" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} />
            <Button variant="secondary" onClick={joinCart}>Join</Button>
          </div>
        </Card>
      </div>

      {activeCart && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            {(carts || []).map((c: any) => (
              <button
                key={c._id}
                type="button"
                onClick={() => setSelectedId(c._id)}
                className={`w-full text-left p-4 rounded-2xl border-2 cursor-pointer ${
                  activeCart._id === c._id ? 'border-[#123C2A] bg-white' : 'border-transparent bg-white/75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{c.name}</span>
                  <Badge tone={c.status === 'OPEN' ? 'lime' : 'neutral'}>{c.status}</Badge>
                </div>
                <div className="text-xs text-[#778078] mt-1">{c.members?.length || 1} member(s) • {formatINR(c.totalPaise)}</div>
              </button>
            ))}

            <Card className="p-4 space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Member Contributions</h3>
              {(activeCart.contributions || []).map((m: any) => (
                <div key={m.userId} className="flex items-center justify-between text-xs py-1">
                  <span className="font-bold text-[#18251C]">{m.userName} {m.role === 'OWNER' && <Badge tone="green" className="ml-1">Owner</Badge>}</span>
                  <span className="font-extrabold text-[#123C2A]">{formatINR(m.totalPaise)} ({m.itemCount})</span>
                </div>
              ))}
            </Card>
          </div>

          <Card className="lg:col-span-8 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[#123C2A]">{activeCart.name}</h2>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeCart.inviteCode);
                    dispatch(pushToast({ message: `Invite code ${activeCart.inviteCode} copied!` }));
                  }}
                  className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#1f6a45] bg-[#A8E64C]/25 px-3 py-1 rounded-full cursor-pointer"
                >
                  Code: {activeCart.inviteCode} <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-right">
                <div className="text-xs text-[#778078]">Shared Total</div>
                <div className="text-2xl font-extrabold text-[#123C2A]">{formatINR(activeCart.totalPaise)}</div>
                {activeCart.budgetPaise && (
                  <div className="text-[11px] text-[#778078]">Budget: {formatINR(activeCart.budgetPaise)}</div>
                )}
              </div>
            </div>

            {activeCart.status === 'OPEN' && (
              <div className="space-y-2">
                <Input
                  placeholder="Search and add groceries to this shared cart..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
                {searchResults && searchResults.length > 0 && productSearch.length >= 2 && (
                  <div className="bg-[#F4F6F1] rounded-2xl p-2 grid sm:grid-cols-2 gap-2">
                    {searchResults.map((p: any) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => addItem(p)}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-white hover:bg-[#A8E64C]/20 text-left cursor-pointer"
                      >
                        <img src={p.images?.[0]} alt="" className="h-9 w-9 rounded-lg object-cover" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{p.name}</div>
                          <div className="text-[11px] text-[#123C2A]">{formatINR(p.sellingPricePaise)}</div>
                        </div>
                        <Plus className="w-4 h-4 text-[#123C2A]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-[#123C2A]/8">
              {activeCart.items.length === 0 ? (
                <p className="text-sm text-[#778078] py-8 text-center">No items yet. Search above to collaborate in real time!</p>
              ) : (
                activeCart.items.map((i: any, idx: number) => (
                  <div key={idx} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={i.image} alt="" className="h-11 w-11 rounded-xl object-cover bg-[#F4F6F1]" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{i.quantity}× {i.name}</div>
                        <div className="text-[11px] text-[#778078]">Added by {i.addedByName}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-extrabold text-[#123C2A]">{formatINR(i.unitPricePaise * i.quantity)}</span>
                      {activeCart.status === 'OPEN' && (isOwner || String(i.addedBy) === user.id) && (
                        <button onClick={() => removeItem(i.variantSku)} className="text-red-500 hover:text-red-700 cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {activeCart.status === 'OPEN' && isOwner && activeCart.items.length > 0 && (
              <Button size="lg" className="w-full" onClick={ownerCheckout}>
                <ShoppingBag className="w-4 h-4" /> Owner Checkout — Move to Cart <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { Award, Dna, ChefHat, Building2, Gift } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Skeleton } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast } from '../store';

export function RewardsAndDNAPanel() {
  const qc = useQueryClient();
  const dispatch = useDispatch();
  const [redeeming, setRedeeming] = useState(false);
  const [vegOnly, setVegOnly] = useState(true);
  const [mealPlan, setMealPlan] = useState<any>(null);
  const [b2bForm, setB2bForm] = useState({
    businessName: '',
    businessType: 'RESTAURANT',
    gstNumber: '',
    contactName: '',
    phone: '',
    address: '',
    city: 'Bengaluru',
    pincode: '560038',
  });

  const { data: rewards, isLoading: rLoad } = useQuery({
    queryKey: ['rewards'],
    queryFn: async () => (await api.get<any>('/rewards')).data,
  });

  const { data: dna } = useQuery({
    queryKey: ['shopping-dna'],
    queryFn: async () => (await api.get<any>('/shopping-dna')).data,
  });

  const { data: b2bAccounts } = useQuery({
    queryKey: ['b2b-mine'],
    queryFn: async () => (await api.get<any[]>('/b2b/accounts/mine')).data,
  });

  async function redeemPoints() {
    setRedeeming(true);
    try {
      const res = await api.post<any>('/rewards/redeem', { points: 100 });
      qc.invalidateQueries({ queryKey: ['rewards'] });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      dispatch(pushToast({ message: `Redeemed 100 pts → ${formatINR(res.data.creditedPaise)} added to your Wallet!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Need at least 100 pts to redeem', tone: 'error' }));
    } finally {
      setRedeeming(false);
    }
  }

  async function generateMealPlan() {
    const res = await api.post<any>('/meal-planner/weekly', { vegOnly });
    setMealPlan(res.data);
  }

  async function submitB2B(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/b2b/accounts', b2bForm);
      setB2bForm({ businessName: '', businessType: 'RESTAURANT', gstNumber: '', contactName: '', phone: '', address: '', city: 'Bengaluru', pincode: '560038' });
      qc.invalidateQueries({ queryKey: ['b2b-mine'] });
      dispatch(pushToast({ message: 'B2B account application submitted for verification!' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  if (rLoad) return <Skeleton className="h-64" />;
  const acct = rewards?.account;

  return (
    <div className="space-y-4">
      {/* Rewards Universe */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2">
              <Award className="w-4 h-4" /> GrocDash Rewards Universe
            </h3>
            <p className="text-[11px] text-[#778078]">{rewards?.earnRule}</p>
          </div>
          <Badge tone="lime">{acct?.tier || 'FRESH_START'}</Badge>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#123C2A] text-white">
          <div>
            <div className="text-[11px] text-[#A8E64C] font-bold">Available Points</div>
            <div className="text-3xl font-extrabold">{acct?.pointsBalance ?? 0}</div>
            <div className="text-[11px] text-white/70">Lifetime earned: {acct?.lifetimePoints ?? 0} pts</div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            loading={redeeming}
            disabled={(acct?.pointsBalance ?? 0) < 100}
            onClick={redeemPoints}
          >
            <Gift className="w-4 h-4" /> Redeem 100 pts → ₹10
          </Button>
        </div>
      </Card>

      {/* Personal Shopping DNA */}
      {dna && (
        <Card className="p-4 sm:p-5 space-y-3 text-xs">
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
            <Dna className="w-4 h-4" /> Personal Shopping DNA
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#F4F6F1]">Orders Analyzed: <strong>{dna.orderCount}</strong></div>
            <div className="p-3 rounded-xl bg-[#F4F6F1]">Avg Basket: <strong>{formatINR(dna.avgBasketPaise)}</strong></div>
          </div>
          {(dna.topProducts || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {dna.topProducts.map((p: any) => (
                <Badge key={p.name} tone="neutral">{p.name} ({p.count}×)</Badge>
              ))}
            </div>
          )}
          <p className="text-[10px] text-[#778078]">{dna.transparencyNote}</p>
        </Card>
      )}

      {/* AI Weekly Meal Planner */}
      <Card className="p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
            <ChefHat className="w-4 h-4" /> Weekly Meal Planner
          </h3>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="accent-[#123C2A]" /> Veg only
            </label>
            <Button size="xs" onClick={generateMealPlan}>Generate 7-Day Plan</Button>
          </div>
        </div>
        {mealPlan && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {mealPlan.plan.map((d: any) => (
              <div key={d.day} className="p-2.5 rounded-xl bg-[#F4F6F1]">
                <div className="font-extrabold text-[#123C2A]">{d.day}</div>
                <div className="font-semibold text-[#18251C] truncate">{d.recipeTitle}</div>
                <div className="text-[10px] text-[#778078]">{d.prepTimeMinutes}m • {d.ingredientsCount} ingredients</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* B2B Marketplace Onboarding */}
      <Card className="p-4 sm:p-5 space-y-3 text-xs">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2 text-sm">
          <Building2 className="w-4 h-4" /> GrocDash B2B Marketplace Account
        </h3>
        <p className="text-[11px] text-[#778078]">For restaurants, cafes, offices, hostels, hotels & retailers. Separate from consumer pricing.</p>
        {(b2bAccounts || []).map((a: any) => (
          <div key={a._id} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[#123C2A]">{a.businessName} ({a.businessType})</div>
              <div className="text-[10px] text-[#778078]">{a.gstNumber || 'No GST'} • {a.city}</div>
            </div>
            <Badge tone={a.verificationStatus === 'VERIFIED' ? 'green' : a.verificationStatus === 'REJECTED' ? 'red' : 'amber'}>
              {a.verificationStatus}
            </Badge>
          </div>
        ))}
        <form onSubmit={submitB2B} className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#123C2A]/8">
          <Input placeholder="Business Name" required value={b2bForm.businessName} onChange={(e) => setB2bForm({ ...b2bForm, businessName: e.target.value })} />
          <Select
            value={b2bForm.businessType}
            onChange={(val) => setB2bForm({ ...b2bForm, businessType: val })}
            options={[
              { value: 'RESTAURANT', label: 'Restaurant' },
              { value: 'CAFE', label: 'Cafe' },
              { value: 'OFFICE', label: 'Office' },
              { value: 'HOSTEL', label: 'Hostel' },
              { value: 'HOTEL', label: 'Hotel' },
              { value: 'RETAILER', label: 'Small Retailer' },
            ]}
          />
          <Input placeholder="Contact Name" required value={b2bForm.contactName} onChange={(e) => setB2bForm({ ...b2bForm, contactName: e.target.value })} />
          <Input placeholder="Phone" required value={b2bForm.phone} onChange={(e) => setB2bForm({ ...b2bForm, phone: e.target.value })} />
          <Input placeholder="GST Number (optional)" value={b2bForm.gstNumber} onChange={(e) => setB2bForm({ ...b2bForm, gstNumber: e.target.value })} />
          <Input placeholder="Address" required value={b2bForm.address} onChange={(e) => setB2bForm({ ...b2bForm, address: e.target.value })} />
          <Button type="submit" size="sm" className="sm:col-span-2">Apply for B2B Wholesale Access</Button>
        </form>
      </Card>
    </div>
  );
}

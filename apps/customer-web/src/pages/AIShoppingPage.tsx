import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { Sparkles, Send, ChefHat, Wallet, ShoppingBag, Mic, MicOff } from 'lucide-react';
import { Badge, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { formatINR } from '@grocdash/shared-types';
import { api } from '../lib/api';
import { pushToast, setCart, type RootState } from '../store';

export function AIShoppingPage() {
  const [params, setParams] = useSearchParams();
  const activeTab = (params.get('tab') as 'assistant' | 'budget' | 'recipes') || 'assistant';
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);

  // Chat state
  const [messages, setMessages] = useState<Array<{ role: string; content: string; suggestedProducts?: any[]; recipes?: any[]; totalEstimatedPaise?: number; provider?: string }>>([
    {
      role: 'assistant',
      content:
        'Hi! I am GrocDash AI. Tell me what you need — e.g. "I need groceries for four people for one week under Rs. 2000", "Suggest healthy breakfast items", or "What can I cook with potatoes and tomatoes?" Every suggestion comes strictly from live store stock.',
      provider: 'catalog-engine',
    },
  ]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hinglish' | 'hi' | 'en'>('hinglish');
  const [voiceResult, setVoiceResult] = useState<any>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  // Budget mode state
  const [budgetRs, setBudgetRs] = useState('1500');
  const [peopleCount, setPeopleCount] = useState('4');
  const [dietVeg, setDietVeg] = useState(true);
  const [budgetResult, setBudgetResult] = useState<any>(null);
  const [budgetLoading, setBudgetLoading] = useState(false);

  // Recipes state
  const [selectedRecipeSlug, setSelectedRecipeSlug] = useState(params.get('recipe') || '');

  const { data: recipes } = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => (await api.get<any[]>('/recipes')).data,
  });

  useEffect(() => {
    if (!selectedRecipeSlug && recipes?.[0]?.slug) setSelectedRecipeSlug(recipes[0].slug);
  }, [recipes, selectedRecipeSlug]);

  const { data: recipeMatch } = useQuery({
    queryKey: ['recipe-match', selectedRecipeSlug, storeId],
    enabled: activeTab === 'recipes' && Boolean(selectedRecipeSlug),
    queryFn: async () => (await api.get<any>(`/recipes/${selectedRecipeSlug}/match${storeId ? `?storeId=${storeId}` : ''}`)).data,
  });

  async function sendChat(text?: string) {
    const q = (text ?? input).trim();
    if (!q) return;
    if (!user) {
      dispatch(pushToast({ message: 'Please log in to chat with GrocDash AI', tone: 'info' }));
      return navigate('/auth');
    }
    setMessages((m) => [...m, { role: 'user', content: q }]);
    setInput('');
    setSending(true);
    try {
      const res = await api.post<any>('/ai/chat', { message: q, conversationId, storeId });
      setConversationId(res.data.conversationId);
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: res.data.reply,
          suggestedProducts: res.data.suggestedProducts,
          recipes: res.data.recipes,
          totalEstimatedPaise: res.data.totalEstimatedPaise,
          provider: res.data.provider,
        },
      ]);
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setSending(false);
    }
  }

  async function bulkAddToCart(items: any[]) {
    if (!user) return navigate('/auth');
    try {
      const res = await api.post<any>('/cart/bulk-add', { items, storeId });
      dispatch(setCart(res.data.cart));
      dispatch(
        pushToast({
          message: `Added ${res.data.added.length} verified item(s) to cart!${res.data.skipped.length ? ` (${res.data.skipped.length} unavailable)` : ''}`,
        })
      );
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    }
  }

  async function generateBudgetBasket() {
    setBudgetLoading(true);
    try {
      const res = await api.post<any>('/ai/smart-budget', {
        budgetPaise: Math.max(100, Number(budgetRs) || 1000) * 100,
        peopleCount: Number(peopleCount) || 2,
        days: 7,
        dietaryPreferences: dietVeg ? ['vegetarian'] : [],
        storeId,
      });
      setBudgetResult(res.data);
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setBudgetLoading(false);
    }
  }

  async function parseVoiceTranscript(text: string) {
    const clean = text.trim();
    if (!clean) return;
    setVoiceLoading(true);
    try {
      const res = await api.post<any>('/ai/voice-parse', { transcript: clean, language: voiceLang, storeId });
      setVoiceResult(res.data);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && res.data?.reply) {
        const u = new SpeechSynthesisUtterance(res.data.reply);
        u.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setVoiceLoading(false);
    }
  }

  function startVoiceInput() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return dispatch(pushToast({ message: 'Voice input unavailable in this browser — type your Hindi/Hinglish phrase instead.', tone: 'info' }));
    const rec = new SpeechRec();
    rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
    setListening(true);
    rec.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      setInput(transcript);
      setListening(false);
      if (transcript) parseVoiceTranscript(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="lime" className="mb-1"><Sparkles className="w-3 h-3" /> Grounded in Live Inventory</Badge>
          <h1 className="text-2xl font-extrabold text-[#18251C]">AI Shopping Studio</h1>
        </div>

        <div className="flex bg-white rounded-2xl p-1 border border-[#123C2A]/10">
          {[
            { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
            { id: 'budget', label: 'Smart Budget', icon: Wallet },
            { id: 'recipes', label: 'Recipe to Cart', icon: ChefHat },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setParams({ tab: t.id })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                activeTab === t.id ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058] hover:text-[#123C2A]'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: CONVERSATIONAL AI ASSISTANT */}
      {activeTab === 'assistant' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              'I need groceries for four people for one week under Rs. 2000',
              'Suggest healthy breakfast items',
              'What can I cook with potatoes and tomatoes?',
              'Create a monthly household essentials list',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendChat(prompt)}
                className="px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 hover:bg-[#A8E64C]/25 text-xs font-semibold text-[#123C2A] cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <Card className="p-4 sm:p-5 space-y-4 min-h-[460px] flex flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto max-h-[520px] pr-1">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[90%] md:max-w-[78%] rounded-2xl p-4 text-sm space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-[#123C2A] text-white'
                        : 'bg-[#F4F6F1] text-[#18251C] border border-[#123C2A]/8'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    {msg.provider && msg.role === 'assistant' && (
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#778078]">
                        Engine: {msg.provider === 'catalog-engine' ? 'Live Catalog Intelligence (Dev Adapter)' : msg.provider}
                      </div>
                    )}

                    {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-[#123C2A]/10">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {msg.suggestedProducts.map((p: any) => (
                            <div key={p.variantSku} className="flex items-center gap-2.5 bg-white rounded-xl p-2 border border-[#123C2A]/8">
                              <img src={p.image} alt="" className="h-10 w-10 rounded-lg object-cover bg-[#F4F6F1]" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold truncate">{p.name}</div>
                                <div className="text-[11px] text-[#778078]">{p.unitLabel} • {formatINR(p.unitPricePaise)}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-xs font-bold text-[#123C2A]">
                            Est. total: {formatINR(msg.totalEstimatedPaise || 0)}
                          </span>
                          <Button size="xs" onClick={() => bulkAddToCart(msg.suggestedProducts!)}>
                            <ShoppingBag className="w-3.5 h-3.5" /> Verify Stock & Add All to Cart
                          </Button>
                        </div>
                      </div>
                    )}

                    {msg.recipes && msg.recipes.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.recipes.map((r: any) => (
                          <button
                            key={r.slug}
                            type="button"
                            onClick={() => {
                              setSelectedRecipeSlug(r.slug);
                              setParams({ tab: 'recipes', recipe: r.slug });
                            }}
                            className="px-2.5 py-1 rounded-xl bg-[#FFB84D]/30 text-[#123C2A] text-xs font-bold cursor-pointer"
                          >
                            👨‍🍳 View recipe: {r.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {sending && <div className="text-xs font-semibold text-[#778078]">Checking live store inventory...</div>}
            </div>

            {voiceResult && (
              <div className="rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/15 p-3 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-bold text-[#123C2A]">{voiceResult.reply}</span>
                  <button type="button" onClick={() => setVoiceResult(null)} className="text-[11px] text-[#778078] underline cursor-pointer">Dismiss</button>
                </div>
                {(voiceResult.parsedItems || []).some((x: any) => x.selected) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#556058]">
                      {voiceResult.parsedItems.filter((x: any) => x.selected).map((x: any) => `${x.quantity}× ${x.selected.name}`).join(', ')}
                    </span>
                    <Button
                      size="xs"
                      onClick={() => {
                        const approved = voiceResult.parsedItems
                          .filter((x: any) => x.selected)
                          .map((x: any) => ({ ...x.selected, quantity: x.quantity }));
                        bulkAddToCart(approved);
                        setVoiceResult(null);
                      }}
                    >
                      Confirm & Add ({formatINR(voiceResult.totalEstimatedPaise || 0)})
                    </Button>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat();
              }}
              className="space-y-2 pt-3 border-t border-[#123C2A]/8"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1">
                  {(['hinglish', 'hi', 'en'] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setVoiceLang(lng)}
                      className={`px-2 py-0.5 rounded-full font-bold cursor-pointer ${
                        voiceLang === lng ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
                      }`}
                    >
                      {lng === 'hi' ? 'हिंदी' : lng === 'en' ? 'EN' : 'Hinglish'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={voiceLoading}
                  onClick={() => parseVoiceTranscript('Ek kilo aata, do litre doodh aur chini')}
                  className="text-[#1f6a45] font-bold hover:underline cursor-pointer truncate"
                >
                  Try voice sample →
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={voiceLang === 'hi' ? 'बोलें या लिखें (जैसे: एक किलो आटा, दो लीटर दूध)...' : 'Ask AI or tap mic (e.g. "Ek kilo aata aur doodh")...'}
                  className="flex-1 min-w-0 h-11 px-4 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/10 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
                />
                <Button type="button" variant="outline" onClick={startVoiceInput} aria-label="Voice input" className="shrink-0">
                  {listening ? <MicOff className="w-4 h-4 text-red-500 animate-pulse" /> : <Mic className="w-4 h-4" />}
                </Button>
                <Button type="submit" loading={sending} className="shrink-0">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* TAB 2: SMART BUDGET MODE */}
      {activeTab === 'budget' && (
        <div className="space-y-5">
          <Card className="p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <Input label="Total Budget (₹)" type="number" value={budgetRs} onChange={(e) => setBudgetRs(e.target.value)} />
            <Input label="Household Size" type="number" value={peopleCount} onChange={(e) => setPeopleCount(e.target.value)} />
            <label className="flex items-center gap-2 h-11 text-xs font-bold text-[#123C2A] cursor-pointer">
              <input type="checkbox" checked={dietVeg} onChange={(e) => setDietVeg(e.target.checked)} className="w-4 h-4 accent-[#123C2A]" />
              Vegetarian only
            </label>
            <Button size="md" loading={budgetLoading} onClick={generateBudgetBasket}>
              Generate Basket
            </Button>
          </Card>

          {budgetResult && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#123C2A]">
                    Smart Basket: {budgetResult.items.length} real in-stock items
                  </h3>
                  <p className="text-xs text-[#778078]">
                    Total {formatINR(budgetResult.totalPaise)} of {formatINR(budgetResult.budgetPaise)} budget ({formatINR(budgetResult.remainingPaise)} remaining)
                  </p>
                </div>
                <Button onClick={() => bulkAddToCart(budgetResult.items)}>
                  <ShoppingBag className="w-4 h-4" /> Add All to Cart
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {budgetResult.items.map((item: any) => (
                  <div key={item.variantSku} className="flex items-center gap-3 p-3 rounded-2xl bg-[#F4F6F1]">
                    <img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover bg-white" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{item.name}</div>
                      <div className="text-[11px] text-[#778078]">{item.unitLabel}</div>
                      <div className="text-xs font-extrabold text-[#123C2A]">{formatINR(item.unitPricePaise)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: RECIPE TO CART */}
      {activeTab === 'recipes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            {(recipes || []).map((r: any) => (
              <button
                key={r._id}
                type="button"
                onClick={() => setSelectedRecipeSlug(r.slug)}
                className={`w-full text-left p-3.5 rounded-2xl border-2 flex items-center gap-3 transition-all cursor-pointer ${
                  selectedRecipeSlug === r.slug ? 'border-[#123C2A] bg-white shadow-sm' : 'border-transparent bg-white/80 hover:bg-white'
                }`}
              >
                <img src={r.image} alt="" className="h-14 w-14 rounded-xl object-cover bg-[#F4F6F1] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#18251C] truncate">{r.title}</div>
                  <div className="text-xs text-[#778078]">{r.prepTimeMinutes} mins • {r.servings} servings</div>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8">
            {recipeMatch && (
              <Card className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Badge tone="lime">{recipeMatch.recipe.dietaryTag}</Badge>
                    <h2 className="text-2xl font-extrabold text-[#123C2A] mt-1">{recipeMatch.recipe.title}</h2>
                    <p className="text-xs text-[#556058] mt-1">{recipeMatch.recipe.description}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#778078]">Est. Ingredient Total</div>
                    <div className="text-xl font-extrabold text-[#123C2A]">{formatINR(recipeMatch.estimatedTotalPaise)}</div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Matched Store Products</h3>
                  {recipeMatch.matched.map((m: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F4F6F1]">
                      <div className="flex items-center gap-3 min-w-0">
                        {m.selectedProduct?.image && (
                          <img src={m.selectedProduct.image} alt="" className="h-11 w-11 rounded-xl object-cover bg-white" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#18251C] truncate">
                            {m.ingredient.name} <span className="font-normal text-[#778078]">({m.ingredient.quantityLabel})</span>
                          </div>
                          {m.selectedProduct ? (
                            <div className="text-[11px] text-[#1f6a45] truncate">
                              Matched: {m.selectedProduct.name} • {formatINR(m.selectedProduct.sellingPricePaise)}
                            </div>
                          ) : (
                            <div className="text-[11px] text-red-600">No stock match</div>
                          )}
                        </div>
                      </div>
                      <Badge tone={m.selectedProduct?.inStock ? 'green' : 'red'}>
                        {m.selectedProduct?.inStock ? 'In Stock' : 'Out'}
                      </Badge>
                    </div>
                  ))}
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    bulkAddToCart(
                      recipeMatch.matched
                        .filter((m: any) => m.selectedProduct?.inStock)
                        .map((m: any) => ({ ...m.selectedProduct, quantity: 1 }))
                    )
                  }
                >
                  <ShoppingBag className="w-4 h-4" /> Add All Available Ingredients to Cart
                </Button>

                {recipeMatch.recipe.steps?.length > 0 && (
                  <div className="pt-3 border-t border-[#123C2A]/10 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Quick Steps</h3>
                    <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#556058]">
                      {recipeMatch.recipe.steps.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ol>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}

      <StatusBanner tone="green">
        Safety guard active: GrocDash AI can only suggest real products retrieved from MongoDB and cannot directly modify orders, payments, or inventory.
        <Link to="/cart" className="underline font-bold ml-auto">Go to Cart →</Link>
      </StatusBanner>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { X, Maximize2, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import {
  appendAIMessage,
  pushToast,
  resetAIChat,
  setAIConversationId,
  setCart,
  type RootState,
} from '../store';
import { AIOrbMini } from './three/AIOrb3D';
import { AIProductCarousel, type AIProductItem } from './ai/AIProductCard';
import { AIBasketBar } from './ai/AIBasketBar';
import { AIVoiceControls } from './ai/AIVoicePanel';

export function AIAssistantPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s: RootState) => s.auth.user);
  const storeId = useSelector((s: RootState) => s.location.storeId);
  const cart = useSelector((s: RootState) => s.cart.summary);
  const { messages, conversationId } = useSelector((s: RootState) => s.ai);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hinglish' | 'hi' | 'en'>('hinglish');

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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  if (!open) return null;

  async function sendChat(text?: string) {
    const q = (text ?? input).trim();
    if (!q) return;
    dispatch(appendAIMessage({ role: 'user', content: q }));
    setInput('');
    setSending(true);

    const lower = q.toLowerCase();
    // Conversational "show my basket" shortcut backed by real cart state
    if (/\b(show|view|check)\s+(my\s+)?(cart|basket)\b/.test(lower)) {
      const count = cart?.items?.length || 0;
      const totalRs = ((cart?.grandTotalPaise || 0) / 100).toFixed(2);
      dispatch(
        appendAIMessage({
          role: 'assistant',
          content: count
            ? `Your live Smart Basket has ${count} product(s) (${cart?.itemCount} total qty) worth ₹${totalRs}. Tap "View Basket" below to edit quantities or go to checkout.`
            : 'Your basket is currently empty. Ask me for groceries, breakfast items, or recipes to start adding!',
        })
      );
      setSending(false);
      return;
    }

    try {
      if (user) {
        const res = await api.post<any>('/ai/chat', { message: q, conversationId, storeId });
        dispatch(setAIConversationId(res.data.conversationId));
        dispatch(
          appendAIMessage({
            role: 'assistant',
            content: res.data.reply,
            suggestedProducts: res.data.suggestedProducts,
            recipes: res.data.recipes,
            totalEstimatedPaise: res.data.totalEstimatedPaise,
            provider: res.data.provider,
          })
        );
      } else {
        const res = await api.post<any>('/ai/voice-parse', { transcript: q, language: voiceLang, storeId });
        const matched = (res.data.parsedItems || [])
          .filter((x: any) => x.selected)
          .map((x: any) => ({ ...x.selected, quantity: x.quantity, inStock: true }));
        dispatch(
          appendAIMessage({
            role: 'assistant',
            content: res.data.reply,
            suggestedProducts: matched,
            totalEstimatedPaise: res.data.totalEstimatedPaise,
          })
        );
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'AI assistant unavailable', tone: 'error' }));
    } finally {
      setSending(false);
    }
  }

  async function findAlternatives(product: AIProductItem) {
    setSending(true);
    try {
      const res = await api.get<AIProductItem[]>(
        `/ai/alternatives/${product.productId}${storeId ? `?storeId=${storeId}` : ''}`
      );
      dispatch(
        appendAIMessage({
          role: 'assistant',
          content: res.data.length
            ? `Here are available alternatives similar to ${product.name}:`
            : `No similar in-stock alternatives found right now for ${product.name}.`,
          suggestedProducts: res.data,
        })
      );
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not load alternatives', tone: 'error' }));
    } finally {
      setSending(false);
    }
  }

  async function addAllSuggested(items: AIProductItem[]) {
    if (!user) {
      onClose();
      navigate('/auth?next=/ai-shopping');
      return;
    }
    try {
      const res = await api.post<any>('/cart/bulk-add', { items, storeId });
      dispatch(setCart(res.data.cart));
      dispatch(pushToast({ message: `Added ${res.data.added.length} verified item(s) to basket!` }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Could not add items', tone: 'error' }));
    }
  }

  const lastAssistantText = [...messages].reverse().find((m) => m.role === 'assistant')?.content;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:justify-end bg-[#09251A]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="GrocDash AI Assistant"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:w-[440px] md:mr-5 md:mb-5 h-[86vh] md:h-[660px] bg-white rounded-t-[28px] md:rounded-3xl shadow-2xl border border-[#123C2A]/12 flex flex-col overflow-hidden">
        <div className="md:hidden pt-2 flex justify-center shrink-0">
          <div className="h-1 w-10 rounded-full bg-[#123C2A]/15" />
        </div>

        {/* Popup Header */}
        <div className="px-4 py-3 border-b border-[#123C2A]/10 flex items-center justify-between gap-2 shrink-0 bg-gradient-to-r from-[#09251A] to-[#123C2A] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <AIOrbMini size={32} active={sending} />
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-extrabold truncate">GrocDash AI</div>
              <div className="text-[10px] text-[#A8E64C] font-semibold truncate">
                {sending ? 'Searching live inventory…' : 'Everyday Essentials. Delivered Smarter.'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => dispatch(resetAIChat())}
              title="New conversation"
              aria-label="New conversation"
              className="h-8 w-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/85 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <Link
              to="/ai-shopping"
              onClick={onClose}
              title="Expand to full AI Shopping Studio"
              aria-label="Expand to full AI Shopping Studio"
              className="h-8 w-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/85"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI assistant"
              className="h-8 w-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/85 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Prompts */}
        <div className="px-3.5 py-2 flex gap-1.5 overflow-x-auto no-scrollbar border-b border-[#123C2A]/6 shrink-0 bg-[#F4F6F1]/70">
          {[
            'Find milk under ₹100',
            'Healthy breakfast under ₹500',
            'Ek kilo aata aur doodh',
            'Show my basket',
          ].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendChat(chip)}
              className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-[#123C2A]/12 text-[11px] font-bold text-[#123C2A] hover:bg-[#A8E64C]/25 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Messages with Interactive Product Carousels */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F4F6F1]/50">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#123C2A] text-white'
                    : 'bg-white text-[#18251C] border border-[#123C2A]/8 shadow-sm'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>
                {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                  <AIProductCarousel
                    products={msg.suggestedProducts}
                    totalEstimatedPaise={msg.totalEstimatedPaise}
                    onAddAll={addAllSuggested}
                    onFindAlternatives={findAlternatives}
                    compact
                  />
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#778078] px-1">
              <AIOrbMini size={18} active /> Checking live store inventory…
            </div>
          )}
        </div>

        {/* Persistent Synchronized Smart Basket */}
        <AIBasketBar onNavigate={onClose} />

        {/* Composer + Multi-State Voice Controls (Mic sits right beside Send!) */}
        <div className="p-3 border-t border-[#123C2A]/10 bg-white shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <AIVoiceControls
            voiceLang={voiceLang}
            onLangChange={setVoiceLang}
            onConfirmTranscript={(text) => sendChat(text)}
            lastAssistantText={lastAssistantText}
            busy={sending}
            inputValue={input}
            onInputChange={setInput}
            onSubmit={() => sendChat()}
            inputPlaceholder={voiceLang === 'hi' ? 'लिखें या माइक दबाएं...' : 'Ask for products, budgets, or recipes...'}
          />
        </div>
      </div>
    </div>
  );
}

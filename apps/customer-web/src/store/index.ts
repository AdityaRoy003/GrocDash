import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthUser, CartSummaryDTO, EtaBreakdown } from '@grocdash/shared-types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null as AuthUser | null,
    hydrated: false,
  },
  reducers: {
    setUser(state, action: PayloadAction<AuthUser | null>) {
      state.user = action.payload;
      state.hydrated = true;
    },
    clearUser(state) {
      state.user = null;
      state.hydrated = true;
    },
  },
});

const savedLoc = (() => {
  try {
    const raw = localStorage.getItem('grocdash_location');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
})();

const locationSlice = createSlice({
  name: 'location',
  initialState: {
    label: (savedLoc?.label as string) || 'Indiranagar, Bengaluru',
    pincode: (savedLoc?.pincode as string) || '560038',
    lat: (savedLoc?.lat as number) ?? 12.9762,
    lng: (savedLoc?.lng as number) ?? 77.6485,
    storeId: (savedLoc?.storeId as string) || undefined,
    eta: (savedLoc?.eta as EtaBreakdown | null) || null,
  },
  reducers: {
    setLocation(
      state,
      action: PayloadAction<{
        label: string;
        pincode: string;
        lat: number;
        lng: number;
        storeId?: string;
        eta?: EtaBreakdown | null;
      }>
    ) {
      Object.assign(state, action.payload);
      try {
        localStorage.setItem('grocdash_location', JSON.stringify(action.payload));
      } catch {
        // ignore storage errors
      }
    },
  },
});

const cartSlice = createSlice({
  name: 'cart',
  initialState: {
    summary: null as CartSummaryDTO | null,
    drawerOpen: false,
    bounceTick: 0,
  },
  reducers: {
    setCart(state, action: PayloadAction<CartSummaryDTO | null>) {
      state.summary = action.payload;
    },
    setCartDrawer(state, action: PayloadAction<boolean>) {
      state.drawerOpen = action.payload;
    },
    triggerCartBounce(state) {
      state.bounceTick += 1;
    },
  },
});

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [] as ToastItem[],
    locationModalOpen: false,
  },
  reducers: {
    pushToast(state, action: PayloadAction<{ message: string; tone?: 'success' | 'error' | 'info' }>) {
      state.toasts.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        message: action.payload.message,
        tone: action.payload.tone || 'success',
      });
    },
    removeToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    setLocationModal(state, action: PayloadAction<boolean>) {
      state.locationModalOpen = action.payload;
    },
  },
});

export interface AIChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestedProducts?: any[];
  recipes?: any[];
  totalEstimatedPaise?: number;
  provider?: string;
}

const aiSlice = createSlice({
  name: 'ai',
  initialState: {
    conversationId: undefined as string | undefined,
    messages: [
      {
        role: 'assistant',
        content:
          'Hi! I am GrocDash AI. Tell me what you need or tap the mic to speak in English, हिंदी, or Hinglish — every suggestion comes strictly from live store stock.',
        provider: 'catalog-engine',
      },
    ] as AIChatMessage[],
  },
  reducers: {
    appendAIMessage(state, action: PayloadAction<AIChatMessage>) {
      state.messages.push(action.payload);
    },
    setAIConversationId(state, action: PayloadAction<string | undefined>) {
      state.conversationId = action.payload;
    },
    resetAIChat(state) {
      state.conversationId = undefined;
      state.messages = [
        {
          role: 'assistant',
          content:
            'New chat ready! Ask for healthy breakfast items, recipes, cheaper alternatives, or speak in English, हिंदी, or Hinglish.',
          provider: 'catalog-engine',
        },
      ];
    },
  },
});

export const { setUser, clearUser } = authSlice.actions;
export const { setLocation } = locationSlice.actions;
export const { setCart, setCartDrawer, triggerCartBounce } = cartSlice.actions;
export const { pushToast, removeToast, setLocationModal } = uiSlice.actions;
export const { appendAIMessage, setAIConversationId, resetAIChat } = aiSlice.actions;

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
    location: locationSlice.reducer,
    cart: cartSlice.reducer,
    ui: uiSlice.reducer,
    ai: aiSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

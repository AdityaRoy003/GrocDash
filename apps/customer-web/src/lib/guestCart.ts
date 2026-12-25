import type { CartSummaryDTO } from '@grocdash/shared-types';

export interface GuestCartItem {
  productId: string;
  variantSku: string;
  slug: string;
  name: string;
  unitLabel: string;
  image: string;
  unitPricePaise: number;
  mrpPaise: number;
  quantity: number;
}

const KEY = 'grocdash_guest_cart';

export function getGuestItems(): GuestCartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveGuestItems(items: GuestCartItem[]) {
  try {
    if (items.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function addGuestItem(item: Omit<GuestCartItem, 'quantity'>, delta = 1): GuestCartItem[] {
  const items = getGuestItems();
  const idx = items.findIndex((i) => i.productId === item.productId && i.variantSku === item.variantSku);
  if (idx >= 0) items[idx].quantity += delta;
  else items.push({ ...item, quantity: Math.max(1, delta) });
  saveGuestItems(items);
  return items;
}

export function setGuestItemQty(productId: string, variantSku: string, qty: number): GuestCartItem[] {
  let items = getGuestItems();
  if (qty <= 0) {
    items = items.filter((i) => !(i.productId === productId && i.variantSku === variantSku));
  } else {
    items = items.map((i) => (i.productId === productId && i.variantSku === variantSku ? { ...i, quantity: qty } : i));
  }
  saveGuestItems(items);
  return items;
}

export function clearGuestCart() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function toCartSummaryDTO(items: GuestCartItem[]): CartSummaryDTO | null {
  if (!items.length) return null;
  const freeThreshold = 39900;
  const subtotalPaise = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
  const mrpTotalPaise = items.reduce((s, i) => s + Math.max(i.mrpPaise, i.unitPricePaise) * i.quantity, 0);
  const productDiscountPaise = Math.max(0, mrpTotalPaise - subtotalPaise);
  const deliveryFeePaise = subtotalPaise >= freeThreshold ? 0 : 2500;
  const platformFeePaise = 500;
  const grandTotalPaise = subtotalPaise + deliveryFeePaise + platformFeePaise;

  return {
    items: items.map((i) => ({
      productId: i.productId,
      variantSku: i.variantSku,
      slug: i.slug,
      name: i.name,
      unitLabel: i.unitLabel,
      image: i.image,
      unitPricePaise: i.unitPricePaise,
      mrpPaise: i.mrpPaise,
      quantity: i.quantity,
      lineTotalPaise: i.unitPricePaise * i.quantity,
      inStock: true,
      availableQty: 99,
      savedForLater: false,
    })),
    savedItems: [],
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    subtotalPaise,
    mrpTotalPaise,
    productDiscountPaise,
    couponDiscountPaise: 0,
    deliveryFeePaise,
    platformFeePaise,
    taxPaise: 0,
    grandTotalPaise,
    savingsPaise: productDiscountPaise,
    freeDeliveryThresholdPaise: freeThreshold,
    amountForFreeDeliveryPaise: Math.max(0, freeThreshold - subtotalPaise),
  };
}

export const USER_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'STORE_MANAGER',
  'STORE_STAFF',
  'DELIVERY_PARTNER',
  'CUSTOMER',
  'SUPPORT_AGENT',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ORDER_STATUSES = [
  'CREATED',
  'PAYMENT_PENDING',
  'PAYMENT_CONFIRMED',
  'ACCEPTED',
  'PICKING',
  'PACKED',
  'ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'PAYMENT_FAILED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ['RAZORPAY', 'UPI', 'CARD', 'NETBANKING', 'WALLET', 'COD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const DELIVERY_STATUSES = ['OFFERED', 'ACCEPTED', 'REJECTED', 'ARRIVED_STORE', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const ADDRESS_LABELS = ['HOME', 'OFFICE', 'OTHER'] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: PaginationMeta;
  errors?: Array<{ field?: string; message: string }>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EtaBreakdown {
  storeId: string;
  storeName: string;
  distanceKm: number;
  prepMinutes: number;
  travelMinutes: number;
  bufferMinutes: number;
  riderFactorMinutes: number;
  estimatedMinutesMin: number;
  estimatedMinutesMax: number;
  availableRiders: number;
  serviceable: boolean;
  reason?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  avatarUrl?: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  storeId?: string;
  dietaryPreferences?: string[];
  defaultAddressId?: string;
  walletBalancePaise?: number;
}

export interface ProductVariantDTO {
  sku: string;
  label: string;
  weightGrams: number;
  mrpPaise: number;
  sellingPricePaise: number;
  availableQty: number;
  isDefault?: boolean;
}

export interface ProductDTO {
  _id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  category: { _id: string; name: string; slug: string; icon?: string; color?: string };
  subcategory?: string;
  brand: { _id: string; name: string; slug: string };
  images: string[];
  tags: string[];
  unitLabel: string;
  mrpPaise: number;
  sellingPricePaise: number;
  discountPercent: number;
  availableQty: number;
  inStock: boolean;
  storeId?: string;
  rating: number;
  reviewCount: number;
  isFeatured?: boolean;
  isTrending?: boolean;
  isBestseller?: boolean;
  has3DModel?: boolean;
  model3DType?: 'milk' | 'juice' | 'chips' | 'apple' | 'avocado' | 'coffee' | 'box' | 'bag';
  dietaryTags?: string[];
  nutrition?: Record<string, string>;
  variants: ProductVariantDTO[];
  shelfLifeDays?: number;
}

export interface CartItemDTO {
  productId: string;
  variantSku: string;
  name: string;
  slug: string;
  image: string;
  unitLabel: string;
  quantity: number;
  mrpPaise: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  availableQty: number;
  inStock: boolean;
  savedForLater?: boolean;
}

export interface CartSummaryDTO {
  _id?: string;
  storeId?: string;
  storeName?: string;
  items: CartItemDTO[];
  savedItems: CartItemDTO[];
  itemCount: number;
  mrpTotalPaise: number;
  subtotalPaise: number;
  productDiscountPaise: number;
  couponCode?: string;
  couponDiscountPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  savingsPaise: number;
  freeDeliveryThresholdPaise: number;
  amountForFreeDeliveryPaise: number;
  eta?: EtaBreakdown;
}

export interface OrderDTO {
  _id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  storeId: string;
  storeName?: string;
  deliveryPartnerId?: string;
  deliveryPartnerName?: string;
  deliveryPartnerPhone?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  items: Array<{
    productId: string;
    variantSku: string;
    name: string;
    unitLabel: string;
    image: string;
    quantity: number;
    mrpPaise: number;
    unitPricePaise: number;
    lineTotalPaise: number;
    picked?: boolean;
    substitutedWith?: string;
    status?: 'ACTIVE' | 'OUT_OF_STOCK' | 'SUBSTITUTED';
  }>;
  address: {
    label: AddressLabel;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
    location: GeoPoint;
  };
  pricing: {
    mrpTotalPaise: number;
    subtotalPaise: number;
    productDiscountPaise: number;
    couponDiscountPaise: number;
    deliveryFeePaise: number;
    platformFeePaise: number;
    taxPaise: number;
    grandTotalPaise: number;
  };
  couponCode?: string;
  deliveryInstructions?: string;
  scheduledSlot?: string;
  deliveryOtp?: string;
  estimatedDeliveryAt?: string;
  etaMinutes?: number;
  statusHistory: Array<{
    status: OrderStatus;
    timestamp: string;
    note?: string;
    actorRole?: UserRole;
  }>;
  cancellationReason?: string;
  refundAmountPaise?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SocketEvents {
  'order:updated': { orderId: string; orderNumber: string; status: OrderStatus; note?: string; etaMinutes?: number; timestamp: string };
  'store:new_order': { orderId: string; orderNumber: string; grandTotalPaise: number; itemCount: number; storeId: string };
  'delivery:assigned': { deliveryId: string; orderId: string; orderNumber: string; storeName: string; payoutPaise: number; distanceKm: number };
  'delivery:location': { orderId: string; deliveryId: string; location: GeoPoint; heading?: number; timestamp: string };
  'group_cart:updated': { groupCartId: string; version: number; actorName: string; action: string };
  'notification:new': { _id: string; title: string; message: string; type: string; link?: string; createdAt: string };
  'admin:metrics_tick': { ordersToday: number; gmvTodayPaise: number; activeDeliveries: number; pendingOrders: number };
  'inventory:low_stock': { storeId: string; productId: string; productName: string; availableQty: number };
}

/** Integer paise -> formatted Indian Rupee string (never floats for money arithmetic). */
export function formatINR(paise: number, showDecimals = false): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = safePaise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals || safePaise % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function calcDiscountPercent(mrpPaise: number, sellingPricePaise: number): number {
  if (!mrpPaise || mrpPaise <= sellingPricePaise) return 0;
  return Math.round(((mrpPaise - sellingPricePaise) / mrpPaise) * 100);
}

export const ORDER_ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ['PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'CANCELLED'],
  PAYMENT_PENDING: ['PAYMENT_CONFIRMED', 'PAYMENT_FAILED', 'CANCELLED'],
  PAYMENT_FAILED: ['PAYMENT_PENDING', 'CANCELLED'],
  PAYMENT_CONFIRMED: ['ACCEPTED', 'CANCELLED', 'REFUND_PENDING'],
  ACCEPTED: ['PICKING', 'CANCELLED', 'REFUND_PENDING'],
  PICKING: ['PACKED', 'CANCELLED', 'REFUND_PENDING'],
  PACKED: ['ASSIGNED', 'CANCELLED', 'REFUND_PENDING'],
  ASSIGNED: ['PICKED_UP', 'PACKED', 'CANCELLED'],
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: ['REFUND_PENDING', 'PARTIALLY_REFUNDED'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUNDED'],
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  CREATED: 'Order Created',
  PAYMENT_PENDING: 'Payment Pending',
  PAYMENT_CONFIRMED: 'Order Confirmed',
  ACCEPTED: 'Accepted by Store',
  PICKING: 'Picking Items',
  PACKED: 'Packed & Ready',
  ASSIGNED: 'Rider Assigned',
  PICKED_UP: 'Picked Up',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  PAYMENT_FAILED: 'Payment Failed',
  REFUND_PENDING: 'Refund Pending',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially Refunded',
};

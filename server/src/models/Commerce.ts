import mongoose, { Schema, type Types } from 'mongoose';
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  DELIVERY_STATUSES,
  ADDRESS_LABELS,
  SUBSTITUTION_PREFERENCES,
  USER_ROLES,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type DeliveryStatus,
  type AddressLabel,
  type SubstitutionPreference,
  type UserRole,
} from '@grocdash/shared-types';

export interface ICartItem {
  productId: Types.ObjectId;
  variantSku: string;
  quantity: number;
  savedForLater: boolean;
  addedAt: Date;
}

export interface ICart {
  userId: Types.ObjectId;
  storeId?: Types.ObjectId;
  items: ICartItem[];
  couponCode?: string;
}

const CartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    savedForLater: { type: Boolean, default: false },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const CartSchema = new Schema<ICart>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store' },
    items: { type: [CartItemSchema], default: [] },
    couponCode: String,
  },
  { timestamps: true }
);

export interface IOrderItem {
  productId: Types.ObjectId;
  variantSku: string;
  name: string;
  unitLabel: string;
  image: string;
  quantity: number;
  mrpPaise: number;
  unitPricePaise: number;
  taxPercent: number;
  lineTotalPaise: number;
  picked: boolean;
  substitutedWith?: string;
  status: 'ACTIVE' | 'OUT_OF_STOCK' | 'SUBSTITUTED';
}

export interface IOrder {
  orderNumber: string;
  customerId: Types.ObjectId;
  storeId: Types.ObjectId;
  deliveryPartnerId?: Types.ObjectId;
  idempotencyKey?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  items: IOrderItem[];
  address: {
    label: AddressLabel;
    recipientName?: string;
    phone?: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
    location: { lat: number; lng: number };
  };
  pricing: {
    mrpTotalPaise: number;
    subtotalPaise: number;
    productDiscountPaise: number;
    couponDiscountPaise: number;
    deliveryFeePaise: number;
    platformFeePaise: number;
    tipPaise?: number;
    taxPaise: number;
    grandTotalPaise: number;
    commissionPaise: number;
  };
  couponCode?: string;
  deliveryInstructions?: string;
  substitutionPreference?: SubstitutionPreference;
  scheduledSlot?: string;
  deliveryOtp: string;
  estimatedDeliveryAt?: Date;
  etaMinutes?: number;
  distanceKm?: number;
  statusHistory: Array<{
    status: OrderStatus;
    timestamp: Date;
    note?: string;
    actorId?: Types.ObjectId;
    actorRole?: UserRole;
  }>;
  cancellationReason?: string;
  refundAmountPaise: number;
  sourceGroupCartId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    name: { type: String, required: true },
    unitLabel: { type: String, required: true },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    mrpPaise: { type: Number, required: true },
    unitPricePaise: { type: Number, required: true },
    taxPercent: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, required: true },
    picked: { type: Boolean, default: false },
    substitutedWith: String,
    status: { type: String, enum: ['ACTIVE', 'OUT_OF_STOCK', 'SUBSTITUTED'], default: 'ACTIVE' },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    idempotencyKey: { type: String, sparse: true, unique: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'CREATED', index: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    items: { type: [OrderItemSchema], required: true },
    address: {
      label: { type: String, enum: ADDRESS_LABELS, default: 'HOME' },
      recipientName: String,
      phone: String,
      line1: { type: String, required: true },
      line2: String,
      landmark: String,
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
      location: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    },
    pricing: {
      mrpTotalPaise: { type: Number, required: true },
      subtotalPaise: { type: Number, required: true },
      productDiscountPaise: { type: Number, default: 0 },
      couponDiscountPaise: { type: Number, default: 0 },
      deliveryFeePaise: { type: Number, default: 0 },
      platformFeePaise: { type: Number, default: 0 },
      tipPaise: { type: Number, default: 0 },
      taxPaise: { type: Number, default: 0 },
      grandTotalPaise: { type: Number, required: true },
      commissionPaise: { type: Number, default: 0 },
    },
    couponCode: String,
    deliveryInstructions: String,
    substitutionPreference: { type: String, enum: SUBSTITUTION_PREFERENCES, default: 'SIMILAR_BRAND' },
    scheduledSlot: String,
    deliveryOtp: { type: String, required: true },
    estimatedDeliveryAt: Date,
    etaMinutes: Number,
    distanceKm: Number,
    statusHistory: [
      {
        status: { type: String, enum: ORDER_STATUSES, required: true },
        timestamp: { type: Date, default: Date.now },
        note: String,
        actorId: { type: Schema.Types.ObjectId, ref: 'User' },
        actorRole: { type: String, enum: USER_ROLES },
      },
    ],
    cancellationReason: String,
    refundAmountPaise: { type: Number, default: 0 },
    sourceGroupCartId: { type: Schema.Types.ObjectId, ref: 'GroupCart' },
  },
  { timestamps: true }
);
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ storeId: 1, status: 1, createdAt: -1 });

export interface IPayment {
  orderId: Types.ObjectId;
  customerId: Types.ObjectId;
  method: PaymentMethod;
  provider: 'RAZORPAY' | 'DEMO_GATEWAY' | 'WALLET' | 'COD';
  providerOrderId?: string;
  providerPaymentId?: string;
  amountPaise: number;
  currency: string;
  status: PaymentStatus;
  signatureVerified: boolean;
  metadata?: Record<string, unknown>;
}

const PaymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    provider: { type: String, enum: ['RAZORPAY', 'DEMO_GATEWAY', 'WALLET', 'COD'], required: true },
    providerOrderId: { type: String, index: true },
    providerPaymentId: { type: String, sparse: true, unique: true },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    signatureVerified: { type: Boolean, default: false },
    metadata: Schema.Types.Mixed,
  },
  { timestamps: true }
);

export interface IRefund {
  orderId: Types.ObjectId;
  paymentId?: Types.ObjectId;
  customerId: Types.ObjectId;
  amountPaise: number;
  reason: string;
  status: 'PENDING' | 'PROCESSED' | 'FAILED';
  providerRefundId?: string;
  processedBy?: Types.ObjectId;
}

const RefundSchema = new Schema<IRefund>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true },
    status: { type: String, enum: ['PENDING', 'PROCESSED', 'FAILED'], default: 'PENDING', index: true },
    providerRefundId: String,
    processedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export interface IDelivery {
  orderId: Types.ObjectId;
  storeId: Types.ObjectId;
  customerId: Types.ObjectId;
  deliveryPartnerId?: Types.ObjectId;
  status: DeliveryStatus;
  distanceKm: number;
  payoutPaise: number;
  incentivePaise: number;
  pickupVerifiedAt?: Date;
  deliveredAt?: Date;
  proofPhoto?: string;
  rejectedBy: Types.ObjectId[];
}

const DeliverySchema = new Schema<IDelivery>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'OFFERED', index: true },
    distanceKm: { type: Number, default: 2 },
    payoutPaise: { type: Number, default: 3500 },
    incentivePaise: { type: Number, default: 0 },
    pickupVerifiedAt: Date,
    deliveredAt: Date,
    proofPhoto: String,
    rejectedBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true }
);

export interface IDeliveryLocation {
  deliveryId: Types.ObjectId;
  orderId: Types.ObjectId;
  deliveryPartnerId: Types.ObjectId;
  location: { lat: number; lng: number };
  heading?: number;
  recordedAt: Date;
}

const DeliveryLocationSchema = new Schema<IDeliveryLocation>(
  {
    deliveryId: { type: Schema.Types.ObjectId, ref: 'Delivery', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    location: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    heading: Number,
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

export const Cart = mongoose.model<ICart>('Cart', CartSchema);
export const Order = mongoose.model<IOrder>('Order', OrderSchema);
export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);
export const Refund = mongoose.model<IRefund>('Refund', RefundSchema);
export const Delivery = mongoose.model<IDelivery>('Delivery', DeliverySchema);
export const DeliveryLocation = mongoose.model<IDeliveryLocation>('DeliveryLocation', DeliveryLocationSchema);

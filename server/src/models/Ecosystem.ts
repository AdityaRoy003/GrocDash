import mongoose, { Schema, type Types } from 'mongoose';

// ==================== MODULE 1: AI HOUSEHOLD GROCERY MANAGER ====================
export interface IHousehold {
  name: string;
  ownerId: Types.ObjectId;
  members: Array<{
    userId?: Types.ObjectId;
    name: string;
    email?: string;
    role: 'OWNER' | 'MEMBER';
    invitedAt: Date;
  }>;
  memberCount: number;
  dietaryPreferences: string[];
  preferredBrands: string[];
  favoriteCategories: string[];
  monthlyBudgetPaise?: number;
}

const HouseholdSchema = new Schema<IHousehold>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User' },
        name: { type: String, required: true, trim: true },
        email: { type: String, lowercase: true, trim: true },
        role: { type: String, enum: ['OWNER', 'MEMBER'], default: 'MEMBER' },
        invitedAt: { type: Date, default: Date.now },
      },
    ],
    memberCount: { type: Number, default: 2, min: 1, max: 30 },
    dietaryPreferences: { type: [String], default: [] },
    preferredBrands: { type: [String], default: [] },
    favoriteCategories: { type: [String], default: [] },
    monthlyBudgetPaise: { type: Number, min: 0 },
  },
  { timestamps: true }
);

export interface IHouseholdInventoryItem {
  householdId: Types.ObjectId;
  productId?: Types.ObjectId;
  variantSku?: string;
  name: string;
  category?: string;
  unitLabel: string;
  quantityRemaining: number;
  quantitySource: 'USER_ENTERED' | 'AI_ESTIMATED';
  avgConsumptionDays: number;
  lastPurchasedAt?: Date;
  estimatedDepletionAt?: Date;
  notes?: string;
}

const HouseholdInventoryItemSchema = new Schema<IHouseholdInventoryItem>(
  {
    householdId: { type: Schema.Types.ObjectId, ref: 'Household', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    variantSku: String,
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Essentials' },
    unitLabel: { type: String, default: '1 unit' },
    quantityRemaining: { type: Number, default: 0, min: 0 },
    quantitySource: { type: String, enum: ['USER_ENTERED', 'AI_ESTIMATED'], default: 'USER_ENTERED' },
    avgConsumptionDays: { type: Number, default: 7, min: 1, max: 365 },
    lastPurchasedAt: Date,
    estimatedDepletionAt: Date,
    notes: String,
  },
  { timestamps: true }
);
HouseholdInventoryItemSchema.index({ householdId: 1, name: 1 });

export interface IShoppingList {
  userId: Types.ObjectId;
  householdId?: Types.ObjectId;
  name: string;
  shareCode?: string;
  isShared: boolean;
  reminderDate?: Date;
  items: Array<{
    productId?: Types.ObjectId;
    variantSku?: string;
    name: string;
    quantity: number;
    unitLabel?: string;
    checked: boolean;
  }>;
}

const ShoppingListSchema = new Schema<IShoppingList>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    householdId: { type: Schema.Types.ObjectId, ref: 'Household', index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    shareCode: { type: String, sparse: true, unique: true },
    isShared: { type: Boolean, default: false },
    reminderDate: Date,
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product' },
        variantSku: String,
        name: { type: String, required: true, trim: true },
        quantity: { type: Number, default: 1, min: 1, max: 50 },
        unitLabel: String,
        checked: { type: Boolean, default: false },
      },
    ],
  },
  { timestamps: true }
);

// ==================== MODULE 7: RECURRING ESSENTIALS SUBSCRIPTIONS ====================
export interface IRecurringPlan {
  userId: Types.ObjectId;
  storeId?: Types.ObjectId;
  name: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  customDays?: number;
  preferredWindow: string;
  addressLabel?: string;
  items: Array<{
    productId: Types.ObjectId;
    variantSku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    lastUnitPricePaise: number;
  }>;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  nextDeliveryDate: Date;
  skippedDates: string[];
  paymentConsentConfirmed: boolean;
  paymentMethod: 'COD' | 'WALLET' | 'UPI_MANDATE_PENDING';
  lastNotifiedAt?: Date;
  lastOrderId?: Types.ObjectId;
}

const RecurringPlanSchema = new Schema<IRecurringPlan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store' },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    frequency: { type: String, enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM'], default: 'WEEKLY' },
    customDays: { type: Number, min: 1, max: 90 },
    preferredWindow: { type: String, default: '07:00 AM - 09:00 AM' },
    addressLabel: String,
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, required: true },
        name: { type: String, required: true },
        unitLabel: { type: String, default: '' },
        quantity: { type: Number, default: 1, min: 1, max: 50 },
        lastUnitPricePaise: { type: Number, default: 0, min: 0 },
      },
    ],
    status: { type: String, enum: ['ACTIVE', 'PAUSED', 'CANCELLED'], default: 'ACTIVE', index: true },
    nextDeliveryDate: { type: Date, required: true, index: true },
    skippedDates: { type: [String], default: [] },
    paymentConsentConfirmed: { type: Boolean, default: false },
    paymentMethod: { type: String, enum: ['COD', 'WALLET', 'UPI_MANDATE_PENDING'], default: 'COD' },
    lastNotifiedAt: Date,
    lastOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  },
  { timestamps: true }
);

// ==================== MODULE 5: FRESHNESS & QUALITY INTELLIGENCE ====================
export interface IQualityReport {
  reportNumber: string;
  orderId?: Types.ObjectId;
  productId?: Types.ObjectId;
  productName?: string;
  storeId?: Types.ObjectId;
  batchNumber?: string;
  reportedBy: Types.ObjectId;
  type: 'DAMAGED' | 'EXPIRED' | 'POOR_QUALITY' | 'WRONG_ITEM';
  description: string;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'REJECTED';
  resolutionNote?: string;
  resolvedBy?: Types.ObjectId;
  resolvedAt?: Date;
}

const QualityReportSchema = new Schema<IQualityReport>(
  {
    reportNumber: { type: String, required: true, unique: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    productName: String,
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', index: true },
    batchNumber: String,
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['DAMAGED', 'EXPIRED', 'POOR_QUALITY', 'WRONG_ITEM'], required: true },
    description: { type: String, required: true, maxlength: 1500 },
    status: { type: String, enum: ['OPEN', 'INVESTIGATING', 'RESOLVED', 'REJECTED'], default: 'OPEN', index: true },
    resolutionNote: String,
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

// ==================== MODULE 11: MULTI-CITY EXPANSION CONFIG ====================
export interface ICityConfig {
  city: string;
  state: string;
  isActive: boolean;
  deliveryFeePaise: number;
  minOrderPaise: number;
  freeDeliveryThresholdPaise: number;
  commissionPercent: number;
  operatingHours: { open: string; close: string };
  launchNotes?: string;
}

const CityConfigSchema = new Schema<ICityConfig>(
  {
    city: { type: String, required: true, unique: true, trim: true },
    state: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
    deliveryFeePaise: { type: Number, default: 2500, min: 0 },
    minOrderPaise: { type: Number, default: 9900, min: 0 },
    freeDeliveryThresholdPaise: { type: Number, default: 39900, min: 0 },
    commissionPercent: { type: Number, default: 8, min: 0, max: 50 },
    operatingHours: {
      open: { type: String, default: '06:00' },
      close: { type: String, default: '23:30' },
    },
    launchNotes: String,
  },
  { timestamps: true }
);

// ==================== MODULE 13: EXPERIMENTATION & A/B TESTING ====================
export interface IExperiment {
  key: string;
  name: string;
  description?: string;
  surface: 'HOME' | 'PRODUCT_CARD' | 'SEARCH' | 'COUPON' | 'CHECKOUT' | 'RECOMMENDATIONS';
  variants: Array<{ name: string; allocation: number; exposures: number; conversions: number }>;
  status: 'DRAFT' | 'RUNNING' | 'PAUSED' | 'COMPLETED';
  createdBy?: Types.ObjectId;
  startsAt?: Date;
  endsAt?: Date;
}

const ExperimentSchema = new Schema<IExperiment>(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: String,
    surface: {
      type: String,
      enum: ['HOME', 'PRODUCT_CARD', 'SEARCH', 'COUPON', 'CHECKOUT', 'RECOMMENDATIONS'],
      default: 'HOME',
    },
    variants: [
      {
        name: { type: String, required: true },
        allocation: { type: Number, required: true, min: 0, max: 100 },
        exposures: { type: Number, default: 0 },
        conversions: { type: Number, default: 0 },
      },
    ],
    status: { type: String, enum: ['DRAFT', 'RUNNING', 'PAUSED', 'COMPLETED'], default: 'DRAFT', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    startsAt: Date,
    endsAt: Date,
  },
  { timestamps: true }
);

// ==================== MODULE 8: RIDER SAFETY INCIDENTS ====================
export interface IRiderSafetyIncident {
  riderId: Types.ObjectId;
  orderId?: Types.ObjectId;
  type: 'SOS' | 'ACCIDENT' | 'BREAKDOWN' | 'OTHER';
  note: string;
  location?: { lat: number; lng: number };
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  resolutionNote?: string;
}

const RiderSafetyIncidentSchema = new Schema<IRiderSafetyIncident>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    type: { type: String, enum: ['SOS', 'ACCIDENT', 'BREAKDOWN', 'OTHER'], default: 'SOS' },
    note: { type: String, required: true, maxlength: 1000 },
    location: { lat: Number, lng: Number },
    status: { type: String, enum: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'], default: 'OPEN', index: true },
    resolutionNote: String,
  },
  { timestamps: true }
);

export const Household = mongoose.model<IHousehold>('Household', HouseholdSchema);
export const HouseholdInventoryItem = mongoose.model<IHouseholdInventoryItem>(
  'HouseholdInventoryItem',
  HouseholdInventoryItemSchema
);
export const ShoppingList = mongoose.model<IShoppingList>('ShoppingList', ShoppingListSchema);
export const RecurringPlan = mongoose.model<IRecurringPlan>('RecurringPlan', RecurringPlanSchema);
export const QualityReport = mongoose.model<IQualityReport>('QualityReport', QualityReportSchema);
export const CityConfig = mongoose.model<ICityConfig>('CityConfig', CityConfigSchema);
export const Experiment = mongoose.model<IExperiment>('Experiment', ExperimentSchema);
export const RiderSafetyIncident = mongoose.model<IRiderSafetyIncident>('RiderSafetyIncident', RiderSafetyIncidentSchema);

import mongoose, { Schema, type Types } from 'mongoose';

// ==================== LOYALTY & REWARDS UNIVERSE ====================
export interface ILoyaltyAccount {
  userId: Types.ObjectId;
  pointsBalance: number;
  lifetimePoints: number;
  tier: 'FRESH_START' | 'SILVER' | 'GOLD' | 'PLATINUM';
}

const LoyaltyAccountSchema = new Schema<ILoyaltyAccount>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    pointsBalance: { type: Number, default: 0, min: 0 },
    lifetimePoints: { type: Number, default: 0, min: 0 },
    tier: { type: String, enum: ['FRESH_START', 'SILVER', 'GOLD', 'PLATINUM'], default: 'FRESH_START' },
  },
  { timestamps: true }
);

export interface ILoyaltyTransaction {
  userId: Types.ObjectId;
  type: 'EARN' | 'REDEEM' | 'ADJUSTMENT';
  points: number;
  description: string;
  referenceId?: string;
}

const LoyaltyTransactionSchema = new Schema<ILoyaltyTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['EARN', 'REDEEM', 'ADJUSTMENT'], required: true },
    points: { type: Number, required: true },
    description: { type: String, required: true },
    referenceId: String,
  },
  { timestamps: true }
);

// ==================== MULTI-STORE STOCK TRANSFERS ====================
export interface IStockTransfer {
  transferNumber: string;
  fromStoreId: Types.ObjectId;
  toStoreId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  status: 'REQUESTED' | 'APPROVED' | 'DISPATCHED' | 'RECEIVED' | 'CANCELLED';
  items: Array<{
    productId: Types.ObjectId;
    variantSku: string;
    productName: string;
    quantity: number;
  }>;
  notes?: string;
  dispatchedAt?: Date;
  receivedAt?: Date;
}

const StockTransferSchema = new Schema<IStockTransfer>(
  {
    transferNumber: { type: String, required: true, unique: true },
    fromStoreId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    toStoreId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['REQUESTED', 'APPROVED', 'DISPATCHED', 'RECEIVED', 'CANCELLED'],
      default: 'REQUESTED',
      index: true,
    },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, required: true },
        productName: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    notes: String,
    dispatchedAt: Date,
    receivedAt: Date,
  },
  { timestamps: true }
);

// ==================== B2B MARKETPLACE ACCOUNTS ====================
export interface IBusinessAccount {
  userId: Types.ObjectId;
  businessName: string;
  businessType: 'RESTAURANT' | 'CAFE' | 'OFFICE' | 'HOSTEL' | 'HOTEL' | 'RETAILER' | 'CORPORATE';
  gstNumber?: string;
  contactName: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  monthlySpendingLimitPaise: number;
  reviewNotes?: string;
}

const BusinessAccountSchema = new Schema<IBusinessAccount>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessName: { type: String, required: true, trim: true, maxlength: 120 },
    businessType: {
      type: String,
      enum: ['RESTAURANT', 'CAFE', 'OFFICE', 'HOSTEL', 'HOTEL', 'RETAILER', 'CORPORATE'],
      default: 'RESTAURANT',
    },
    gstNumber: { type: String, trim: true, uppercase: true },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING', index: true },
    monthlySpendingLimitPaise: { type: Number, default: 5000000, min: 0 },
    reviewNotes: String,
  },
  { timestamps: true }
);

export const LoyaltyAccount = mongoose.model<ILoyaltyAccount>('LoyaltyAccount', LoyaltyAccountSchema);
export const LoyaltyTransaction = mongoose.model<ILoyaltyTransaction>('LoyaltyTransaction', LoyaltyTransactionSchema);
export const StockTransfer = mongoose.model<IStockTransfer>('StockTransfer', StockTransferSchema);
export const BusinessAccount = mongoose.model<IBusinessAccount>('BusinessAccount', BusinessAccountSchema);

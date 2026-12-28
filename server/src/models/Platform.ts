import mongoose, { Schema, type Types } from 'mongoose';
import { USER_ROLES, type UserRole } from '@grocdash/shared-types';

const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, required: true },
    discountType: { type: String, enum: ['PERCENT', 'FLAT'], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountPaise: Number,
    minOrderPaise: { type: Number, default: 0 },
    usageLimit: Number,
    usedCount: { type: Number, default: 0 },
    perUserLimit: { type: Number, default: 2 },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const WishlistSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
  },
  { timestamps: true }
);

const ReviewSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: String,
    comment: { type: String, required: true },
    isVerifiedPurchase: { type: Boolean, default: false },
  },
  { timestamps: true }
);
ReviewSchema.index({ productId: 1, userId: 1 }, { unique: true });

const SubscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    quantity: { type: Number, default: 1, min: 1 },
    intervalDays: { type: Number, required: true, min: 1, max: 90 },
    nextReminderAt: { type: Date, required: true, index: true },
    status: { type: String, enum: ['ACTIVE', 'PAUSED', 'DISMISSED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

const GroupCartSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    inviteCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store' },
    budgetPaise: Number,
    status: { type: String, enum: ['OPEN', 'CHECKED_OUT', 'CLOSED'], default: 'OPEN' },
    version: { type: Number, default: 1 },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, required: true },
        addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        addedByName: { type: String, required: true },
        assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
        assignedToName: String,
        quantity: { type: Number, required: true, min: 1 },
        unitPricePaise: { type: Number, required: true },
        name: { type: String, required: true },
        image: { type: String, default: '' },
        unitLabel: { type: String, default: '' },
      },
    ],
    activityLog: [
      {
        actorName: String,
        action: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  },
  { timestamps: true }
);

const GroupCartMemberSchema = new Schema(
  {
    groupCartId: { type: Schema.Types.ObjectId, ref: 'GroupCart', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true },
    role: { type: String, enum: ['OWNER', 'MEMBER'], default: 'MEMBER' },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
GroupCartMemberSchema.index({ groupCartId: 1, userId: 1 }, { unique: true });

const WalletSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    balancePaise: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
  },
  { timestamps: true }
);

const WalletTransactionSchema = new Schema(
  {
    walletId: { type: Schema.Types.ObjectId, ref: 'Wallet', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    category: { type: String, enum: ['TOPUP', 'ORDER_PAYMENT', 'REFUND', 'CASHBACK', 'ADJUSTMENT'], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    balanceAfterPaise: { type: Number, required: true },
    referenceId: String,
    description: { type: String, required: true },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ['ORDER', 'PAYMENT', 'DELIVERY', 'REFUND', 'LOW_STOCK', 'PRICE_DROP', 'SMART_BASKET', 'PROMO', 'SYSTEM'],
      default: 'SYSTEM',
    },
    link: String,
    isRead: { type: Boolean, default: false, index: true },
    metadata: Schema.Types.Mixed,
  },
  { timestamps: true }
);

const SupportTicketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    itemContext: {
      productId: { type: Schema.Types.ObjectId, ref: 'Product' },
      variantSku: { type: String },
      name: { type: String },
      unitLabel: { type: String },
      quantity: { type: Number },
      lineTotalPaise: { type: Number },
    },
    subject: { type: String, required: true },
    category: { type: String, enum: ['ORDER', 'PAYMENT', 'DELIVERY', 'REFUND', 'PRODUCT', 'ACCOUNT', 'OTHER'], default: 'OTHER' },
    attachments: { type: [String], default: [] },
    status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'], default: 'OPEN', index: true },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    messages: [
      {
        senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        senderRole: { type: String, enum: USER_ROLES, required: true },
        senderName: { type: String, required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

const AIConversationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: 'New Shopping Chat' },
    messages: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true },
        suggestedProducts: [
          {
            productId: { type: Schema.Types.ObjectId, ref: 'Product' },
            variantSku: String,
            name: String,
            quantity: Number,
            unitPricePaise: Number,
            image: String,
            unitLabel: String,
          },
        ],
        recipes: [Schema.Types.Mixed],
        totalEstimatedPaise: Number,
        provider: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

const AIRecommendationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    reason: { type: String, required: true },
    estimatedIntervalDays: Number,
    predictedNextDate: Date,
    status: { type: String, enum: ['PENDING', 'APPROVED', 'DISMISSED'], default: 'PENDING' },
    score: { type: Number, default: 0.5 },
  },
  { timestamps: true }
);

const PriceAlertSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    targetPricePaise: { type: Number, required: true },
    currentPriceAtCreationPaise: { type: Number, required: true },
    isTriggered: { type: Boolean, default: false },
    triggeredAt: Date,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
PriceAlertSchema.index({ userId: 1, productId: 1 }, { unique: true });

const StockAlertSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantSku: { type: String, required: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store' },
    isActive: { type: Boolean, default: true, index: true },
    notifiedAt: Date,
  },
  { timestamps: true }
);
StockAlertSchema.index({ userId: 1, productId: 1, variantSku: 1 }, { unique: true });

const AuditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    actorEmail: String,
    actorRole: { type: String, enum: USER_ROLES },
    action: { type: String, required: true, index: true },
    entity: { type: String, required: true, index: true },
    entityId: String,
    metadata: Schema.Types.Mixed,
    ipAddress: String,
  },
  { timestamps: true }
);

const RecipeSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    cuisine: { type: String, default: 'Indian' },
    prepTimeMinutes: { type: Number, default: 25 },
    servings: { type: Number, default: 4 },
    difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Easy' },
    dietaryTag: { type: String, default: 'Vegetarian' },
    image: String,
    ingredients: [
      {
        name: { type: String, required: true },
        keyword: { type: String, required: true },
        quantityLabel: { type: String, required: true },
        required: { type: Boolean, default: true },
      },
    ],
    steps: { type: [String], default: [] },
  },
  { timestamps: true }
);

const WebhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    provider: { type: String, required: true },
    eventType: { type: String, required: true },
    payload: Schema.Types.Mixed,
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const OutboxEventSchema = new Schema(
  {
    topic: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['PENDING', 'PROCESSED', 'FAILED'], default: 'PENDING', index: true },
    attempts: { type: Number, default: 0 },
    lastError: String,
    processedAt: Date,
  },
  { timestamps: true }
);

const PlatformConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    cityName: { type: String, default: 'Bengaluru' },
    defaultCommissionPercent: { type: Number, default: 8 },
    defaultDeliveryFeePaise: { type: Number, default: 2500 },
    freeDeliveryThresholdPaise: { type: Number, default: 39900 },
    platformFeePaise: { type: Number, default: 500 },
    codEnabled: { type: Boolean, default: true },
    maxCodOrderPaise: { type: Number, default: 300000 },
    reservationExpiryMinutes: { type: Number, default: 10 },
    riderBasePayoutPaise: { type: Number, default: 3500 },
    riderPerKmPaise: { type: Number, default: 800 },
    maintenanceMode: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Coupon = mongoose.model('Coupon', CouponSchema);
export const Wishlist = mongoose.model('Wishlist', WishlistSchema);
export const Review = mongoose.model('Review', ReviewSchema);
export const Subscription = mongoose.model('Subscription', SubscriptionSchema);
export const GroupCart = mongoose.model('GroupCart', GroupCartSchema);
export const GroupCartMember = mongoose.model('GroupCartMember', GroupCartMemberSchema);
export const Wallet = mongoose.model('Wallet', WalletSchema);
export const WalletTransaction = mongoose.model('WalletTransaction', WalletTransactionSchema);
export const Notification = mongoose.model('Notification', NotificationSchema);
export const SupportTicket = mongoose.model('SupportTicket', SupportTicketSchema);
export const AIConversation = mongoose.model('AIConversation', AIConversationSchema);
export const AIRecommendation = mongoose.model('AIRecommendation', AIRecommendationSchema);
export const PriceAlert = mongoose.model('PriceAlert', PriceAlertSchema);
export const StockAlert = mongoose.model('StockAlert', StockAlertSchema);
export const AuditLog = mongoose.model('AuditLog', AuditLogSchema);
export const Recipe = mongoose.model('Recipe', RecipeSchema);
export const WebhookEvent = mongoose.model('WebhookEvent', WebhookEventSchema);
export const OutboxEvent = mongoose.model('OutboxEvent', OutboxEventSchema);
export const PlatformConfig = mongoose.model('PlatformConfig', PlatformConfigSchema);
export type { UserRole, Types };

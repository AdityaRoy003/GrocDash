import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');

export const phoneIndiaSchema = z
  .string()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

export const pincodeSchema = z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit Indian pincode');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: z.string().trim().email('Valid email required').toLowerCase(),
  phone: phoneIndiaSchema.optional().or(z.literal('')),
  password: passwordSchema,
  role: z.enum(['CUSTOMER', 'STORE_MANAGER', 'DELIVERY_PARTNER']).optional().default('CUSTOMER'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email required').toLowerCase(),
  password: z.string().min(1, 'Password required'),
});

export const requestOtpSchema = z.object({
  phone: phoneIndiaSchema,
});

export const verifyOtpSchema = z.object({
  phone: phoneIndiaSchema,
  otp: z.string().length(6, 'OTP must be 6 digits'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: passwordSchema,
});

export const addressSchema = z.object({
  label: z.enum(['HOME', 'OFFICE', 'OTHER']).default('HOME'),
  recipientName: z.string().trim().min(2).max(80).optional(),
  phone: phoneIndiaSchema.optional().or(z.literal('')),
  line1: z.string().trim().min(3, 'Street address is required').max(200),
  line2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: pincodeSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
});

export const cartAddSchema = z.object({
  productId: z.string().min(1),
  variantSku: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  storeId: z.string().optional(),
});

export const cartUpdateSchema = z.object({
  productId: z.string().min(1),
  variantSku: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
  savedForLater: z.boolean().optional(),
});

export const applyCouponSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
});

export const checkoutSchema = z.object({
  addressId: z.string().min(1, 'Delivery address is required'),
  paymentMethod: z.enum(['RAZORPAY', 'UPI', 'CARD', 'NETBANKING', 'WALLET', 'COD']),
  deliveryInstructions: z.string().trim().max(300).optional(),
  substitutionPreference: z.enum(['SIMILAR_BRAND', 'SAME_TYPE', 'SAME_OR_LARGER', 'LOWER_PRICE', 'NO_SUBSTITUTION']).optional(),
  scheduledSlot: z.string().trim().max(80).optional(),
  tipPaise: z.number().int().min(0).max(50000).optional(),
  couponCode: z.string().trim().max(32).optional(),
  idempotencyKey: z.string().min(8).max(120).optional(),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional(),
  comment: z.string().trim().min(3).max(1000),
});

export const couponSchema = z.object({
  code: z.string().trim().min(3).max(32).toUpperCase(),
  description: z.string().trim().min(3).max(200),
  discountType: z.enum(['PERCENT', 'FLAT']),
  discountValue: z.number().int().positive(),
  maxDiscountPaise: z.number().int().positive().optional(),
  minOrderPaise: z.number().int().min(0).default(0),
  usageLimit: z.number().int().positive().optional(),
  perUserLimit: z.number().int().positive().default(1),
  startsAt: z.string().optional(),
  expiresAt: z.string(),
  isActive: z.boolean().default(true),
});

export const groupCartCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  budgetPaise: z.number().int().positive().max(10000000).optional(),
  storeId: z.string().optional(),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(2).max(1000),
  conversationId: z.string().optional(),
  storeId: z.string().optional(),
  budgetPaise: z.number().int().positive().optional(),
});

export const smartBudgetSchema = z.object({
  budgetPaise: z.number().int().min(10000).max(5000000),
  peopleCount: z.number().int().min(1).max(20).default(2),
  days: z.number().int().min(1).max(30).default(7),
  dietaryPreferences: z.array(z.string()).optional(),
  storeId: z.string().optional(),
});

export const priceAlertSchema = z.object({
  productId: z.string().min(1),
  targetPricePaise: z.number().int().positive(),
});

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(140),
  category: z.enum(['ORDER', 'PAYMENT', 'DELIVERY', 'REFUND', 'PRODUCT', 'ACCOUNT', 'OTHER']).default('OTHER'),
  orderId: z.string().optional(),
  itemContext: z
    .object({
      productId: z.string().optional(),
      variantSku: z.string().max(80).optional(),
      name: z.string().trim().min(1).max(160),
      unitLabel: z.string().max(60).optional(),
      quantity: z.number().int().positive().max(1000).optional(),
      lineTotalPaise: z.number().int().min(0).optional(),
    })
    .optional(),
  message: z.string().trim().min(5).max(2000),
  attachments: z
    .array(
      z
        .string()
        .max(600000, 'Image attachment is too large (max ~400 KB)')
        .refine((s) => /^data:image\/(jpeg|jpg|png|webp);base64,/.test(s), 'Only JPEG, PNG, or WebP images allowed')
    )
    .max(2)
    .optional(),
});

export const inventoryAdjustSchema = z.object({
  productId: z.string().min(1),
  variantSku: z.string().min(1),
  delta: z.number().int().min(-10000).max(10000),
  sellingPricePaise: z.number().int().positive().optional(),
  mrpPaise: z.number().int().positive().optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  reason: z.string().trim().min(2).max(200).optional(),
  batchNumber: z.string().trim().max(60).optional(),
  expiryDate: z.string().optional(),
});

export const deliveryLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).optional(),
  accuracyMeters: z.number().min(0).max(50000).optional(),
  orderId: z.string().optional(),
});

export const deliveryCompleteSchema = z.object({
  otp: z.string().length(4, 'Delivery OTP must be 4 digits'),
  proofPhoto: z
    .string()
    .max(600000, 'Proof photo is too large (max ~400 KB)')
    .refine((s) => /^data:image\/(jpeg|jpg|png|webp);base64,/.test(s), 'Only JPEG, PNG, or WebP images allowed')
    .optional(),
});

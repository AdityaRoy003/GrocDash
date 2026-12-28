import { Router } from 'express';
import { cartAddSchema, cartUpdateSchema, applyCouponSchema } from '@grocdash/validation';
import { Cart, Product, Inventory, Coupon, Order, Store, PlatformConfig } from '../models/index.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/helpers.js';
import { resolveNearestServiceableStore } from '../services/eta.service.js';

const router = Router();

export async function calculateCouponDiscount(code: string, subtotalPaise: number, userId: string): Promise<{ coupon: any | null; discountPaise: number; error?: string }> {
  const coupon = await Coupon.findOne({ code: code.toUpperCase(), isActive: true }).lean();
  if (!coupon) return { coupon: null, discountPaise: 0, error: 'Coupon code not found or inactive' };
  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) return { coupon: null, discountPaise: 0, error: 'Coupon is not active yet' };
  if (coupon.expiresAt < now) return { coupon: null, discountPaise: 0, error: 'Coupon has expired' };
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return { coupon: null, discountPaise: 0, error: 'Coupon usage limit reached' };
  if (subtotalPaise < coupon.minOrderPaise) {
    return {
      coupon: null,
      discountPaise: 0,
      error: `Minimum order of ₹${Math.round(coupon.minOrderPaise / 100)} required for ${coupon.code}`,
    };
  }
  const userUses = await Order.countDocuments({
    customerId: userId,
    couponCode: coupon.code,
    status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
  });
  if (userUses >= (coupon.perUserLimit || 1)) {
    return { coupon: null, discountPaise: 0, error: `You have already used ${coupon.code} the maximum number of times` };
  }

  let discount = 0;
  if (coupon.discountType === 'PERCENT') {
    discount = Math.round((subtotalPaise * coupon.discountValue) / 100);
    if (coupon.maxDiscountPaise) discount = Math.min(discount, coupon.maxDiscountPaise);
  } else {
    discount = coupon.discountValue;
  }
  discount = Math.min(discount, subtotalPaise);
  return { coupon, discountPaise: discount };
}

export async function buildCartSummary(userId: string, preferredStoreId?: string) {
  let cart = await Cart.findOne({ userId }).lean();
  if (!cart) {
    return {
      items: [],
      savedItems: [],
      itemCount: 0,
      mrpTotalPaise: 0,
      subtotalPaise: 0,
      productDiscountPaise: 0,
      couponDiscountPaise: 0,
      deliveryFeePaise: 0,
      platformFeePaise: 0,
      taxPaise: 0,
      grandTotalPaise: 0,
      savingsPaise: 0,
      freeDeliveryThresholdPaise: 39900,
      amountForFreeDeliveryPaise: 39900,
    };
  }

  const storeId = preferredStoreId || (cart.storeId ? String(cart.storeId) : undefined);
  const store = storeId
    ? await Store.findById(storeId).lean()
    : await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).lean();
  const effectiveStoreId = store ? String(store._id) : undefined;
  const platformConfig = await PlatformConfig.findOne({ key: 'global' }).lean();

  const items: any[] = [];
  const savedItems: any[] = [];
  let mrpTotalPaise = 0;
  let subtotalPaise = 0;
  let taxPaise = 0;

  for (const ci of cart.items) {
    const product = await Product.findById(ci.productId).lean();
    if (!product || !product.isActive) continue;
    const variant = product.variants.find((v) => v.sku === ci.variantSku) || product.variants[0];
    if (!variant) continue;
    const inv = effectiveStoreId
      ? await Inventory.findOne({ storeId: effectiveStoreId, productId: product._id, variantSku: variant.sku }).lean()
      : null;

    const mrpPaise = inv?.mrpPaise ?? variant.mrpPaise;
    const unitPricePaise = inv?.sellingPricePaise ?? variant.sellingPricePaise;
    const availableQty = inv && inv.isAvailable ? inv.availableQty : 0;
    const lineTotalPaise = unitPricePaise * ci.quantity;

    const dto = {
      productId: String(product._id),
      variantSku: variant.sku,
      name: product.name,
      slug: product.slug,
      image: product.images?.[0] || `/api/v1/assets/product/${product.slug}.svg`,
      unitLabel: variant.label || product.unitLabel,
      quantity: ci.quantity,
      mrpPaise,
      unitPricePaise,
      taxPercent: product.taxPercent || 0,
      lineTotalPaise,
      availableQty,
      inStock: availableQty >= ci.quantity,
      savedForLater: ci.savedForLater,
    };

    if (ci.savedForLater) {
      savedItems.push(dto);
    } else {
      items.push(dto);
      mrpTotalPaise += mrpPaise * ci.quantity;
      subtotalPaise += lineTotalPaise;
      taxPaise += Math.round((lineTotalPaise * (product.taxPercent || 0)) / 100);
    }
  }

  let couponDiscountPaise = 0;
  let validCouponCode: string | undefined = undefined;
  if (cart.couponCode && subtotalPaise > 0) {
    const check = await calculateCouponDiscount(cart.couponCode, subtotalPaise, userId);
    if (check.coupon) {
      couponDiscountPaise = check.discountPaise;
      validCouponCode = check.coupon.code;
    }
  }

  const resolvedEta = effectiveStoreId
    ? await resolveNearestServiceableStore({ preferredStoreId: effectiveStoreId, location: store?.location })
    : null;

  // Match zone/store pricing with checkout (order.routes.ts) so cart fees never drift from charged totals!
  const freeThreshold =
    resolvedEta?.pricingConfig?.freeDeliveryThresholdPaise ?? platformConfig?.freeDeliveryThresholdPaise ?? 39900;
  const baseDeliveryFee =
    resolvedEta?.pricingConfig?.deliveryFeePaise ?? platformConfig?.defaultDeliveryFeePaise ?? 2500;
  const platformFeeUnit =
    resolvedEta?.pricingConfig?.platformFeePaise ?? platformConfig?.platformFeePaise ?? 500;
  const deliveryFeePaise = items.length === 0 ? 0 : subtotalPaise >= freeThreshold ? 0 : baseDeliveryFee;
  const platformFeePaise = items.length === 0 ? 0 : platformFeeUnit;
  const grandTotalPaise = Math.max(0, subtotalPaise - couponDiscountPaise + deliveryFeePaise + platformFeePaise + taxPaise);
  const productDiscountPaise = Math.max(0, mrpTotalPaise - subtotalPaise);

  return {
    _id: String(cart._id),
    storeId: effectiveStoreId,
    storeName: store?.name,
    items,
    savedItems,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    mrpTotalPaise,
    subtotalPaise,
    productDiscountPaise,
    couponCode: validCouponCode,
    couponDiscountPaise,
    deliveryFeePaise,
    platformFeePaise,
    taxPaise,
    grandTotalPaise,
    savingsPaise: productDiscountPaise + couponDiscountPaise,
    freeDeliveryThresholdPaise: freeThreshold,
    amountForFreeDeliveryPaise: Math.max(0, freeThreshold - subtotalPaise),
    eta: resolvedEta?.eta,
  };
}

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const summary = await buildCartSummary(req.user!.userId, storeId);
    res.json({ success: true, data: summary });
  })
);

router.post(
  '/items',
  authenticate,
  validate(cartAddSchema),
  asyncHandler(async (req, res) => {
    const { productId, variantSku, quantity, storeId } = req.body;
    const product = await Product.findOne({ _id: productId, isActive: true, deletedAt: null }).lean();
    if (!product) throw new AppError('Product not found', 404);

    let effectiveStoreId = storeId;
    if (!effectiveStoreId) {
      const store = await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).select('_id').lean();
      effectiveStoreId = store ? String(store._id) : undefined;
    }

    if (effectiveStoreId) {
      const inv = await Inventory.findOne({ storeId: effectiveStoreId, productId, variantSku }).lean();
      if (!inv || !inv.isAvailable || inv.availableQty <= 0) {
        throw new AppError(`${product.name} is currently out of stock at this store`, 409);
      }
    }

    let cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) {
      cart = await Cart.create({
        userId: req.user!.userId,
        storeId: effectiveStoreId,
        items: [{ productId, variantSku, quantity, savedForLater: false, addedAt: new Date() }],
      });
    } else {
      if (effectiveStoreId) cart.storeId = effectiveStoreId as any;
      const idx = cart.items.findIndex(
        (i) => String(i.productId) === productId && i.variantSku === variantSku
      );
      if (idx >= 0) {
        cart.items[idx].quantity = Math.min(50, cart.items[idx].quantity + quantity);
        cart.items[idx].savedForLater = false;
      } else {
        cart.items.push({ productId, variantSku, quantity, savedForLater: false, addedAt: new Date() } as any);
      }
      await cart.save();
    }

    const summary = await buildCartSummary(req.user!.userId, effectiveStoreId);
    res.status(201).json({ success: true, data: summary });
  })
);

router.patch(
  '/items',
  authenticate,
  validate(cartUpdateSchema),
  asyncHandler(async (req, res) => {
    const { productId, variantSku, quantity, savedForLater } = req.body;
    const cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) throw new AppError('Cart not found', 404);

    const idx = cart.items.findIndex(
      (i) => String(i.productId) === productId && i.variantSku === variantSku
    );
    if (idx < 0) throw new AppError('Item not found in cart', 404);

    if (quantity === 0) {
      cart.items.splice(idx, 1);
    } else {
      cart.items[idx].quantity = quantity;
      if (typeof savedForLater === 'boolean') {
        cart.items[idx].savedForLater = savedForLater;
      }
    }
    await cart.save();

    const summary = await buildCartSummary(req.user!.userId);
    res.json({ success: true, data: summary });
  })
);

router.delete(
  '/clear',
  authenticate,
  asyncHandler(async (req, res) => {
    await Cart.findOneAndUpdate({ userId: req.user!.userId }, { items: [], couponCode: undefined });
    const summary = await buildCartSummary(req.user!.userId);
    res.json({ success: true, data: summary });
  })
);

router.get(
  '/coupons',
  authenticate,
  asyncHandler(async (_req, res) => {
    const coupons = await Coupon.find({ isActive: true, expiresAt: { $gt: new Date() } })
      .sort({ minOrderPaise: 1 })
      .lean();
    res.json({ success: true, data: coupons });
  })
);

router.post(
  '/coupon',
  authenticate,
  validate(applyCouponSchema),
  asyncHandler(async (req, res) => {
    const summary = await buildCartSummary(req.user!.userId);
    if (summary.items.length === 0) throw new AppError('Add items to your cart before applying a coupon', 400);
    const check = await calculateCouponDiscount(req.body.code, summary.subtotalPaise, req.user!.userId);
    if (!check.coupon) throw new AppError(check.error || 'Invalid coupon', 400);
    await Cart.findOneAndUpdate({ userId: req.user!.userId }, { couponCode: check.coupon.code });
    const updated = await buildCartSummary(req.user!.userId);
    res.json({ success: true, message: `Coupon ${check.coupon.code} applied!`, data: updated });
  })
);

router.delete(
  '/coupon',
  authenticate,
  asyncHandler(async (req, res) => {
    await Cart.findOneAndUpdate({ userId: req.user!.userId }, { $unset: { couponCode: '' } });
    const updated = await buildCartSummary(req.user!.userId);
    res.json({ success: true, data: updated });
  })
);

export default router;

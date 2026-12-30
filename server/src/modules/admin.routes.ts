import { Router } from 'express';
import { couponSchema } from '@grocdash/validation';
import {
  User,
  Store,
  Product,
  Category,
  Brand,
  Inventory,
  InventoryBatch,
  Order,
  Delivery,
  Payment,
  Refund,
  Coupon,
  DeliveryZone,
  SupportTicket,
  AuditLog,
  Notification,
  PlatformConfig,
  Wallet,
  WalletTransaction,
  RiderPayout,
  RiderIncentive,
  DeliveryPartnerApplication,
  StorePartnerEnquiry,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, parsePagination, slugify } from '../utils/helpers.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';
import { triggerPriceDropAlerts } from '../services/inventory.service.js';
import { transitionOrderStatus } from './order.routes.js';
import { emitToOrder, emitToStore, emitToUser, emitToAdmin } from '../sockets/index.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT'));

// Real DB Overview KPIs & Charts with Date Range, Store Filter & Period Comparison
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const daysRaw = Number(req.query.days || 14);
    const days = [1, 7, 14, 30, 90].includes(daysRaw) ? daysRaw : 14;
    const storeIdFilter = typeof req.query.storeId === 'string' && req.query.storeId && req.query.storeId !== 'ALL' ? req.query.storeId : undefined;

    const now = Date.now();
    const startCurrent = new Date(now - days * 86400_000);
    const startPrev = new Date(now - days * 2 * 86400_000);

    const orderFilter: any = { status: { $nin: ['PAYMENT_FAILED'] }, createdAt: { $gte: startCurrent } };
    const prevOrderFilter: any = { status: { $nin: ['PAYMENT_FAILED', 'CANCELLED'] }, createdAt: { $gte: startPrev, $lt: startCurrent } };
    if (storeIdFilter) {
      orderFilter.storeId = storeIdFilter;
      prevOrderFilter.storeId = storeIdFilter;
    }

    const [
      totalOrders,
      totalCustomers,
      newCustomers,
      prevNewCustomers,
      activeStores,
      activeRiders,
      pendingOrders,
      cancelledOrders,
      pendingRefunds,
      lowStockAlerts,
      outOfStockSkus,
      orders,
      prevOrders,
      stores,
      categories,
      pendingApps,
    ] = await Promise.all([
      Order.countDocuments(storeIdFilter ? { storeId: storeIdFilter, createdAt: { $gte: startCurrent } } : { createdAt: { $gte: startCurrent } }),
      User.countDocuments({ role: 'CUSTOMER', deletedAt: null }),
      User.countDocuments({ role: 'CUSTOMER', deletedAt: null, createdAt: { $gte: startCurrent } }),
      User.countDocuments({ role: 'CUSTOMER', deletedAt: null, createdAt: { $gte: startPrev, $lt: startCurrent } }),
      Store.countDocuments({ isActive: true, verificationStatus: 'VERIFIED' }),
      User.countDocuments({ role: 'DELIVERY_PARTNER', isActive: true, 'riderProfile.isOnline': true }),
      Order.countDocuments({ ...(storeIdFilter ? { storeId: storeIdFilter } : {}), status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED'] } }),
      Order.countDocuments({ ...(storeIdFilter ? { storeId: storeIdFilter } : {}), status: 'CANCELLED', createdAt: { $gte: startCurrent } }),
      Refund.countDocuments({ status: 'PENDING' }),
      Inventory.countDocuments({ ...(storeIdFilter ? { storeId: storeIdFilter } : {}), $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      Inventory.countDocuments({ ...(storeIdFilter ? { storeId: storeIdFilter } : {}), availableQty: { $lte: 0 } }),
      Order.find(orderFilter).sort({ createdAt: -1 }).limit(1000).lean(),
      Order.find(prevOrderFilter).select('pricing.grandTotalPaise pricing.commissionPaise pricing.platformFeePaise').lean(),
      Store.find().select('name code address verificationStatus currentActiveOrders prepTimeMinutes').lean(),
      Category.find().select('name slug').lean(),
      DeliveryPartnerApplication.countDocuments({ applicationStatus: { $in: ['PENDING_REVIEW', 'DOCUMENT_VERIFICATION'] } }),
    ]);

    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const gmvPaise = validOrders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const netRevenuePaise = validOrders.reduce((s, o) => s + (o.pricing.commissionPaise || 0) + (o.pricing.platformFeePaise || 0), 0);
    const avgOrderValuePaise = validOrders.length ? Math.round(gmvPaise / validOrders.length) : 0;

    const prevGmvPaise = prevOrders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const prevNetRevenuePaise = prevOrders.reduce((s, o) => s + (o.pricing.commissionPaise || 0) + (o.pricing.platformFeePaise || 0), 0);
    // Never display misleading +100% growth when prior comparison period has zero data
    const pctDelta = (cur: number, prev: number): number | null =>
      prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;

    // Delayed active deliveries (> 45 mins old and still active)
    const delayCutoff = now - 45 * 60_000;
    const delayedDeliveries = orders.filter(
      (o) => ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status) && new Date(o.createdAt).getTime() < delayCutoff
    ).length;

    // Repeat purchase rate
    const customerCounts = new Map<string, number>();
    const paymentMix = new Map<string, number>();
    const statusMix = new Map<string, number>();
    for (const o of validOrders) {
      const id = String(o.customerId);
      customerCounts.set(id, (customerCounts.get(id) || 0) + 1);
      paymentMix.set(o.paymentMethod || 'OTHER', (paymentMix.get(o.paymentMethod || 'OTHER') || 0) + 1);
      statusMix.set(o.status, (statusMix.get(o.status) || 0) + 1);
    }
    const repeatCustomers = Array.from(customerCounts.values()).filter((c) => c > 1).length;
    const repeatRatePercent = customerCounts.size ? Math.round((repeatCustomers / customerCounts.size) * 100) : 0;
    const cancellationRatePercent = totalOrders ? Math.round((cancelledOrders / totalOrders) * 100) : 0;

    // Daily GMV trend matching selected period
    const trendDays = Math.min(days, 30);
    const trendMap = new Map<string, { date: string; gmvPaise: number; revenuePaise: number; orders: number }>();
    for (let i = trendDays - 1; i >= 0; i--) {
      const d = new Date(now - i * 86400_000).toISOString().slice(0, 10);
      trendMap.set(d, { date: d, gmvPaise: 0, revenuePaise: 0, orders: 0 });
    }
    const storePerfMap = new Map<string, { storeName: string; orders: number; gmvPaise: number }>();
    for (const s of stores) {
      storePerfMap.set(String(s._id), { storeName: s.name, orders: 0, gmvPaise: 0 });
    }
    for (const o of validOrders) {
      const d = o.createdAt.toISOString().slice(0, 10);
      const t = trendMap.get(d);
      if (t) {
        t.gmvPaise += o.pricing.grandTotalPaise;
        t.revenuePaise += (o.pricing.commissionPaise || 0) + (o.pricing.platformFeePaise || 0);
        t.orders += 1;
      }
      const sp = storePerfMap.get(String(o.storeId));
      if (sp) {
        sp.orders += 1;
        sp.gmvPaise += o.pricing.grandTotalPaise;
      }
    }

    // Category performance from product count
    const catPerformance = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$categoryId', productCount: { $sum: 1 } } },
      { $sort: { productCount: -1 } },
      { $limit: 8 },
    ]);
    const catNameMap = new Map(categories.map((c) => [String(c._id), c.name]));

    const fraudFlags = orders
      .filter((o) => (o.paymentMethod === 'COD' && o.pricing.grandTotalPaise >= 250000) || o.status === 'PAYMENT_FAILED')
      .slice(0, 8)
      .map((o) => ({
        orderId: String(o._id),
        orderNumber: o.orderNumber,
        reason: o.status === 'PAYMENT_FAILED' ? 'Payment failure attempt' : 'High-value COD order',
        amountPaise: o.pricing.grandTotalPaise,
        createdAt: o.createdAt,
      }));

    res.json({
      success: true,
      data: {
        rangeDays: days,
        kpis: {
          totalOrders,
          gmvPaise,
          netRevenuePaise,
          totalCustomers,
          newCustomers,
          activeCustomers: customerCounts.size,
          activeStores,
          activeRiders,
          pendingOrders,
          delayedDeliveries,
          cancelledOrders,
          pendingRefunds,
          lowStockAlerts,
          outOfStockSkus,
          pendingApps,
          avgOrderValuePaise,
          repeatRatePercent,
          cancellationRatePercent,
          gmvDeltaPct: pctDelta(gmvPaise, prevGmvPaise),
          revenueDeltaPct: pctDelta(netRevenuePaise, prevNetRevenuePaise),
          ordersDeltaPct: pctDelta(validOrders.length, prevOrders.length),
          customersDeltaPct: pctDelta(newCustomers, prevNewCustomers),
        },
        revenueTrend: Array.from(trendMap.values()),
        storePerformance: Array.from(storePerfMap.values()),
        paymentBreakdown: Array.from(paymentMix.entries()).map(([method, count]) => ({ method, count })),
        orderStatusBreakdown: Array.from(statusMix.entries()).map(([status, count]) => ({ status, count })),
        categoryBreakdown: catPerformance.map((c) => ({
          name: catNameMap.get(String(c._id)) || 'Other',
          productCount: c.productCount,
        })),
        stores: stores.map((s) => ({ _id: String(s._id), name: s.name, code: s.code })),
        fraudFlags,
      },
    });
  })
);

// Users / Customers / Delivery Partners management
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 30, 100);
    const filter: any = { deletedAt: null };
    if (req.query.role) filter.role = String(req.query.role);
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, data: users, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } });
  })
);

router.patch(
  '/users/:id/status',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { isActive, riderVerificationStatus } = req.body;
    const targetUser = await User.findById(req.params.id).select('role isActive').lean();
    if (!targetUser) throw new AppError('User not found', 404);
    if (targetUser.role === 'SUPER_ADMIN' && req.user!.role !== 'SUPER_ADMIN') {
      throw new AppError('Only a Super Admin can modify a Super Admin account', 403);
    }
    if (String(targetUser._id) === req.user!.userId && isActive === false) {
      throw new AppError('You cannot suspend your own account', 400);
    }
    const update: Record<string, unknown> = {};
    if (typeof isActive === 'boolean') {
      update.isActive = isActive;
      // Revoke active refresh sessions immediately when suspending a user
      if (!isActive) update.refreshTokens = [];
    }
    if (riderVerificationStatus && ['PENDING', 'VERIFIED', 'REJECTED'].includes(riderVerificationStatus)) {
      update['riderProfile.verificationStatus'] = riderVerificationStatus;
    }
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
    if (!user) throw new AppError('User not found', 404);
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'USER_STATUS_UPDATE',
      entity: 'User',
      entityId: String(user._id),
      metadata: update,
    });
    res.json({ success: true, data: user });
  })
);

// Store management
router.get(
  '/stores',
  asyncHandler(async (_req, res) => {
    const stores = await Store.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: stores });
  })
);

router.patch(
  '/stores/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of ['verificationStatus', 'isActive', 'commissionPercent', 'prepTimeMinutes', 'serviceRadiusKm']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    const store = await Store.findByIdAndUpdate(req.params.id, allowed, { new: true }).lean();
    if (!store) throw new AppError('Store not found', 404);
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'STORE_UPDATE',
      entity: 'Store',
      entityId: String(store._id),
      metadata: allowed,
    });
    res.json({ success: true, data: store });
  })
);

// Products CRUD
router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 30, 100);
    const [products, total] = await Promise.all([
      Product.find({ deletedAt: null }).populate('categoryId brandId', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Product.countDocuments({ deletedAt: null }),
    ]);
    res.json({ success: true, data: products, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } });
  })
);

router.post(
  '/products',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { name, description, categoryId, brandId, unitLabel, mrpPaise, sellingPricePaise, tags = [] } = req.body;
    if (!name || !categoryId || !brandId || !sellingPricePaise) {
      throw new AppError('Name, category, brand, and sellingPricePaise are required', 400);
    }
    const slug = `${slugify(name)}-${Date.now().toString(36).slice(-4)}`;
    const product = await Product.create({
      name,
      slug,
      description: description || name,
      categoryId,
      brandId,
      unitLabel: unitLabel || '1 unit',
      mrpPaise: mrpPaise || sellingPricePaise,
      sellingPricePaise,
      images: [`/api/v1/assets/product/${slug}.svg?label=${encodeURIComponent(name)}`],
      tags,
      searchKeywords: [name.toLowerCase(), ...tags],
      variants: [
        {
          sku: `GD-${slug.slice(0, 8).toUpperCase()}`,
          label: unitLabel || '1 unit',
          weightGrams: 500,
          mrpPaise: mrpPaise || sellingPricePaise,
          sellingPricePaise,
          isDefault: true,
        },
      ],
    });
    const stores = await Store.find({ isActive: true }).select('_id').lean();
    for (const s of stores) {
      await Inventory.create({
        storeId: s._id,
        productId: product._id,
        variantSku: product.variants[0].sku,
        availableQty: 40,
        reservedQty: 0,
        mrpPaise: product.mrpPaise,
        sellingPricePaise: product.sellingPricePaise,
      });
    }
    res.status(201).json({ success: true, data: product });
  })
);

router.patch(
  '/products/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);
    const oldPrice = product.sellingPricePaise;
    const oldMrp = product.mrpPaise;
    for (const k of ['name', 'description', 'mrpPaise', 'sellingPricePaise', 'isActive', 'isFeatured', 'isTrending', 'isBestseller']) {
      if (req.body[k] !== undefined) (product as any)[k] = req.body[k];
    }
    await product.save();
    const invSync: Record<string, unknown> = {};
    if (req.body.sellingPricePaise !== undefined && req.body.sellingPricePaise !== oldPrice) {
      invSync.sellingPricePaise = req.body.sellingPricePaise;
    }
    if (req.body.mrpPaise !== undefined && req.body.mrpPaise !== oldMrp) {
      invSync.mrpPaise = req.body.mrpPaise;
    }
    if (Object.keys(invSync).length > 0) {
      await Inventory.updateMany({ productId: product._id }, invSync);
    }
    if (req.body.sellingPricePaise && req.body.sellingPricePaise < oldPrice) {
      await triggerPriceDropAlerts(String(product._id), req.body.sellingPricePaise);
    }
    res.json({ success: true, data: product });
  })
);

// Categories & Brands
router.get('/categories', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await Category.find().sort({ sortOrder: 1 }).lean() });
}));
router.get('/brands', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await Brand.find().sort({ name: 1 }).lean() });
}));

// Orders, Payments & Refunds
router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const filter: any = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = String(req.query.status);
    const orders = await Order.find(filter)
      .populate('customerId', 'name email phone')
      .populate('storeId', 'name code')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: orders });
  })
);

router.get(
  '/payments',
  asyncHandler(async (_req, res) => {
    const payments = await Payment.find()
      .populate('orderId', 'orderNumber status')
      .populate('customerId', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: payments });
  })
);

router.get(
  '/refunds',
  asyncHandler(async (_req, res) => {
    const refunds = await Refund.find()
      .populate('orderId', 'orderNumber pricing status')
      .populate('customerId', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: refunds });
  })
);

router.post(
  '/refunds/:id/process',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    // Atomic claim prevents concurrent double-refund wallet credits (race condition guard!)
    const refund = await Refund.findOneAndUpdate(
      { _id: req.params.id, status: 'PENDING' },
      {
        $set: {
          status: 'PROCESSED',
          processedBy: req.user!.userId as any,
          providerRefundId: `rfnd_${Date.now()}`,
        },
      },
      { new: true }
    );
    if (!refund) throw new AppError('Pending refund not found or already processed', 409);

    // Credit customer GrocDash Wallet ledger atomically
    const wallet = await Wallet.findOneAndUpdate(
      { userId: refund.customerId },
      { $inc: { balancePaise: refund.amountPaise } },
      { new: true, upsert: true }
    );
    await WalletTransaction.create({
      walletId: wallet._id,
      userId: refund.customerId,
      type: 'CREDIT',
      category: 'REFUND',
      amountPaise: refund.amountPaise,
      balanceAfterPaise: wallet.balancePaise,
      referenceId: String(refund.orderId),
      description: `Refund processed: ${refund.reason}`,
    });

    const order = await Order.findById(refund.orderId);
    if (order) {
      order.paymentStatus = refund.amountPaise >= order.pricing.grandTotalPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      order.status = order.paymentStatus;
      order.refundAmountPaise = (order.refundAmountPaise || 0) + refund.amountPaise;
      order.statusHistory.push({
        status: order.status,
        timestamp: new Date(),
        note: `Refund of ₹${(refund.amountPaise / 100).toFixed(0)} credited to wallet`,
        actorId: req.user!.userId as any,
        actorRole: req.user!.role,
      });
      await order.save();
    }

    await createNotification({
      userId: String(refund.customerId),
      title: 'Refund credited to wallet',
      message: `₹${(refund.amountPaise / 100).toFixed(0)} has been credited to your GrocDash Wallet.`,
      type: 'REFUND',
      link: '/profile',
    });

    res.json({ success: true, data: refund });
  })
);

// Coupons
router.get('/coupons', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await Coupon.find().sort({ createdAt: -1 }).lean() });
}));

router.post(
  '/coupons',
  authorize('SUPER_ADMIN', 'ADMIN'),
  validate(couponSchema),
  asyncHandler(async (req, res) => {
    const coupon = await Coupon.create({
      ...req.body,
      startsAt: req.body.startsAt ? new Date(req.body.startsAt) : new Date(),
      expiresAt: new Date(req.body.expiresAt),
    });
    res.status(201).json({ success: true, data: coupon });
  })
);

router.patch(
  '/coupons/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of ['description', 'minOrderPaise', 'maxDiscountPaise', 'usageLimit', 'perUserLimit', 'isActive']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    if (req.body.expiresAt !== undefined) allowed.expiresAt = new Date(req.body.expiresAt);
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, allowed, { new: true }).lean();
    if (!coupon) throw new AppError('Coupon not found', 404);
    res.json({ success: true, data: coupon });
  })
);

// Delivery Zones
router.get('/zones', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await DeliveryZone.find().sort({ name: 1 }).lean() });
}));

router.post(
  '/zones',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { storeId, name, city, state, pincodes, center, radiusKm, baseDeliveryFeePaise, freeDeliveryThresholdPaise, platformFeePaise, surgeMultiplier, isActive } = req.body;
    const cleanPincodes = Array.isArray(pincodes)
      ? pincodes.map((p: unknown) => String(p).trim()).filter((p: string) => /^\d{6}$/.test(p))
      : [];
    if (!name || !cleanPincodes.length) {
      throw new AppError('Zone name and at least one valid 6-digit pincode are required', 400);
    }
    const zone = await DeliveryZone.create({
      name: String(name).trim().slice(0, 80),
      city: String(city || name).trim().slice(0, 60),
      state: String(state || 'India').trim().slice(0, 60),
      pincodes: cleanPincodes,
      center: center && Number.isFinite(center.lat) && Number.isFinite(center.lng) ? { lat: Number(center.lat), lng: Number(center.lng) } : { lat: 12.9716, lng: 77.5946 },
      radiusKm: Number.isFinite(Number(radiusKm)) ? Math.max(1, Math.min(100, Number(radiusKm))) : 6,
      baseDeliveryFeePaise: Math.max(0, Number(baseDeliveryFeePaise) || 2500),
      freeDeliveryThresholdPaise: Math.max(0, Number(freeDeliveryThresholdPaise) || 39900),
      platformFeePaise: platformFeePaise !== undefined ? Math.max(0, Number(platformFeePaise) || 0) : 500,
      surgeMultiplier: Math.max(1, Math.min(5, Number(surgeMultiplier) || 1)),
      isActive: isActive !== false,
    });
    if (storeId && cleanPincodes.length) {
      await Store.findByIdAndUpdate(storeId, {
        $addToSet: { serviceablePincodes: { $each: cleanPincodes } },
      });
    }
    res.status(201).json({ success: true, data: zone });
  })
);

router.patch(
  '/zones/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of ['name', 'city', 'state', 'pincodes', 'radiusKm', 'baseDeliveryFeePaise', 'freeDeliveryThresholdPaise', 'platformFeePaise', 'surgeMultiplier', 'isActive']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    const zone = await DeliveryZone.findByIdAndUpdate(req.params.id, allowed, { new: true }).lean();
    if (!zone) throw new AppError('Delivery zone not found', 404);
    if (req.body.storeId && zone.pincodes?.length) {
      await Store.findByIdAndUpdate(req.body.storeId, {
        $addToSet: { serviceablePincodes: { $each: zone.pincodes } },
      });
    }
    res.json({ success: true, data: zone });
  })
);

router.delete(
  '/zones/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await DeliveryZone.findByIdAndDelete(req.params.id);
    res.json({ success: true, data: { deleted: true } });
  })
);

// Cross-store Low-Stock Alerts
router.get(
  '/inventory/low-stock',
  asyncHandler(async (_req, res) => {
    const items = await Inventory.find({ $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } })
      .populate('storeId', 'name code')
      .populate('productId', 'name unitLabel')
      .sort({ availableQty: 1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: items });
  })
);

// Admin Order Override / Intervention
router.post(
  '/orders/:id/status',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { status, note } = req.body;
    const order = await transitionOrderStatus({
      orderId: req.params.id,
      targetStatus: status,
      note: note || `Updated by Admin (${req.user!.name})`,
      actorId: req.user!.userId,
      actorRole: req.user!.role,
    });
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `ADMIN_ORDER_${status}`,
      entity: 'Order',
      entityId: String(order._id),
      metadata: { orderNumber: order.orderNumber, note },
    });
    res.json({ success: true, data: order });
  })
);

// Rider Payouts Management
router.get(
  '/rider-payouts',
  asyncHandler(async (_req, res) => {
    const payouts = await RiderPayout.find()
      .populate('riderId', 'name email phone')
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: payouts });
  })
);

router.patch(
  '/rider-payouts/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const status = String(req.body.status || '').toUpperCase();
    if (!['PENDING', 'PROCESSING', 'COMPLETED'].includes(status)) {
      throw new AppError('Invalid payout status', 400);
    }
    const update: Record<string, unknown> = { status };
    if (status === 'COMPLETED') update.paidAt = new Date();
    const payout = await RiderPayout.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
    if (!payout) throw new AppError('Payout not found', 404);
    await createNotification({
      userId: String(payout.riderId),
      title: `Payout ${status}: ${payout.referenceId}`,
      message: `Your payout of ₹${Math.round(payout.amountPaise / 100)} is now ${status}.`,
      type: 'PAYMENT',
    });
    res.json({ success: true, data: payout });
  })
);

// Rider Incentives Config
router.get('/incentives', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await RiderIncentive.find().sort({ createdAt: -1 }).lean() });
}));

router.post(
  '/incentives',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { title, description, targetDeliveries, rewardPaise, period = 'DAILY', expiresAt } = req.body;
    if (!title || !targetDeliveries || !rewardPaise) {
      throw new AppError('Title, targetDeliveries and rewardPaise are required', 400);
    }
    const inc = await RiderIncentive.create({
      title,
      description: description || title,
      targetDeliveries: Number(targetDeliveries),
      rewardPaise: Number(rewardPaise),
      period: period === 'WEEKLY' ? 'WEEKLY' : 'DAILY',
      expiresAt: expiresAt ? new Date(expiresAt) : new Date(Date.now() + 30 * 86400_000),
      isActive: true,
    });
    res.status(201).json({ success: true, data: inc });
  })
);

router.patch(
  '/incentives/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const inc = await RiderIncentive.findByIdAndUpdate(req.params.id, { isActive: Boolean(req.body.isActive) }, { new: true }).lean();
    res.json({ success: true, data: inc });
  })
);

// Categories & Brands creation
router.post(
  '/categories',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { name, icon = '🛒', color = '#E3F5E1' } = req.body;
    if (!name) throw new AppError('Category name is required', 400);
    const cat = await Category.create({ name, slug: slugify(name), icon, color, isActive: true });
    res.status(201).json({ success: true, data: cat });
  })
);

router.post(
  '/brands',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { name } = req.body;
    if (!name) throw new AppError('Brand name is required', 400);
    const brand = await Brand.create({ name, slug: slugify(name), isActive: true });
    res.status(201).json({ success: true, data: brand });
  })
);

// Soft-delete product
router.delete(
  '/products/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await Product.findByIdAndUpdate(req.params.id, { isActive: false, deletedAt: new Date() });
    res.json({ success: true, data: { deleted: true } });
  })
);

// Support Tickets
router.get('/tickets', asyncHandler(async (_req, res) => {
  const tickets = await SupportTicket.find()
    .populate('userId', 'name email phone')
    .populate('orderId', 'orderNumber status paymentMethod paymentStatus storeName pricing.grandTotalPaise items createdAt')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: tickets });
}));

router.post(
  '/tickets/:id/reply',
  asyncHandler(async (req, res) => {
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) throw new AppError('Ticket not found', 404);
    const replyText = String(req.body.text || '').trim();
    if (!replyText) throw new AppError('Reply message cannot be empty', 400);
    ticket.messages.push({
      senderId: req.user!.userId as any,
      senderRole: req.user!.role,
      senderName: req.user!.name,
      text: replyText,
      createdAt: new Date(),
    });
    if (req.body.status) ticket.status = req.body.status;
    await ticket.save();
    await createNotification({
      userId: String(ticket.userId),
      title: `Reply on ticket ${ticket.ticketNumber}`,
      message: replyText.slice(0, 120),
      type: 'SYSTEM',
      link: '/profile?tab=support',
    });
    res.json({ success: true, data: ticket });
  })
);

// ==================== ENTERPRISE COMMAND CENTER APIs ====================

// Live Operations Command Center (real MongoDB active orders, riders & store load)
router.get(
  '/live-ops',
  asyncHandler(async (_req, res) => {
    const activeStatuses = ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];
    const [activeOrders, riders, stores] = await Promise.all([
      Order.find({ status: { $in: activeStatuses } })
        .populate('customerId', 'name phone')
        .populate('storeId', 'name code prepTimeMinutes')
        .populate('deliveryPartnerId', 'name phone')
        .sort({ createdAt: 1 })
        .limit(80)
        .lean(),
      User.find({ role: 'DELIVERY_PARTNER', isActive: true, deletedAt: null })
        .select('name email phone riderProfile')
        .lean(),
      Store.find({ isActive: true })
        .select('name code address currentActiveOrders prepTimeMinutes verificationStatus')
        .lean(),
    ]);

    const busyRiderIds = new Set(
      activeOrders
        .filter((o) => o.deliveryPartnerId && ['ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status))
        .map((o) => String((o.deliveryPartnerId as any)._id))
    );

    const now = Date.now();
    const enrichedOrders = activeOrders.map((o: any) => {
      const waitMinutes = Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 60_000));
      return {
        ...o,
        waitMinutes,
        isDelayed: waitMinutes >= 45,
      };
    });

    res.json({
      success: true,
      data: {
        summary: {
          activeOrders: enrichedOrders.length,
          unassigned: enrichedOrders.filter((o) => !o.deliveryPartnerId && ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED'].includes(o.status)).length,
          outForDelivery: enrichedOrders.filter((o) => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)).length,
          delayed: enrichedOrders.filter((o) => o.isDelayed).length,
          ridersOnline: riders.filter((r) => r.riderProfile?.isOnline).length,
          ridersBusy: busyRiderIds.size,
          ridersOffline: riders.filter((r) => !r.riderProfile?.isOnline).length,
        },
        orders: enrichedOrders,
        riders: riders.map((r) => ({
          _id: String(r._id),
          name: r.name,
          phone: r.phone,
          isOnline: Boolean(r.riderProfile?.isOnline),
          isBusy: busyRiderIds.has(String(r._id)),
          vehicleType: r.riderProfile?.vehicleType || 'EV',
          verificationStatus: r.riderProfile?.verificationStatus || 'PENDING',
          currentLocation: r.riderProfile?.currentLocation || null,
        })),
        stores,
      },
    });
  })
);

// Authorized Manual Rider Assignment / Reassignment
router.post(
  '/orders/:id/assign-rider',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const riderId = String(req.body.riderId || '');
    if (!riderId) throw new AppError('riderId is required', 400);
    const [order, rider, cfg] = await Promise.all([
      Order.findById(req.params.id),
      User.findOne({ _id: riderId, role: 'DELIVERY_PARTNER', isActive: true, 'riderProfile.verificationStatus': 'VERIFIED' }),
      PlatformConfig.findOne({ key: 'global' }).lean(),
    ]);
    if (!order) throw new AppError('Order not found', 404);
    if (!rider) throw new AppError('Verified active delivery partner not found', 404);

    order.deliveryPartnerId = rider._id as any;
    if (['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED'].includes(order.status)) {
      order.status = 'ASSIGNED';
      order.statusHistory.push({
        status: 'ASSIGNED',
        timestamp: new Date(),
        note: `Manually assigned to ${rider.name} by ${req.user!.name}`,
        actorId: req.user!.userId as any,
        actorRole: req.user!.role,
      });
    }
    await order.save();

    const basePayout = cfg?.riderBasePayoutPaise ?? 3500;
    const perKm = cfg?.riderPerKmPaise ?? 800;
    const computedPayout = basePayout + Math.round((order.distanceKm || 0) * perKm);

    await Delivery.findOneAndUpdate(
      { orderId: order._id },
      {
        orderId: order._id,
        storeId: order.storeId,
        customerId: order.customerId,
        deliveryPartnerId: rider._id,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
        payoutPaise: computedPayout,
      },
      { upsert: true, new: true }
    );

    const assignPayload = {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      storeId: String(order.storeId),
      deliveryPartnerId: String(rider._id),
      status: order.status,
      timestamp: new Date().toISOString(),
    };
    emitToOrder(String(order._id), 'order:updated', assignPayload);
    emitToUser(String(order.customerId), 'order:updated', assignPayload);
    emitToStore(String(order.storeId), 'order:updated', assignPayload);
    emitToUser(String(rider._id), 'order:updated', assignPayload);
    emitToAdmin('order:updated', assignPayload);

    await createNotification({
      userId: String(rider._id),
      title: `Order assigned: ${order.orderNumber}`,
      message: `Operations assigned order ${order.orderNumber} to you.`,
      type: 'DELIVERY',
    });

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ADMIN_ASSIGN_RIDER',
      entity: 'Order',
      entityId: String(order._id),
      metadata: { orderNumber: order.orderNumber, riderId, riderName: rider.name },
    });

    res.json({ success: true, data: order });
  })
);

// Data-Backed AI Business & Risk Insights (strictly real MongoDB evidence)
router.get(
  '/ai-insights',
  asyncHandler(async (_req, res) => {
    const [
      lowStockCount,
      outOfStockCount,
      pendingRefunds,
      pendingApps,
      pendingEnquiries,
      cancelledOrders,
      failedPayments,
      highCodOrders,
      delayedOrders,
    ] = await Promise.all([
      Inventory.countDocuments({ $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      Inventory.countDocuments({ availableQty: { $lte: 0 } }),
      Refund.countDocuments({ status: 'PENDING' }),
      DeliveryPartnerApplication.countDocuments({ applicationStatus: { $in: ['PENDING_REVIEW', 'DOCUMENT_VERIFICATION'] } }),
      StorePartnerEnquiry.countDocuments({ status: { $in: ['NEW', 'CONTACTED'] } }),
      Order.countDocuments({ status: 'CANCELLED', createdAt: { $gte: new Date(Date.now() - 7 * 86400_000) } }),
      Payment.countDocuments({ status: 'FAILED', createdAt: { $gte: new Date(Date.now() - 7 * 86400_000) } }),
      Order.countDocuments({ paymentMethod: 'COD', 'pricing.grandTotalPaise': { $gte: 250000 } }),
      Order.countDocuments({
        status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'OUT_FOR_DELIVERY'] },
        createdAt: { $lt: new Date(Date.now() - 45 * 60_000) },
      }),
    ]);

    const insights: Array<{
      id: string;
      severity: 'HIGH' | 'MEDIUM' | 'LOW';
      category: string;
      title: string;
      evidence: string;
      impact: string;
      recommendation: string;
      targetTab: string;
    }> = [];

    if (outOfStockCount > 0 || lowStockCount > 0) {
      insights.push({
        id: 'inv-risk',
        severity: outOfStockCount > 5 ? 'HIGH' : 'MEDIUM',
        category: 'Inventory',
        title: `${lowStockCount} SKU(s) at or below reorder threshold`,
        evidence: `${outOfStockCount} completely out of stock across active stores.`,
        impact: 'Risk of lost conversions and partial order cancellations.',
        recommendation: 'Review Low-Stock Alerts and coordinate replenishment with store managers.',
        targetTab: 'lowstock',
      });
    }
    if (delayedOrders > 0) {
      insights.push({
        id: 'sla-delay',
        severity: 'HIGH',
        category: 'Operations',
        title: `${delayedOrders} active order(s) exceeding 45-min SLA`,
        evidence: 'Orders remain unfulfilled beyond standard store prep + travel threshold.',
        impact: 'Elevated cancellation risk and customer support escalations.',
        recommendation: 'Open Live Operations to inspect bottleneck stages and reassign riders if needed.',
        targetTab: 'liveops',
      });
    }
    if (pendingRefunds > 0) {
      insights.push({
        id: 'refund-queue',
        severity: 'MEDIUM',
        category: 'Finance',
        title: `${pendingRefunds} pending customer refund request(s)`,
        evidence: 'Refund ledger entries awaiting admin verification and wallet credit.',
        impact: 'Delayed resolution lowers repeat purchase trust.',
        recommendation: 'Inspect and process eligible refunds inside Payments & Payouts.',
        targetTab: 'payments',
      });
    }
    if (pendingApps > 0 || pendingEnquiries > 0) {
      insights.push({
        id: 'partner-queue',
        severity: 'LOW',
        category: 'Growth',
        title: `${pendingApps} rider application(s) & ${pendingEnquiries} store enquiry(ies) awaiting review`,
        evidence: 'Open recruitment submissions waiting for verification.',
        impact: 'Onboarding approved partners expands delivery capacity and catalogue reach.',
        recommendation: 'Review documents and provision approved partners in Partner Recruitment.',
        targetTab: 'recruitment',
      });
    }
    if (failedPayments > 0 || highCodOrders > 0) {
      insights.push({
        id: 'risk-payment',
        severity: failedPayments >= 3 ? 'HIGH' : 'MEDIUM',
        category: 'Risk',
        title: `${failedPayments} failed payment(s) & ${highCodOrders} high-value COD order(s)`,
        evidence: 'Recorded in the last 7 days / active orders ≥ ₹2,500 COD.',
        impact: 'Potential payment friction or elevated COD rejection exposure.',
        recommendation: 'Audit flagged orders before dispatch; do not auto-suspend without human review.',
        targetTab: 'orders',
      });
    }
    if (cancelledOrders > 0) {
      insights.push({
        id: 'cancel-trend',
        severity: cancelledOrders >= 5 ? 'MEDIUM' : 'LOW',
        category: 'Retention',
        title: `${cancelledOrders} order cancellation(s) in the last 7 days`,
        evidence: 'Tracked directly from MongoDB Order status records.',
        impact: 'Signals stock gaps, SLA delays, or customer checkout errors.',
        recommendation: 'Filter Orders by Cancelled and inspect audit history.',
        targetTab: 'orders',
      });
    }

    res.json({ success: true, data: { generatedAt: new Date(), insights } });
  })
);

// Finance & Reconciliation Summary (integer paise)
router.get(
  '/finance/summary',
  asyncHandler(async (_req, res) => {
    const [orders, refunds, payouts, failedPaymentsCount] = await Promise.all([
      Order.find({ status: { $nin: ['PAYMENT_FAILED', 'CANCELLED'] } })
        .select('pricing paymentMethod paymentStatus')
        .lean(),
      Refund.find().select('amountPaise status').lean(),
      RiderPayout.find().select('amountPaise status').lean(),
      Payment.countDocuments({ status: 'FAILED' }),
    ]);

    const gmvPaise = orders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const commissionPaise = orders.reduce((s, o) => s + (o.pricing.commissionPaise || 0), 0);
    const deliveryFeePaise = orders.reduce((s, o) => s + (o.pricing.deliveryFeePaise || 0), 0);
    const platformFeePaise = orders.reduce((s, o) => s + (o.pricing.platformFeePaise || 0), 0);
    const taxPaise = orders.reduce((s, o) => s + (o.pricing.taxPaise || 0), 0);
    const netRevenuePaise = commissionPaise + platformFeePaise;
    const processedRefundsPaise = refunds.filter((r) => r.status === 'PROCESSED').reduce((s, r) => s + r.amountPaise, 0);
    const pendingRefundsPaise = refunds.filter((r) => r.status === 'PENDING').reduce((s, r) => s + r.amountPaise, 0);
    const completedPayoutsPaise = payouts.filter((p) => p.status === 'COMPLETED').reduce((s, p) => s + p.amountPaise, 0);
    const pendingPayoutsPaise = payouts.filter((p) => p.status !== 'COMPLETED').reduce((s, p) => s + p.amountPaise, 0);
    const storePayablePaise = Math.max(0, gmvPaise - commissionPaise - deliveryFeePaise - platformFeePaise - processedRefundsPaise);

    res.json({
      success: true,
      data: {
        gmvPaise,
        commissionPaise,
        deliveryFeePaise,
        platformFeePaise,
        taxPaise,
        netRevenuePaise,
        storePayablePaise,
        completedPayoutsPaise,
        pendingPayoutsPaise,
        processedRefundsPaise,
        pendingRefundsPaise,
        failedPaymentsCount,
        totalValidOrders: orders.length,
      },
    });
  })
);

// Inventory Intelligence Overview
router.get(
  '/inventory/overview',
  asyncHandler(async (_req, res) => {
    const soon = new Date(Date.now() + 14 * 86400_000);
    const [totalSkus, lowStockSkus, outOfStockSkus, nearExpiryBatches, invAgg] = await Promise.all([
      Inventory.countDocuments(),
      Inventory.countDocuments({ $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      Inventory.countDocuments({ availableQty: { $lte: 0 } }),
      InventoryBatch.countDocuments({ expiryDate: { $lte: soon }, quantity: { $gt: 0 } }),
      Inventory.aggregate([
        { $group: { _id: null, valuePaise: { $sum: { $multiply: ['$availableQty', '$sellingPricePaise'] } } } },
      ]),
    ]);
    res.json({
      success: true,
      data: {
        totalSkus,
        lowStockSkus,
        outOfStockSkus,
        nearExpiryBatches,
        inventoryValuePaise: invAgg[0]?.valuePaise || 0,
      },
    });
  })
);

// Security Center Overview & Session Revocation
router.get(
  '/security/overview',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    const since24h = new Date(Date.now() - 86_400_000);
    const [adminUsers, recentLogins, failedLogins, failedLogins24h, tokenReuseAlerts, lockedAccounts, sessionAgg, sensitiveActions] = await Promise.all([
      User.find({ role: { $in: ['SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT'] }, deletedAt: null })
        .select('name email role isActive mfaEnabled updatedAt')
        .lean(),
      AuditLog.find({ action: 'AUTH_LOGIN' }).sort({ createdAt: -1 }).limit(20).lean(),
      AuditLog.countDocuments({ action: { $regex: /AUTH_LOGIN_FAILED|AUTH_ACCOUNT_LOCKED|AUTH_TOKEN_REUSE_DETECTED|FAIL/i } }),
      AuditLog.countDocuments({ action: { $in: ['AUTH_LOGIN_FAILED', 'AUTH_ACCOUNT_LOCKED'] }, createdAt: { $gte: since24h } }),
      AuditLog.countDocuments({ action: 'AUTH_TOKEN_REUSE_DETECTED' }),
      User.countDocuments({ lockUntil: { $gt: new Date() }, deletedAt: null }),
      User.aggregate([
        { $match: { deletedAt: null } },
        { $project: { cnt: { $size: { $ifNull: ['$refreshTokens', []] } } } },
        { $group: { _id: null, total: { $sum: '$cnt' } } },
      ]),
      AuditLog.find({
        action: {
          $in: [
            'PLATFORM_CONFIG_UPDATE',
            'USER_STATUS_UPDATE',
            'STORE_UPDATE',
            'ADMIN_ORDER_CANCELLED',
            'ADMIN_ASSIGN_RIDER',
            'SESSION_REVOKED',
            'AUTH_ACCOUNT_LOCKED',
            'AUTH_TOKEN_REUSE_DETECTED',
            'RIDER_GPS_MISMATCH',
          ],
        },
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);
    res.json({
      success: true,
      data: {
        adminUsers,
        recentLogins,
        failedLogins,
        failedLogins24h,
        tokenReuseAlerts,
        lockedAccounts,
        activeSessionsCount: sessionAgg[0]?.total || 0,
        mfaAdoptedCount: adminUsers.filter((u: any) => Boolean(u.mfaEnabled)).length,
        sensitiveActions,
      },
    });
  })
);

router.post(
  '/security/revoke-sessions/:userId',
  authorize('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const target = await User.findByIdAndUpdate(req.params.userId, { refreshTokens: [] }, { new: true }).select('email name');
    if (!target) throw new AppError('User not found', 404);
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SESSION_REVOKED',
      entity: 'User',
      entityId: String(target._id),
      metadata: { targetEmail: target.email },
    });
    res.json({ success: true, data: { revoked: true, email: target.email } });
  })
);

// Admin Notifications Feed
router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const list = await Notification.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).limit(30).lean();
    res.json({ success: true, data: { notifications: list, unreadCount: list.filter((n) => !n.isRead).length } });
  })
);

router.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user!.userId, isRead: false }, { isRead: true });
    res.json({ success: true, data: { updated: true, unreadCount: 0 } });
  })
);

router.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) throw new AppError('Notification not found', 404);
    const unreadCount = await Notification.countDocuments({ userId: req.user!.userId, isRead: false });
    res.json({ success: true, data: { _id: String(updated._id), isRead: true, unreadCount } });
  })
);

// Broadcast notifications
router.post(
  '/notifications/broadcast',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { title, message, targetRole = 'CUSTOMER' } = req.body;
    if (!title || !message) throw new AppError('Title and message are required', 400);
    const users = await User.find({ role: targetRole, isActive: true }).select('_id').limit(200).lean();
    await Promise.all(
      users.map((u) => createNotification({ userId: String(u._id), title, message, type: 'PROMO' }))
    );
    res.json({ success: true, data: { sentCount: users.length } });
  })
);

// Audit Logs
router.get('/audit-logs', asyncHandler(async (_req, res) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(120).lean();
  res.json({ success: true, data: logs });
}));

// Platform Configuration (SUPER_ADMIN ONLY for mutations!)
router.get('/config', asyncHandler(async (_req, res) => {
  let cfg = await PlatformConfig.findOne({ key: 'global' }).lean();
  if (!cfg) cfg = (await PlatformConfig.create({ key: 'global' })).toObject();
  res.json({ success: true, data: cfg });
}));

router.patch(
  '/config',
  authorize('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of [
      'cityName',
      'defaultCommissionPercent',
      'defaultDeliveryFeePaise',
      'freeDeliveryThresholdPaise',
      'platformFeePaise',
      'codEnabled',
      'maxCodOrderPaise',
      'reservationExpiryMinutes',
      'riderBasePayoutPaise',
      'riderPerKmPaise',
      'maintenanceMode',
    ]) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    const cfg = await PlatformConfig.findOneAndUpdate({ key: 'global' }, allowed, { upsert: true, new: true }).lean();
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'PLATFORM_CONFIG_UPDATE',
      entity: 'PlatformConfig',
      entityId: 'global',
      metadata: allowed,
    });
    res.json({ success: true, data: cfg });
  })
);

export default router;

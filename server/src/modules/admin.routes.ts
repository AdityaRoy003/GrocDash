import { Router } from 'express';
import { couponSchema } from '@grocdash/validation';
import {
  User,
  Store,
  Product,
  Category,
  Brand,
  Inventory,
  Order,
  Payment,
  Refund,
  Coupon,
  DeliveryZone,
  SupportTicket,
  AuditLog,
  PlatformConfig,
  Wallet,
  WalletTransaction,
  RiderPayout,
  RiderIncentive,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, parsePagination, slugify } from '../utils/helpers.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';
import { triggerPriceDropAlerts } from '../services/inventory.service.js';
import { transitionOrderStatus } from './order.routes.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT'));

// Real DB Overview KPIs & Charts
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      totalOrders,
      totalCustomers,
      activeStores,
      activeRiders,
      pendingOrders,
      cancelledOrders,
      pendingRefunds,
      lowStockAlerts,
      orders,
      stores,
      categories,
    ] = await Promise.all([
      Order.countDocuments(),
      User.countDocuments({ role: 'CUSTOMER', deletedAt: null }),
      Store.countDocuments({ isActive: true, verificationStatus: 'VERIFIED' }),
      User.countDocuments({ role: 'DELIVERY_PARTNER', isActive: true, 'riderProfile.isOnline': true }),
      Order.countDocuments({ status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED'] } }),
      Order.countDocuments({ status: 'CANCELLED' }),
      Refund.countDocuments({ status: 'PENDING' }),
      Inventory.countDocuments({ $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      Order.find({ status: { $nin: ['PAYMENT_FAILED'] } }).sort({ createdAt: -1 }).limit(300).lean(),
      Store.find().select('name code address verificationStatus currentActiveOrders').lean(),
      Category.find().select('name slug').lean(),
    ]);

    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const gmvPaise = validOrders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const netRevenuePaise = validOrders.reduce((s, o) => s + (o.pricing.commissionPaise || 0) + (o.pricing.platformFeePaise || 0), 0);
    const avgOrderValuePaise = validOrders.length ? Math.round(gmvPaise / validOrders.length) : 0;

    // Repeat purchase rate
    const customerCounts = new Map<string, number>();
    for (const o of validOrders) {
      const id = String(o.customerId);
      customerCounts.set(id, (customerCounts.get(id) || 0) + 1);
    }
    const repeatCustomers = Array.from(customerCounts.values()).filter((c) => c > 1).length;
    const repeatRatePercent = customerCounts.size ? Math.round((repeatCustomers / customerCounts.size) * 100) : 0;
    const cancellationRatePercent = totalOrders ? Math.round((cancelledOrders / totalOrders) * 100) : 0;

    // Daily GMV trend (14 days)
    const trendMap = new Map<string, { date: string; gmvPaise: number; revenuePaise: number; orders: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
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

    // Category performance from product count + category map
    const catPerformance = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$categoryId', productCount: { $sum: 1 } } },
      { $sort: { productCount: -1 } },
      { $limit: 8 },
    ]);
    const catNameMap = new Map(categories.map((c) => [String(c._id), c.name]));

    // Simple fraud monitoring flags (high value COD or rapid cancellations)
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
        kpis: {
          totalOrders,
          gmvPaise,
          netRevenuePaise,
          totalCustomers,
          activeStores,
          activeRiders,
          pendingOrders,
          cancelledOrders,
          pendingRefunds,
          lowStockAlerts,
          avgOrderValuePaise,
          repeatRatePercent,
          cancellationRatePercent,
        },
        revenueTrend: Array.from(trendMap.values()),
        storePerformance: Array.from(storePerfMap.values()),
        categoryBreakdown: catPerformance.map((c) => ({
          name: catNameMap.get(String(c._id)) || 'Other',
          productCount: c.productCount,
        })),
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
    const update: Record<string, unknown> = {};
    if (typeof isActive === 'boolean') update.isActive = isActive;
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
    for (const k of ['name', 'description', 'mrpPaise', 'sellingPricePaise', 'isActive', 'isFeatured', 'isTrending', 'isBestseller']) {
      if (req.body[k] !== undefined) (product as any)[k] = req.body[k];
    }
    await product.save();
    if (req.body.sellingPricePaise && req.body.sellingPricePaise < oldPrice) {
      await Inventory.updateMany({ productId: product._id }, { sellingPricePaise: req.body.sellingPricePaise });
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
    const refund = await Refund.findById(req.params.id);
    if (!refund || refund.status !== 'PENDING') throw new AppError('Pending refund not found', 404);

    refund.status = 'PROCESSED';
    refund.processedBy = req.user!.userId as any;
    refund.providerRefundId = `rfnd_${Date.now()}`;
    await refund.save();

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
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true }).lean();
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
    const zone = await DeliveryZone.create(req.body);
    res.status(201).json({ success: true, data: zone });
  })
);

router.patch(
  '/zones/:id',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of ['name', 'pincodes', 'radiusKm', 'baseDeliveryFeePaise', 'freeDeliveryThresholdPaise', 'platformFeePaise', 'surgeMultiplier', 'isActive']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    const zone = await DeliveryZone.findByIdAndUpdate(req.params.id, allowed, { new: true }).lean();
    if (!zone) throw new AppError('Delivery zone not found', 404);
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
  const tickets = await SupportTicket.find().populate('userId', 'name email').sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: tickets });
}));

router.post(
  '/tickets/:id/reply',
  asyncHandler(async (req, res) => {
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) throw new AppError('Ticket not found', 404);
    ticket.messages.push({
      senderId: req.user!.userId as any,
      senderRole: req.user!.role,
      senderName: req.user!.name,
      text: String(req.body.text || ''),
      createdAt: new Date(),
    });
    if (req.body.status) ticket.status = req.body.status;
    await ticket.save();
    await createNotification({
      userId: String(ticket.userId),
      title: `Reply on ticket ${ticket.ticketNumber}`,
      message: String(req.body.text || '').slice(0, 120),
      type: 'SYSTEM',
      link: '/profile',
    });
    res.json({ success: true, data: ticket });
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

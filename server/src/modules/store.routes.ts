import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { inventoryAdjustSchema } from '@grocdash/validation';
import {
  Store,
  StoreEmployee,
  Inventory,
  InventoryBatch,
  Product,
  Order,
  Delivery,
  User,
  Notification,
  PlatformConfig,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, parsePagination } from '../utils/helpers.js';
import { transitionOrderStatus } from './order.routes.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';
import { emitToUser, emitToStore } from '../sockets/index.js';
import { triggerPriceDropAlerts } from '../services/inventory.service.js';

const router = Router();

router.use(authenticate, authorize('STORE_MANAGER', 'STORE_STAFF', 'ADMIN', 'SUPER_ADMIN'));

async function resolveStoreId(req: any): Promise<string> {
  const fromQuery = req.query.storeId || req.body?.storeId;
  if ((req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN') && fromQuery) {
    return String(fromQuery);
  }
  if (req.user.storeId) return String(req.user.storeId);
  const store = await Store.findOne({ isActive: true }).select('_id').lean();
  if (!store) throw new AppError('No store assigned to this account', 404);
  return String(store._id);
}

router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const store = await Store.findById(storeId).lean();
    if (!store) throw new AppError('Store not found', 404);
    res.json({ success: true, data: store });
  })
);

router.patch(
  '/profile',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const allowed: Record<string, unknown> = {};
    for (const k of ['name', 'phone', 'prepTimeMinutes', 'serviceRadiusKm', 'operatingHours', 'serviceablePincodes', 'maxConcurrentOrders']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    const store = await Store.findByIdAndUpdate(storeId, allowed, { new: true }).lean();
    res.json({ success: true, data: store });
  })
);

// Open / Pause store accepting orders
router.patch(
  '/status',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const isActive = Boolean(req.body.isActive);
    const store = await Store.findByIdAndUpdate(storeId, { isActive }, { new: true }).lean();
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: isActive ? 'STORE_OPENED' : 'STORE_PAUSED',
      entity: 'Store',
      entityId: storeId,
    });
    res.json({ success: true, data: store });
  })
);

// Master catalog products not yet stocked at this store
router.get(
  '/catalog/available',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const q = String(req.query.q || '').trim();
    const existing = await Inventory.find({ storeId }).select('productId variantSku').lean();
    const stockedSet = new Set(existing.map((e) => `${e.productId}:${e.variantSku}`));

    const filter: any = { isActive: true, deletedAt: null };
    if (q) filter.name = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const products = await Product.find(filter).populate('categoryId brandId', 'name').limit(40).lean();

    const available = products.map((p: any) => ({
      _id: String(p._id),
      name: p.name,
      unitLabel: p.unitLabel,
      image: p.images?.[0],
      category: p.categoryId?.name,
      brand: p.brandId?.name,
      variants: (p.variants || []).map((v: any) => ({
        ...v,
        alreadyStocked: stockedSet.has(`${p._id}:${v.sku}`),
      })),
    }));
    res.json({ success: true, data: available });
  })
);

// Add a product/SKU from master catalog into this store's inventory
router.post(
  '/inventory/add-product',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const { productId, variantSku, availableQty = 20, sellingPricePaise, mrpPaise, aisle = 'A1', lowStockThreshold = 6 } = req.body;
    const product = await Product.findById(productId).lean();
    if (!product) throw new AppError('Product not found', 404);
    const variant = product.variants.find((v) => v.sku === variantSku) || product.variants[0];
    if (!variant) throw new AppError('Variant SKU not found', 404);

    const inv = await Inventory.findOneAndUpdate(
      { storeId, productId, variantSku: variant.sku },
      {
        availableQty: Math.max(0, Number(availableQty) || 0),
        reservedQty: 0,
        lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 6),
        mrpPaise: Number(mrpPaise) || variant.mrpPaise,
        sellingPricePaise: Number(sellingPricePaise) || variant.sellingPricePaise,
        aisle: String(aisle || 'A1').toUpperCase().slice(0, 8),
        isAvailable: true,
      },
      { upsert: true, new: true }
    );
    res.status(201).json({ success: true, data: inv });
  })
);

// Quick In-Stock / Out-of-Stock toggle
router.patch(
  '/inventory/:id/toggle',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const inv = await Inventory.findOneAndUpdate(
      { _id: req.params.id, storeId },
      { isAvailable: Boolean(req.body.isAvailable) },
      { new: true }
    ).lean();
    if (!inv) throw new AppError('Inventory item not found', 404);
    res.json({ success: true, data: inv });
  })
);

// Dedicated Batches & Expiry management
router.get(
  '/batches',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const batches = await InventoryBatch.find({ storeId })
      .populate('productId', 'name unitLabel')
      .sort({ expiryDate: 1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: batches });
  })
);

router.post(
  '/batches/:batchId/writeoff',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const batch = await InventoryBatch.findOne({ _id: req.params.batchId, storeId });
    if (!batch) throw new AppError('Batch not found', 404);
    const qty = Math.min(batch.remainingQty, Math.max(1, Number(req.body.qty) || batch.remainingQty));
    batch.remainingQty -= qty;
    await batch.save();
    await Inventory.findOneAndUpdate(
      { storeId, productId: batch.productId, variantSku: batch.variantSku },
      { $inc: { availableQty: -qty } }
    );
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'BATCH_WRITEOFF',
      entity: 'InventoryBatch',
      entityId: String(batch._id),
      metadata: { qty, batchNumber: batch.batchNumber, reason: req.body.reason || 'Expired/Damaged' },
    });
    res.json({ success: true, data: batch });
  })
);

// Notifications & Password change
router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const list = await Notification.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).limit(40).lean();
    res.json({ success: true, data: { notifications: list, unreadCount: list.filter((n) => !n.isRead).length } });
  })
);

router.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user!.userId, isRead: false }, { isRead: true });
    res.json({ success: true, data: { updated: true } });
  })
);

router.post(
  '/change-password',
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new AppError('New password must be at least 8 characters with a letter and number.', 400);
    }
    const user = await User.findById(req.user!.userId).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404);
    const ok = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
    if (!ok) throw new AppError('Current password is incorrect.', 400);
    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.', data: { updated: true } });
  })
);

// Update / remove store employee
router.patch(
  '/employees/:empId',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const allowed: Record<string, unknown> = {};
    if (typeof req.body.isActive === 'boolean') allowed.isActive = req.body.isActive;
    if (req.body.shift) allowed.shift = String(req.body.shift);
    if (req.body.role === 'STORE_MANAGER' || req.body.role === 'STORE_STAFF') allowed.role = req.body.role;
    const emp = await StoreEmployee.findOneAndUpdate({ _id: req.params.empId, storeId }, allowed, { new: true })
      .populate('userId', 'name email phone role isActive')
      .lean();
    if (!emp) throw new AppError('Employee not found', 404);
    res.json({ success: true, data: emp });
  })
);

router.delete(
  '/employees/:empId',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    await StoreEmployee.findOneAndDelete({ _id: req.params.empId, storeId });
    res.json({ success: true, data: { deleted: true } });
  })
);

// Inventory list with low-stock and expiry highlights
router.get(
  '/inventory',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 30, 100);
    const filter: any = { storeId };
    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: ['$availableQty', '$lowStockThreshold'] };
    }
    const [rows, total] = await Promise.all([
      Inventory.find(filter)
        .populate('productId', 'name slug images unitLabel categoryId brandId sellingPricePaise mrpPaise')
        .sort({ availableQty: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Inventory.countDocuments(filter),
    ]);

    const batches = await InventoryBatch.find({ storeId }).sort({ expiryDate: 1 }).limit(100).lean();
    const soonExpiring = batches.filter((b) => b.expiryDate && b.expiryDate.getTime() - Date.now() < 14 * 86400_000);

    res.json({
      success: true,
      data: { items: rows, batches, soonExpiringCount: soonExpiring.length },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

router.post(
  '/inventory/adjust',
  validate(inventoryAdjustSchema),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const { productId, variantSku, delta, sellingPricePaise, mrpPaise, lowStockThreshold, reason, batchNumber, expiryDate } = req.body;

    const inv = await Inventory.findOne({ storeId, productId, variantSku });
    if (!inv) throw new AppError('Inventory record not found for this store/SKU', 404);

    const newQty = Math.max(0, inv.availableQty + delta);
    inv.availableQty = newQty;
    if (lowStockThreshold !== undefined) inv.lowStockThreshold = lowStockThreshold;
    const oldPrice = inv.sellingPricePaise;
    if (sellingPricePaise) inv.sellingPricePaise = sellingPricePaise;
    if (mrpPaise) inv.mrpPaise = mrpPaise;
    await inv.save();

    if (sellingPricePaise && sellingPricePaise < oldPrice) {
      await Product.findByIdAndUpdate(productId, { sellingPricePaise });
      await triggerPriceDropAlerts(productId, sellingPricePaise);
    }

    if (delta > 0 && batchNumber) {
      await InventoryBatch.create({
        storeId,
        productId,
        variantSku,
        batchNumber,
        quantity: delta,
        remainingQty: delta,
        expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      });
    }

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'INVENTORY_ADJUST',
      entity: 'Inventory',
      entityId: String(inv._id),
      metadata: { delta, newQty, reason, sellingPricePaise },
    });

    emitToStore(storeId, 'inventory:low_stock', { storeId, productId, productName: variantSku, availableQty: newQty });
    res.json({ success: true, data: inv });
  })
);

// Incoming & active store orders
router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const filter: any = { storeId };
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = String(req.query.status);
    }
    const orders = await Order.find(filter)
      .populate('customerId', 'name phone email')
      .populate('deliveryPartnerId', 'name phone')
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();
    res.json({ success: true, data: orders });
  })
);

router.post(
  '/orders/:orderId/status',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const order = await Order.findOne({ _id: req.params.orderId, storeId });
    if (!order) throw new AppError('Order not found for this store', 404);

    const { status, note } = req.body;
    const allowedStoreTargets = ['ACCEPTED', 'PICKING', 'PACKED', 'CANCELLED'];
    if (!allowedStoreTargets.includes(status)) {
      throw new AppError('Stores can only set ACCEPTED, PICKING, PACKED, or CANCELLED', 400);
    }

    const updated = await transitionOrderStatus({
      orderId: String(order._id),
      targetStatus: status,
      note: note || `Updated by store (${req.user!.name})`,
      actorId: req.user!.userId,
      actorRole: req.user!.role,
    });

    // When packed, create Delivery record & notify online verified riders!
    if (status === 'PACKED') {
      const config = await PlatformConfig.findOne({ key: 'global' }).lean();
      const basePayout = config?.riderBasePayoutPaise ?? 3500;
      const perKm = config?.riderPerKmPaise ?? 800;
      const dist = order.distanceKm || 2.5;
      const payoutPaise = basePayout + Math.round(dist * perKm);

      const delivery = await Delivery.findOneAndUpdate(
        { orderId: order._id },
        {
          storeId: order.storeId,
          customerId: order.customerId,
          status: 'OFFERED',
          distanceKm: dist,
          payoutPaise,
        },
        { upsert: true, new: true }
      );

      const store = await Store.findById(storeId).select('name').lean();
      const onlineRiders = await User.find({
        role: 'DELIVERY_PARTNER',
        isActive: true,
        'riderProfile.isOnline': true,
        'riderProfile.verificationStatus': 'VERIFIED',
      })
        .select('_id')
        .lean();

      for (const r of onlineRiders) {
        emitToUser(String(r._id), 'delivery:assigned', {
          deliveryId: String(delivery._id),
          orderId: String(order._id),
          orderNumber: order.orderNumber,
          storeName: store?.name || 'GrocDash Store',
          payoutPaise,
          distanceKm: dist,
        });
      }

      await createNotification({
        userId: String(order.customerId),
        title: `Order ${order.orderNumber} is packed!`,
        message: 'A delivery partner is being assigned to pick up your groceries.',
        type: 'ORDER',
        link: `/orders/${order._id}`,
      });
    } else if (status === 'ACCEPTED') {
      await createNotification({
        userId: String(order.customerId),
        title: `Store accepted ${order.orderNumber}`,
        message: 'Our team is preparing your items fresh from the aisle.',
        type: 'ORDER',
        link: `/orders/${order._id}`,
      });
    }

    res.json({ success: true, data: updated });
  })
);

// Picking checklist toggle & out-of-stock/substitution handling
router.patch(
  '/orders/:orderId/items/:variantSku',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const order = await Order.findOne({ _id: req.params.orderId, storeId });
    if (!order) throw new AppError('Order not found', 404);
    const item = order.items.find((i) => i.variantSku === req.params.variantSku);
    if (!item) throw new AppError('Order item not found', 404);

    if (typeof req.body.picked === 'boolean') item.picked = req.body.picked;
    if (req.body.status && ['ACTIVE', 'OUT_OF_STOCK', 'SUBSTITUTED'].includes(req.body.status)) {
      item.status = req.body.status;
    }
    if (req.body.substitutedWith) item.substitutedWith = String(req.body.substitutedWith);
    await order.save();
    res.json({ success: true, data: order });
  })
);

// Store employees management
router.get(
  '/employees',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const staff = await StoreEmployee.find({ storeId }).populate('userId', 'name email phone role isActive').lean();
    res.json({ success: true, data: staff });
  })
);

router.post(
  '/employees',
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const { name, email, password, role = 'STORE_STAFF', shift = 'Morning' } = req.body;
    if (!name || !email || !password) throw new AppError('Name, email and password are required', 400);
    let user = await User.findOne({ email: String(email).toLowerCase() });
    if (!user) {
      user = await User.create({
        name,
        email: String(email).toLowerCase(),
        passwordHash: await bcrypt.hash(password, 10),
        role: role === 'STORE_MANAGER' ? 'STORE_MANAGER' : 'STORE_STAFF',
        storeId,
        isEmailVerified: true,
      });
    }
    const emp = await StoreEmployee.findOneAndUpdate(
      { storeId, userId: user._id },
      { role: role === 'STORE_MANAGER' ? 'STORE_MANAGER' : 'STORE_STAFF', shift, isActive: true },
      { upsert: true, new: true }
    ).populate('userId', 'name email phone role');
    res.status(201).json({ success: true, data: emp });
  })
);

// Store real DB sales analytics
router.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const storeId = await resolveStoreId(req);
    const mongooseStoreId = (await Store.findById(storeId).select('_id').lean())?._id;
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000);

    const [orders, lowStockCount, totalSkus] = await Promise.all([
      Order.find({ storeId: mongooseStoreId, status: { $nin: ['PAYMENT_FAILED'] } }).sort({ createdAt: -1 }).lean(),
      Inventory.countDocuments({ storeId, $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      Inventory.countDocuments({ storeId }),
    ]);

    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const totalRevenuePaise = validOrders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const deliveredOrders = validOrders.filter((o) => o.status === 'DELIVERED').length;
    const pendingOrders = validOrders.filter((o) => ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED'].includes(o.status)).length;

    // Daily trend for last 7 days
    const dailyMap = new Map<string, { date: string; revenuePaise: number; orders: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, revenuePaise: 0, orders: 0 });
    }
    const productSales = new Map<string, { name: string; qty: number; revenuePaise: number }>();
    for (const o of validOrders) {
      if (o.createdAt >= sevenDaysAgo) {
        const key = o.createdAt.toISOString().slice(0, 10);
        const bucket = dailyMap.get(key);
        if (bucket) {
          bucket.revenuePaise += o.pricing.grandTotalPaise;
          bucket.orders += 1;
        }
      }
      for (const item of o.items) {
        const prev = productSales.get(item.name) || { name: item.name, qty: 0, revenuePaise: 0 };
        prev.qty += item.quantity;
        prev.revenuePaise += item.lineTotalPaise;
        productSales.set(item.name, prev);
      }
    }

    const topProducts = Array.from(productSales.values()).sort((a, b) => b.revenuePaise - a.revenuePaise).slice(0, 6);

    res.json({
      success: true,
      data: {
        summary: {
          totalOrders: orders.length,
          deliveredOrders,
          pendingOrders,
          cancelledOrders: orders.length - validOrders.length,
          totalRevenuePaise,
          averageOrderValuePaise: validOrders.length ? Math.round(totalRevenuePaise / validOrders.length) : 0,
          lowStockCount,
          totalSkus,
        },
        dailySales: Array.from(dailyMap.values()),
        topProducts,
      },
    });
  })
);

export default router;

import { Router } from 'express';
import {
  LoyaltyAccount,
  LoyaltyTransaction,
  StockTransfer,
  BusinessAccount,
  Order,
  Refund,
  Product,
  Inventory,
  Recipe,
  Store,
  Wallet,
  WalletTransaction,
  StockMovement,
  PlatformConfig,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/helpers.js';
import { writeAuditLog } from '../services/notification.service.js';

const router = Router();

function computeTier(lifetimePoints: number): 'FRESH_START' | 'SILVER' | 'GOLD' | 'PLATINUM' {
  if (lifetimePoints >= 2500) return 'PLATINUM';
  if (lifetimePoints >= 1000) return 'GOLD';
  if (lifetimePoints >= 300) return 'SILVER';
  return 'FRESH_START';
}

// ==================== 1. GROCDASH REWARDS UNIVERSE ====================
router.get(
  '/rewards',
  authenticate,
  asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const validOrders = await Order.find({
      customerId: userId,
      status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'] },
    }).select('pricing.grandTotalPaise').lean();

    // 1 point per ₹20 spent on valid orders (transparent, server-calculated)
    const earnedFromOrders = Math.floor(validOrders.reduce((s, o) => s + (o.pricing?.grandTotalPaise || 0), 0) / 2000);
    const redeemedAgg = await LoyaltyTransaction.aggregate([
      { $match: { userId: req.user!.userId as any, type: 'REDEEM' } },
      { $group: { _id: null, total: { $sum: { $abs: '$points' } } } },
    ]);
    const totalRedeemed = redeemedAgg[0]?.total || 0;
    const currentBalance = Math.max(0, earnedFromOrders - totalRedeemed);
    const tier = computeTier(earnedFromOrders);

    const account = await LoyaltyAccount.findOneAndUpdate(
      { userId },
      { $set: { lifetimePoints: earnedFromOrders, pointsBalance: currentBalance, tier } },
      { new: true, upsert: true }
    ).lean();

    const history = await LoyaltyTransaction.find({ userId }).sort({ createdAt: -1 }).limit(30).lean();

    res.json({
      success: true,
      data: {
        account,
        earnRule: '1 reward point for every ₹20 spent on valid orders. 100 points = ₹10 GrocDash Wallet credit.',
        history,
      },
    });
  })
);

router.post(
  '/rewards/redeem',
  authenticate,
  asyncHandler(async (req, res) => {
    const points = Math.floor(Number(req.body.points) || 0);
    if (points < 100 || points % 100 !== 0) {
      throw new AppError('Redeem in multiples of 100 points (100 pts = ₹10 wallet credit).', 400);
    }

    const updated = await LoyaltyAccount.findOneAndUpdate(
      { userId: req.user!.userId, pointsBalance: { $gte: points } },
      { $inc: { pointsBalance: -points } },
      { new: true }
    );
    if (!updated) throw new AppError('Insufficient reward points balance.', 409);

    const creditPaise = (points / 100) * 1000; // 100 pts = ₹10 = 1000 paise
    let wallet = await Wallet.findOne({ userId: req.user!.userId });
    if (!wallet) wallet = await Wallet.create({ userId: req.user!.userId, balancePaise: 0 });
    wallet.balancePaise += creditPaise;
    await wallet.save();

    await Promise.all([
      LoyaltyTransaction.create({
        userId: req.user!.userId,
        type: 'REDEEM',
        points: -points,
        description: `Redeemed ${points} points for ₹${creditPaise / 100} Wallet credit`,
      }),
      WalletTransaction.create({
        walletId: wallet._id,
        userId: req.user!.userId,
        type: 'CREDIT',
        category: 'CASHBACK',
        amountPaise: creditPaise,
        balanceAfterPaise: wallet.balancePaise,
        description: `GrocDash Rewards redemption (${points} pts)`,
      }),
    ]);

    res.json({
      success: true,
      data: {
        redeemedPoints: points,
        creditedPaise: creditPaise,
        newPointsBalance: updated.pointsBalance,
        newWalletBalancePaise: wallet.balancePaise,
      },
    });
  })
);

// ==================== 2. PERSONAL SHOPPING DNA (REAL ORDER DATA ONLY) ====================
router.get(
  '/shopping-dna',
  authenticate,
  asyncHandler(async (req, res) => {
    const orders = await Order.find({
      customerId: req.user!.userId,
      status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
    }).lean();

    const itemCountMap = new Map<string, { name: string; count: number; totalSpentPaise: number; unitLabel: string }>();
    const packMap = new Map<string, number>();
    let totalSpentPaise = 0;

    for (const o of orders) {
      totalSpentPaise += o.pricing?.grandTotalPaise || 0;
      for (const it of o.items) {
        const cur = itemCountMap.get(it.name) || { name: it.name, count: 0, totalSpentPaise: 0, unitLabel: it.unitLabel };
        cur.count += it.quantity;
        cur.totalSpentPaise += it.lineTotalPaise || 0;
        itemCountMap.set(it.name, cur);
        if (it.unitLabel) packMap.set(it.unitLabel, (packMap.get(it.unitLabel) || 0) + it.quantity);
      }
    }

    const topProducts = Array.from(itemCountMap.values()).sort((a, b) => b.count - a.count).slice(0, 8);
    const preferredPackSizes = Array.from(packMap.entries())
      .map(([label, qty]) => ({ label, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    res.json({
      success: true,
      data: {
        orderCount: orders.length,
        avgBasketPaise: orders.length ? Math.round(totalSpentPaise / orders.length) : 0,
        topProducts,
        preferredPackSizes,
        transparencyNote: 'Computed strictly from your real order history. No sensitive preferences are inferred.',
      },
    });
  })
);

// ==================== 3. AI WEEKLY MEAL PLANNER (REAL DB RECIPES) ====================
router.post(
  '/meal-planner/weekly',
  asyncHandler(async (req, res) => {
    const vegOnly = Boolean(req.body.vegOnly);
    const recipes = await Recipe.find(vegOnly ? { isVeg: { $ne: false } } : {}).limit(14).lean();
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const plan = days.map((day, idx) => {
      const r = recipes.length ? recipes[idx % recipes.length] : null;
      return {
        day,
        recipeTitle: r?.title || 'Quick Home Meal',
        slug: r?.slug || null,
        prepTimeMinutes: r?.prepTimeMinutes || 20,
        ingredientsCount: r?.ingredients?.length || 0,
      };
    });
    res.json({
      success: true,
      data: {
        vegOnly,
        plan,
        recipesAvailable: recipes.length,
        sourceNote: 'Mapped from live GrocDash catalog recipes. Verify allergens on product labels before consuming.',
      },
    });
  })
);

// ==================== 4. MULTI-STORE STOCK TRANSFERS ====================
router.get(
  '/store/transfers',
  authenticate,
  authorize('STORE_MANAGER', 'STORE_STAFF', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const storeId = req.user!.storeId;
    const filter = storeId ? { $or: [{ fromStoreId: storeId }, { toStoreId: storeId }] } : {};
    const rows = await StockTransfer.find(filter)
      .populate('fromStoreId', 'name code')
      .populate('toStoreId', 'name code')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const stores = await Store.find({ isActive: true }).select('name code').lean();
    res.json({ success: true, data: { transfers: rows, stores } });
  })
);

router.post(
  '/store/transfers',
  authenticate,
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const { fromStoreId, toStoreId, items = [], notes } = req.body;
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'SUPER_ADMIN';
    // Strict store isolation: store managers may ONLY initiate transfers from their own assigned store
    const src = isAdmin ? (fromStoreId || req.user!.storeId) : req.user!.storeId;
    if (!isAdmin && fromStoreId && String(fromStoreId) !== String(req.user!.storeId)) {
      throw new AppError('Forbidden: you can only transfer inventory out of your assigned store.', 403);
    }
    if (!src || !toStoreId || String(src) === String(toStoreId) || !Array.isArray(items) || !items.length) {
      throw new AppError('Valid source store, destination store, and at least one item are required.', 400);
    }

    const hydrated = [];
    for (const raw of items) {
      const qty = Math.max(1, Number(raw.quantity) || 1);
      const p = raw.productId ? await Product.findById(raw.productId).select('name').lean() : null;
      hydrated.push({
        productId: raw.productId,
        variantSku: String(raw.variantSku),
        productName: p?.name || String(raw.productName || raw.variantSku),
        quantity: qty,
      });
    }

    const transfer = await StockTransfer.create({
      transferNumber: `TRF-${Date.now().toString(36).toUpperCase()}`,
      fromStoreId: src,
      toStoreId,
      requestedBy: req.user!.userId,
      items: hydrated,
      notes: notes ? String(notes).slice(0, 300) : undefined,
    });
    res.status(201).json({ success: true, data: transfer });
  })
);

router.patch(
  '/store/transfers/:id/status',
  authenticate,
  authorize('STORE_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const nextStatus = String(req.body.status || '');
    const allowedTransitions: Record<string, string[]> = {
      REQUESTED: ['APPROVED', 'CANCELLED'],
      APPROVED: ['DISPATCHED', 'CANCELLED'],
      DISPATCHED: ['RECEIVED'],
      RECEIVED: [],
      CANCELLED: [],
    };
    const transfer = await StockTransfer.findById(req.params.id);
    if (!transfer) throw new AppError('Transfer not found', 404);

    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'SUPER_ADMIN';
    if (
      !isAdmin &&
      String(transfer.fromStoreId) !== String(req.user!.storeId) &&
      String(transfer.toStoreId) !== String(req.user!.storeId)
    ) {
      throw new AppError('Forbidden: transfer does not belong to your store.', 403);
    }
    if (!(allowedTransitions[transfer.status] || []).includes(nextStatus)) {
      throw new AppError(`Invalid transfer status transition from ${transfer.status} to ${nextStatus}`, 409);
    }

    if (nextStatus === 'DISPATCHED') {
      if (!isAdmin && String(transfer.fromStoreId) !== String(req.user!.storeId)) {
        throw new AppError('Only the source store or an Admin can dispatch a transfer.', 403);
      }
      // Atomic stock decrement: fail fast with 409 if ANY item has insufficient stock (no phantom inventory!)
      const decremented: Array<{ productId: any; variantSku: string; quantity: number; qtyAfter: number }> = [];
      for (const it of transfer.items) {
        const updated = await Inventory.findOneAndUpdate(
          { storeId: transfer.fromStoreId, productId: it.productId, variantSku: it.variantSku, availableQty: { $gte: it.quantity } },
          { $inc: { availableQty: -it.quantity } },
          { new: true }
        );
        if (!updated) {
          // Roll back already decremented items in this batch
          for (const prev of decremented) {
            await Inventory.findOneAndUpdate(
              { storeId: transfer.fromStoreId, productId: prev.productId, variantSku: prev.variantSku },
              { $inc: { availableQty: prev.quantity } }
            );
          }
          throw new AppError(`Insufficient stock in source store for ${it.productName || it.variantSku}`, 409);
        }
        decremented.push({ productId: it.productId, variantSku: it.variantSku, quantity: it.quantity, qtyAfter: updated.availableQty });
      }
      for (const d of decremented) {
        await StockMovement.create({
          storeId: transfer.fromStoreId,
          productId: d.productId,
          variantSku: d.variantSku,
          type: 'TRANSFER_OUT',
          delta: -d.quantity,
          qtyAfter: d.qtyAfter,
          reason: `Dispatched transfer ${transfer.transferNumber}`,
          actorId: req.user!.userId,
        });
      }
      transfer.dispatchedAt = new Date();
    } else if (nextStatus === 'RECEIVED') {
      if (!isAdmin && String(transfer.toStoreId) !== String(req.user!.storeId)) {
        throw new AppError('Only the destination store or an Admin can confirm receipt.', 403);
      }
      for (const it of transfer.items) {
        const updated = await Inventory.findOneAndUpdate(
          { storeId: transfer.toStoreId, productId: it.productId, variantSku: it.variantSku },
          { $inc: { availableQty: it.quantity } },
          { new: true, upsert: false }
        );
        await StockMovement.create({
          storeId: transfer.toStoreId,
          productId: it.productId,
          variantSku: it.variantSku,
          type: 'TRANSFER_IN',
          delta: it.quantity,
          qtyAfter: updated?.availableQty ?? 0,
          reason: `Received transfer ${transfer.transferNumber}`,
          actorId: req.user!.userId,
        });
      }
      transfer.receivedAt = new Date();
    }

    transfer.status = nextStatus as any;
    await transfer.save();
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: `STOCK_TRANSFER_${nextStatus}`,
      entity: 'StockTransfer',
      entityId: String(transfer._id),
    });
    res.json({ success: true, data: transfer });
  })
);

// ==================== 5. B2B MARKETPLACE ACCOUNTS ====================
router.get(
  '/b2b/accounts/mine',
  authenticate,
  asyncHandler(async (req, res) => {
    const accounts = await BusinessAccount.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: accounts });
  })
);

router.post(
  '/b2b/accounts',
  authenticate,
  asyncHandler(async (req, res) => {
    const { businessName, businessType = 'RESTAURANT', gstNumber, contactName, phone, address, city, pincode } = req.body;
    if (!businessName || !contactName || !phone || !address || !city || !pincode) {
      throw new AppError('All required business fields must be completed.', 400);
    }
    const doc = await BusinessAccount.create({
      userId: req.user!.userId,
      businessName: String(businessName).trim(),
      businessType,
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : undefined,
      contactName: String(contactName).trim(),
      phone: String(phone).trim(),
      address: String(address).trim(),
      city: String(city).trim(),
      pincode: String(pincode).trim(),
    });
    res.status(201).json({ success: true, data: doc });
  })
);

router.get(
  '/admin/b2b/accounts',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    const rows = await BusinessAccount.find().populate('userId', 'name email').sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: rows });
  })
);

router.patch(
  '/admin/b2b/accounts/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowedStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];
    if (!allowedStatuses.includes(String(req.body.verificationStatus || ''))) {
      throw new AppError('Invalid verificationStatus value', 400);
    }
    const doc = await BusinessAccount.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          verificationStatus: req.body.verificationStatus,
          ...(typeof req.body.reviewNotes === 'string' ? { reviewNotes: req.body.reviewNotes.slice(0, 500) } : {}),
          ...(typeof req.body.monthlySpendingLimitPaise === 'number' && Number.isFinite(req.body.monthlySpendingLimitPaise)
            ? { monthlySpendingLimitPaise: Math.max(0, req.body.monthlySpendingLimitPaise) }
            : {}),
        },
      },
      { new: true }
    );
    if (!doc) throw new AppError('Business account not found', 404);
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: `B2B_${doc.verificationStatus}`,
      entity: 'BusinessAccount',
      entityId: String(doc._id),
    });
    res.json({ success: true, data: doc });
  })
);

// ==================== 6. FRAUD & RISK INTELLIGENCE (HUMAN REVIEW ONLY) ====================
router.get(
  '/admin/risk-alerts',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    const since30d = new Date(Date.now() - 30 * 86_400_000);
    const [repeatCancels, repeatRefunds, largeCodOrders] = await Promise.all([
      Order.aggregate([
        { $match: { status: 'CANCELLED', createdAt: { $gte: since30d } } },
        { $group: { _id: '$customerId', count: { $sum: 1 } } },
        { $match: { count: { $gte: 2 } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      ]),
      Refund.aggregate([
        { $match: { createdAt: { $gte: since30d } } },
        { $group: { _id: '$customerId', count: { $sum: 1 }, amountPaise: { $sum: '$amountPaise' } } },
        { $match: { count: { $gte: 2 } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      ]),
      Order.find({
        paymentMethod: 'COD',
        'pricing.grandTotalPaise': { $gte: 300000 },
        createdAt: { $gte: since30d },
      })
        .select('orderNumber status pricing.grandTotalPaise createdAt')
        .limit(15)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        repeatCancels: repeatCancels.map((r) => ({
          userId: String(r._id),
          name: r.user?.name || 'Customer',
          email: r.user?.email || '',
          count: r.count,
        })),
        repeatRefunds: repeatRefunds.map((r) => ({
          userId: String(r._id),
          name: r.user?.name || 'Customer',
          email: r.user?.email || '',
          count: r.count,
          amountPaise: r.amountPaise,
        })),
        largeCodOrders,
        policyNote: 'Alerts are for human review only. GrocDash never auto-freezes accounts or denies refunds solely from risk flags.',
      },
    });
  })
);

// ==================== 7. EMERGENCY PLATFORM FLAGS ====================
router.patch(
  '/admin/platform/flags',
  authenticate,
  authorize('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const update: Record<string, unknown> = {};
    if (typeof req.body.maintenanceMode === 'boolean') update.maintenanceMode = req.body.maintenanceMode;
    if (typeof req.body.pauseOrderAcceptance === 'boolean') update.pauseOrderAcceptance = req.body.pauseOrderAcceptance;
    const cfg = await PlatformConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: update },
      { new: true, upsert: true }
    );
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'UPDATE_PLATFORM_FLAGS',
      entity: 'PlatformConfig',
      metadata: update,
    });
    res.json({ success: true, data: cfg });
  })
);

export default router;

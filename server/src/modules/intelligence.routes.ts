import { Router } from 'express';
import {
  Order,
  Store,
  Inventory,
  InventoryBatch,
  Product,
  User,
  Delivery,
  Refund,
  QualityReport,
  CityConfig,
  Experiment,
  RiderSafetyIncident,
  StockMovement,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/helpers.js';
import { getPlatformHealthSnapshot } from '../services/observability.service.js';
import { writeAuditLog } from '../services/notification.service.js';

const router = Router();

const adminGuard = [authenticate, authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT')];
const storeGuard = [authenticate, authorize('STORE_MANAGER', 'STORE_STAFF', 'SUPER_ADMIN', 'ADMIN')];

// ==================== MODULE 14: PLATFORM HEALTH & OBSERVABILITY ====================
router.get(
  '/admin/health/metrics',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const snapshot = await getPlatformHealthSnapshot();
    res.json({ success: true, data: snapshot });
  })
);

// ==================== MODULE 10: AI BUSINESS COPILOT (READ-ONLY WHITELISTED AGGREGATIONS) ====================
router.post(
  '/admin/copilot/query',
  ...adminGuard,
  asyncHandler(async (req, res) => {
    const question = String(req.body.question || '').trim();
    if (question.length < 3) throw new AppError('Please enter a business question.', 400);
    const q = question.toLowerCase();
    const start30d = new Date(Date.now() - 30 * 86_400_000);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    let intent = 'GENERAL_SUMMARY';
    let answer = '';
    let data: any[] = [];
    let columns: string[] = [];

    if (q.includes('store') && (q.includes('sale') || q.includes('top') || q.includes('highest') || q.includes('revenue'))) {
      intent = 'TOP_STORES_BY_SALES';
      const rows = await Order.aggregate([
        { $match: { createdAt: { $gte: start30d }, status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
        { $group: { _id: '$storeId', orders: { $sum: 1 }, gmvPaise: { $sum: '$pricing.grandTotalPaise' } } },
        { $sort: { gmvPaise: -1 } },
        { $limit: 8 },
        { $lookup: { from: 'stores', localField: '_id', foreignField: '_id', as: 'store' } },
        { $unwind: { path: '$store', preserveNullAndEmptyArrays: true } },
      ]);
      columns = ['Store', 'City', 'Orders', 'GMV (₹)'];
      data = rows.map((r) => ({
        Store: r.store?.name || 'Store',
        City: r.store?.address?.city || '—',
        Orders: r.orders,
        'GMV (₹)': Math.round((r.gmvPaise || 0) / 100),
      }));
      answer = data.length
        ? `Top store in the last 30 days is ${data[0].Store} (${data[0].City}) with ₹${data[0]['GMV (₹)'].toLocaleString('en-IN')} GMV across ${data[0].Orders} order(s).`
        : 'No completed sales orders were recorded in the last 30 days.';
    } else if (q.includes('cancel')) {
      intent = 'CANCELLATION_BY_CITY';
      const rows = await Order.aggregate([
        { $match: { createdAt: { $gte: start30d } } },
        {
          $group: {
            _id: '$address.city',
            total: { $sum: 1 },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
          },
        },
        { $sort: { cancelled: -1 } },
      ]);
      columns = ['City', 'Total Orders', 'Cancelled', 'Rate (%)'];
      data = rows.map((r) => ({
        City: r._id || 'Unknown',
        'Total Orders': r.total,
        Cancelled: r.cancelled,
        'Rate (%)': r.total ? Math.round((r.cancelled / r.total) * 1000) / 10 : 0,
      }));
      answer = data.length
        ? `Highest cancellation count is in ${data[0].City}: ${data[0].Cancelled}/${data[0]['Total Orders']} orders (${data[0]['Rate (%)']}%).`
        : 'No order records found in the last 30 days.';
    } else if (q.includes('delay') || q.includes('late')) {
      intent = 'DELAYED_DELIVERIES_TODAY';
      const cutoff = new Date(Date.now() - 45 * 60_000);
      const delayed = await Order.find({
        createdAt: { $gte: startOfDay, $lte: cutoff },
        status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
      })
        .populate('storeId', 'name')
        .select('orderNumber status storeId createdAt etaMinutes')
        .limit(20)
        .lean();
      columns = ['Order', 'Store', 'Status', 'Age (mins)'];
      data = delayed.map((o: any) => ({
        Order: o.orderNumber,
        Store: o.storeId?.name || '—',
        Status: o.status,
        'Age (mins)': Math.round((Date.now() - new Date(o.createdAt).getTime()) / 60_000),
      }));
      answer = `Found ${data.length} active order(s) placed today that have been open for more than 45 minutes.`;
    } else if (q.includes('stock') || q.includes('shortage') || q.includes('inventory')) {
      intent = 'LOW_STOCK_STORES';
      const rows = await Inventory.aggregate([
        { $match: { $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } } },
        { $group: { _id: '$storeId', lowSkus: { $sum: 1 }, outOfStock: { $sum: { $cond: [{ $eq: ['$availableQty', 0] }, 1, 0] } } } },
        { $sort: { lowSkus: -1 } },
        { $limit: 10 },
        { $lookup: { from: 'stores', localField: '_id', foreignField: '_id', as: 'store' } },
        { $unwind: { path: '$store', preserveNullAndEmptyArrays: true } },
      ]);
      columns = ['Store', 'Low-Stock SKUs', 'Out-of-Stock'];
      data = rows.map((r) => ({
        Store: r.store?.name || 'Store',
        'Low-Stock SKUs': r.lowSkus,
        'Out-of-Stock': r.outOfStock,
      }));
      answer = data.length
        ? `${data[0].Store} has the most inventory pressure with ${data[0]['Low-Stock SKUs']} low-stock SKU(s) (${data[0]['Out-of-Stock']} out of stock).`
        : 'All tracked inventory SKUs are currently above their low-stock thresholds.';
    } else if (q.includes('wast') || q.includes('expir')) {
      intent = 'WASTAGE_REPORT';
      const rows = await StockMovement.aggregate([
        { $match: { type: { $in: ['WASTAGE', 'DAMAGED', 'WRITEOFF'] }, createdAt: { $gte: start30d } } },
        { $group: { _id: '$productId', units: { $sum: { $abs: '$delta' } }, events: { $sum: 1 } } },
        { $sort: { units: -1 } },
        { $limit: 10 },
        { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      ]);
      columns = ['Product', 'Units Written Off', 'Events'];
      data = rows.map((r) => ({
        Product: r.product?.name || 'Product',
        'Units Written Off': r.units,
        Events: r.events,
      }));
      answer = data.length
        ? `Highest recorded wastage in the last 30 days is ${data[0].Product} (${data[0]['Units Written Off']} unit(s)).`
        : 'Zero wastage or damaged stock write-off movements were logged in the last 30 days.';
    } else if (q.includes('rider') || q.includes('delivery')) {
      intent = 'RIDER_PERFORMANCE';
      const rows = await Delivery.aggregate([
        { $match: { status: 'DELIVERED', deliveryPartnerId: { $ne: null } } },
        { $group: { _id: '$deliveryPartnerId', deliveries: { $sum: 1 }, payoutPaise: { $sum: '$payoutPaise' }, totalKm: { $sum: '$distanceKm' } } },
        { $sort: { deliveries: -1 } },
        { $limit: 10 },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'rider' } },
        { $unwind: { path: '$rider', preserveNullAndEmptyArrays: true } },
      ]);
      columns = ['Rider', 'Deliveries', 'Distance (km)', 'Payout (₹)'];
      data = rows.map((r) => ({
        Rider: r.rider?.name || 'Rider',
        Deliveries: r.deliveries,
        'Distance (km)': Math.round((r.totalKm || 0) * 10) / 10,
        'Payout (₹)': Math.round((r.payoutPaise || 0) / 100),
      }));
      answer = data.length
        ? `Top active rider by completed deliveries is ${data[0].Rider} with ${data[0].Deliveries} delivery(ies).`
        : 'No completed rider delivery records exist yet.';
    } else {
      const [orders30d, gmvAgg, activeStores, activeRiders, lowStockCount] = await Promise.all([
        Order.countDocuments({ createdAt: { $gte: start30d }, status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } }),
        Order.aggregate([
          { $match: { createdAt: { $gte: start30d }, status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
          { $group: { _id: null, total: { $sum: '$pricing.grandTotalPaise' } } },
        ]),
        Store.countDocuments({ isActive: true, verificationStatus: 'VERIFIED' }),
        User.countDocuments({ role: 'DELIVERY_PARTNER', isActive: true }),
        Inventory.countDocuments({ $expr: { $lte: ['$availableQty', '$lowStockThreshold'] } }),
      ]);
      columns = ['Metric', 'Value'];
      data = [
        { Metric: 'Orders (30d)', Value: orders30d },
        { Metric: 'GMV (30d)', Value: `₹${Math.round((gmvAgg[0]?.total || 0) / 100).toLocaleString('en-IN')}` },
        { Metric: 'Verified Active Stores', Value: activeStores },
        { Metric: 'Active Riders', Value: activeRiders },
        { Metric: 'Low-Stock Alerts', Value: lowStockCount },
      ];
      answer = `30-day snapshot: ${orders30d} valid order(s), ₹${Math.round((gmvAgg[0]?.total || 0) / 100).toLocaleString('en-IN')} GMV, ${activeStores} active stores, ${activeRiders} riders, and ${lowStockCount} low-stock SKU alert(s). Try asking about top stores, cancellations, delayed deliveries, shortages, wastage, or riders.`;
    }

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `COPILOT_QUERY:${intent}`,
      entity: 'Analytics',
      metadata: { question: question.slice(0, 140), rowCount: data.length },
    });

    res.json({
      success: true,
      data: {
        question,
        intent,
        readOnly: true,
        answer,
        columns,
        rows: data,
        sourceNote: 'Computed strictly from live read-only MongoDB aggregations. No records were modified.',
        generatedAt: new Date().toISOString(),
      },
    });
  })
);

// ==================== MODULE 11: MULTI-CITY EXPANSION ENGINE ====================
router.get(
  '/admin/cities',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const [configs, storeStats, orderStats] = await Promise.all([
      CityConfig.find().sort({ city: 1 }).lean(),
      Store.aggregate([{ $group: { _id: '$address.city', stores: { $sum: 1 }, activeStores: { $sum: { $cond: ['$isActive', 1, 0] } } } }]),
      Order.aggregate([
        { $match: { status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
        { $group: { _id: '$address.city', orders: { $sum: 1 }, gmvPaise: { $sum: '$pricing.grandTotalPaise' } } },
      ]),
    ]);
    const storeMap = new Map(storeStats.map((s) => [s._id, s]));
    const orderMap = new Map(orderStats.map((o) => [o._id, o]));
    const knownCities = new Set<string>([
      ...configs.map((c) => c.city),
      ...storeStats.map((s) => s._id).filter(Boolean),
      ...orderStats.map((o) => o._id).filter(Boolean),
    ]);
    const merged = Array.from(knownCities).map((city) => {
      const cfg = configs.find((c) => c.city === city);
      const st = storeMap.get(city);
      const od = orderMap.get(city);
      return {
        _id: cfg?._id || null,
        city,
        state: cfg?.state || 'Karnataka',
        isActive: cfg?.isActive ?? true,
        deliveryFeePaise: cfg?.deliveryFeePaise ?? 2500,
        minOrderPaise: cfg?.minOrderPaise ?? 9900,
        freeDeliveryThresholdPaise: cfg?.freeDeliveryThresholdPaise ?? 39900,
        commissionPercent: cfg?.commissionPercent ?? 8,
        operatingHours: cfg?.operatingHours || { open: '06:00', close: '23:30' },
        stores: st?.stores || 0,
        activeStores: st?.activeStores || 0,
        orders: od?.orders || 0,
        gmvPaise: od?.gmvPaise || 0,
      };
    });
    res.json({ success: true, data: merged });
  })
);

router.post(
  '/admin/cities',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const city = String(req.body.city || '').trim();
    const state = String(req.body.state || '').trim();
    if (!city || !state) throw new AppError('City and state are required.', 400);
    const doc = await CityConfig.findOneAndUpdate(
      { city },
      {
        $set: {
          state,
          isActive: req.body.isActive !== false,
          deliveryFeePaise: Math.max(0, Number(req.body.deliveryFeePaise) || 2500),
          minOrderPaise: Math.max(0, Number(req.body.minOrderPaise) || 9900),
          freeDeliveryThresholdPaise: Math.max(0, Number(req.body.freeDeliveryThresholdPaise) || 39900),
          commissionPercent: Math.max(0, Math.min(50, Number(req.body.commissionPercent) || 8)),
          operatingHours: req.body.operatingHours || { open: '06:00', close: '23:30' },
        },
      },
      { new: true, upsert: true }
    );
    await writeAuditLog({ actorId: req.user!.userId, actorRole: req.user!.role, action: 'UPSERT_CITY_CONFIG', entity: 'CityConfig', entityId: String(doc._id) });
    res.status(201).json({ success: true, data: doc });
  })
);

// ==================== MODULE 12: UNIT ECONOMICS & BUSINESS INTELLIGENCE ====================
router.get(
  '/admin/unit-economics',
  ...adminGuard,
  asyncHandler(async (req, res) => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const since = new Date(Date.now() - days * 86_400_000);
    const [orderAgg, refundAgg, riderAgg] = await Promise.all([
      Order.aggregate([
        { $match: { createdAt: { $gte: since }, status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
        {
          $group: {
            _id: null,
            orderCount: { $sum: 1 },
            gmvPaise: { $sum: '$pricing.grandTotalPaise' },
            subtotalPaise: { $sum: '$pricing.subtotalPaise' },
            productDiscountPaise: { $sum: '$pricing.productDiscountPaise' },
            couponDiscountPaise: { $sum: '$pricing.couponDiscountPaise' },
            deliveryRevenuePaise: { $sum: '$pricing.deliveryFeePaise' },
            platformFeePaise: { $sum: '$pricing.platformFeePaise' },
            commissionPaise: { $sum: '$pricing.commissionPaise' },
            taxPaise: { $sum: '$pricing.taxPaise' },
          },
        },
      ]),
      Refund.aggregate([
        { $match: { createdAt: { $gte: since }, status: 'PROCESSED' } },
        { $group: { _id: null, totalRefundPaise: { $sum: '$amountPaise' } } },
      ]),
      Delivery.aggregate([
        { $match: { createdAt: { $gte: since }, status: 'DELIVERED' } },
        { $group: { _id: null, riderCostPaise: { $sum: { $add: ['$payoutPaise', '$incentivePaise'] } }, deliveries: { $sum: 1 }, totalKm: { $sum: '$distanceKm' } } },
      ]),
    ]);
    const o = orderAgg[0] || {};
    const orderCount = o.orderCount || 0;
    const gmvPaise = o.gmvPaise || 0;
    const refundsPaise = refundAgg[0]?.totalRefundPaise || 0;
    const riderCostPaise = riderAgg[0]?.riderCostPaise || 0;
    const netPlatformRevenuePaise = (o.commissionPaise || 0) + (o.deliveryRevenuePaise || 0) + (o.platformFeePaise || 0);
    const estPaymentGatewayFeePaise = Math.round(gmvPaise * 0.018); // Transparent 1.8% gateway benchmark estimate
    const contributionMarginPaise = netPlatformRevenuePaise - riderCostPaise - estPaymentGatewayFeePaise - (o.couponDiscountPaise || 0) - refundsPaise;

    res.json({
      success: true,
      data: {
        windowDays: days,
        orderCount,
        gmvPaise,
        aovPaise: orderCount ? Math.round(gmvPaise / orderCount) : 0,
        productDiscountPaise: o.productDiscountPaise || 0,
        couponDiscountPaise: o.couponDiscountPaise || 0,
        commissionPaise: o.commissionPaise || 0,
        deliveryRevenuePaise: o.deliveryRevenuePaise || 0,
        platformFeePaise: o.platformFeePaise || 0,
        taxCollectedPaise: o.taxPaise || 0,
        netPlatformRevenuePaise,
        riderCostPaise,
        estPaymentGatewayFeePaise,
        refundsPaise,
        contributionMarginPaise,
        contributionPerOrderPaise: orderCount ? Math.round(contributionMarginPaise / orderCount) : 0,
        accountingNote: 'GMV is distinct from Net Platform Revenue and Contribution Margin. Payment gateway fee is estimated at 1.8% until live settlement reconciliation is connected.',
      },
    });
  })
);

// ==================== MODULE 4: ECO DELIVERY ANALYTICS ====================
router.get(
  '/admin/eco-analytics',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const [deliveries, riders] = await Promise.all([
      Delivery.find({ status: 'DELIVERED' }).select('distanceKm deliveryPartnerId deliveredAt').lean(),
      User.find({ role: 'DELIVERY_PARTNER', isActive: true }).select('riderProfile.vehicleType').lean(),
    ]);
    const totalDeliveries = deliveries.length;
    const totalDistanceKm = Math.round(deliveries.reduce((s, d) => s + (d.distanceKm || 0), 0) * 10) / 10;
    const avgDistanceKm = totalDeliveries ? Math.round((totalDistanceKm / totalDeliveries) * 100) / 100 : 0;
    const evRiders = riders.filter((r: any) => String(r.riderProfile?.vehicleType || '').toUpperCase().includes('EV')).length;
    const evShare = riders.length ? evRiders / riders.length : 0;
    // Defensible conservative estimate: ~65 g CO2/km saved per EV km vs typical petrol scooter baseline (~80 g/km)
    const estCo2SavedKg = Math.round(totalDistanceKm * evShare * 0.065 * 100) / 100;
    res.json({
      success: true,
      data: {
        totalDeliveries,
        totalDistanceKm,
        avgDistanceKm,
        totalActiveRiders: riders.length,
        evRiders,
        evFleetPercent: riders.length ? Math.round(evShare * 100) : 0,
        estCo2SavedKg,
        methodology: 'Estimated using active EV rider fleet ratio × actual completed delivery distance × 65 g CO₂/km benchmark differential vs petrol two-wheeler.',
      },
    });
  })
);

// ==================== MODULE 13: EXPERIMENTATION & A/B TESTING ====================
router.get(
  '/admin/experiments',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const rows = await Experiment.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/admin/experiments',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { key, name, description, surface = 'HOME', variants } = req.body;
    if (!key || !name || !Array.isArray(variants) || variants.length < 2) {
      throw new AppError('Key, name, and at least 2 variants are required.', 400);
    }
    const exp = await Experiment.create({
      key: String(key).toLowerCase().trim(),
      name: String(name).trim(),
      description,
      surface,
      variants: variants.map((v: any) => ({ name: String(v.name), allocation: Math.max(0, Math.min(100, Number(v.allocation) || 50)), exposures: 0, conversions: 0 })),
      status: 'DRAFT',
      createdBy: req.user!.userId,
    });
    res.status(201).json({ success: true, data: exp });
  })
);

router.patch(
  '/admin/experiments/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const exp = await Experiment.findById(req.params.id);
    if (!exp) throw new AppError('Experiment not found', 404);
    if (req.body.status && ['DRAFT', 'RUNNING', 'PAUSED', 'COMPLETED'].includes(req.body.status)) {
      exp.status = req.body.status;
      if (req.body.status === 'RUNNING' && !exp.startsAt) exp.startsAt = new Date();
      if (req.body.status === 'COMPLETED') exp.endsAt = new Date();
    }
    await exp.save();
    res.json({ success: true, data: exp });
  })
);

// ==================== MODULE 5: QUALITY REPORTS (ADMIN & STORE) ====================
router.get(
  '/admin/quality-reports',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const rows = await QualityReport.find()
      .populate('reportedBy', 'name email')
      .populate('orderId', 'orderNumber status')
      .populate('storeId', 'name')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: rows });
  })
);

router.patch(
  '/admin/quality-reports/:id',
  ...adminGuard,
  asyncHandler(async (req, res) => {
    const report = await QualityReport.findById(req.params.id);
    if (!report) throw new AppError('Quality report not found', 404);
    if (req.body.status) report.status = req.body.status;
    if (req.body.resolutionNote) report.resolutionNote = String(req.body.resolutionNote).slice(0, 600);
    if (['RESOLVED', 'REJECTED'].includes(report.status)) {
      report.resolvedBy = req.user!.userId as any;
      report.resolvedAt = new Date();
    }
    await report.save();
    res.json({ success: true, data: report });
  })
);

// ==================== MODULE 8: SAFETY INCIDENTS (ADMIN) ====================
router.get(
  '/admin/safety-incidents',
  ...adminGuard,
  asyncHandler(async (_req, res) => {
    const rows = await RiderSafetyIncident.find()
      .populate('riderId', 'name phone email')
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: rows });
  })
);

router.patch(
  '/admin/safety-incidents/:id',
  ...adminGuard,
  asyncHandler(async (req, res) => {
    const inc = await RiderSafetyIncident.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status || 'ACKNOWLEDGED', resolutionNote: req.body.resolutionNote } },
      { new: true }
    );
    if (!inc) throw new AppError('Incident not found', 404);
    res.json({ success: true, data: inc });
  })
);

// ==================== MODULE 9: DIGITAL STORE TWIN DATA (REAL AISLES & BATCHES) ====================
router.get(
  '/store/digital-twin',
  ...storeGuard,
  asyncHandler(async (req, res) => {
    const storeId = req.user!.storeId || (req.query.storeId as string | undefined);
    if (!storeId) throw new AppError('Store context required', 400);
    const [store, inventory, batches] = await Promise.all([
      Store.findById(storeId).select('name code prepTimeMinutes').lean(),
      Inventory.find({ storeId }).populate('productId', 'name images').lean(),
      InventoryBatch.find({ storeId, remainingQty: { $gt: 0 } }).lean(),
    ]);

    const soonCutoff = Date.now() + 7 * 86_400_000;
    const nearExpirySet = new Set(
      batches.filter((b: any) => b.expiryDate && new Date(b.expiryDate).getTime() <= soonCutoff).map((b: any) => String(b.productId))
    );

    const aisleMap = new Map<string, any[]>();
    for (const inv of inventory as any[]) {
      const aisle = inv.aisleLocation || 'General';
      const list = aisleMap.get(aisle) || [];
      list.push({
        sku: inv.variantSku,
        productName: inv.productId?.name || inv.variantSku,
        availableQty: inv.availableQty,
        lowStockThreshold: inv.lowStockThreshold,
        isLowStock: inv.availableQty > 0 && inv.availableQty <= inv.lowStockThreshold,
        isOutOfStock: inv.availableQty === 0,
        isNearExpiry: nearExpirySet.has(String(inv.productId?._id || inv.productId)),
      });
      aisleMap.set(aisle, list);
    }

    const aisles = Array.from(aisleMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, items], idx) => ({
        id: name,
        name,
        orderIndex: idx + 1,
        totalSkus: items.length,
        lowStockCount: items.filter((i) => i.isLowStock).length,
        outOfStockCount: items.filter((i) => i.isOutOfStock).length,
        nearExpiryCount: items.filter((i) => i.isNearExpiry).length,
        items,
      }));

    res.json({
      success: true,
      data: {
        store,
        aisles,
        totalSkus: inventory.length,
        sourceNote: 'Generated from actual configured aisleLocation fields and live MongoDB stock/batch records.',
      },
    });
  })
);

export default router;

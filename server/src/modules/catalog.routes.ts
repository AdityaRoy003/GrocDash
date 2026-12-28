import { Router } from 'express';
import { calcDiscountPercent } from '@grocdash/shared-types';
import { reviewSchema, priceAlertSchema } from '@grocdash/validation';
import {
  Category,
  Brand,
  Product,
  Inventory,
  Store,
  Review,
  Wishlist,
  PriceAlert,
  StockAlert,
  Order,
  Recipe,
  DeliveryZone,
  PlatformConfig,
  User,
} from '../models/index.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, escapeRegex, haversineDistanceKm, parsePagination } from '../utils/helpers.js';
import { resolveNearestServiceableStore } from '../services/eta.service.js';
import { generateProductSvg } from '../services/assetSvg.js';

const router = Router();

// Dynamic crisp SVG product illustration endpoint (zero broken images)
router.get('/assets/product/:slug.svg', (req, res) => {
  const slug = String(req.params.slug || 'grocery');
  const label = typeof req.query.label === 'string' ? req.query.label : undefined;
  const svg = generateProductSvg(slug, label);
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// Serviceability & store assignment + honest ETA
router.get(
  '/location/check',
  asyncHandler(async (req, res) => {
    const lat = req.query.lat ? Number(req.query.lat) : undefined;
    const lng = req.query.lng ? Number(req.query.lng) : undefined;
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : undefined;
    const preferredStoreId = typeof req.query.preferredStoreId === 'string' ? req.query.preferredStoreId : undefined;
    const point = Number.isFinite(lat) && Number.isFinite(lng) ? { lat: lat!, lng: lng! } : undefined;

    const resolved = await resolveNearestServiceableStore({
      location: point,
      pincode,
      preferredStoreId,
    });
    if (!resolved) {
      return res.json({ success: true, data: { serviceable: false, reason: 'No active stores configured yet.', eligibleStores: [] } });
    }

    // Compute all verified stores serving this location so customers can choose when >1 store serves them
    const allStores = await Store.find({ isActive: true, verificationStatus: 'VERIFIED' })
      .select('name code address location prepTimeMinutes serviceRadiusKm serviceablePincodes currentActiveOrders maxConcurrentOrders')
      .lean();
    const eligibleStores = allStores
      .map((s) => {
        const dist = point ? haversineDistanceKm(point, s.location) : 2.4;
        const withinRadius = point ? dist <= (s.serviceRadiusKm || 8) : false;
        const pinMatch = pincode ? s.serviceablePincodes?.includes(pincode) : false;
        if (!withinRadius && !pinMatch) return null;
        const prepMinutes = s.prepTimeMinutes || 12;
        const travelMinutes = Math.max(4, Math.ceil(dist * 3.5));
        const loadRatio = (s.currentActiveOrders || 0) / Math.max(1, s.maxConcurrentOrders || 40);
        const bufferMinutes = Math.ceil(3 + loadRatio * 10);
        const riderFactor = resolved.eta.availableRiders === 0 ? 15 : resolved.eta.availableRiders < 3 ? 6 : 0;
        const minEta = prepMinutes + travelMinutes + Math.max(2, bufferMinutes - 2) + riderFactor;
        return {
          _id: String(s._id),
          name: s.name,
          code: s.code,
          city: s.address?.city,
          line1: s.address?.line1,
          pincode: s.address?.pincode,
          distanceKm: Math.round(dist * 10) / 10,
          prepTimeMinutes: prepMinutes,
          estimatedMinutesMin: minEta,
          estimatedMinutesMax: minEta + 8,
          serviceRadiusKm: s.serviceRadiusKm || 6,
          availableRiders: resolved.eta.availableRiders,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.distanceKm - b.distanceKm);

    if (
      resolved.eta.serviceable &&
      !eligibleStores.some((s: any) => s._id === resolved.eta.storeId) &&
      resolved.store
    ) {
      eligibleStores.unshift({
        _id: String(resolved.store._id),
        name: resolved.store.name,
        code: resolved.store.code,
        city: resolved.zone?.city || resolved.store.address?.city,
        line1: resolved.store.address?.line1,
        pincode: resolved.store.address?.pincode,
        distanceKm: Math.round((resolved.eta.distanceKm || 0) * 10) / 10,
        prepTimeMinutes: resolved.store.prepTimeMinutes || 12,
        estimatedMinutesMin: resolved.eta.estimatedMinutesMin,
        estimatedMinutesMax: resolved.eta.estimatedMinutesMax,
        serviceRadiusKm: resolved.store.serviceRadiusKm || 6,
        availableRiders: resolved.eta.availableRiders,
      });
    }

    res.json({
      success: true,
      data: {
        ...resolved.eta,
        pricing: resolved.pricingConfig,
        zoneName: resolved.zone?.name,
        city: resolved.zone?.city || resolved.store?.address?.city,
        state: resolved.zone?.state || resolved.store?.address?.state,
        zoneCenter: resolved.zone?.center || resolved.store?.location,
        eligibleStores,
      },
    });
  })
);

router.get(
  '/location/zones',
  asyncHandler(async (_req, res) => {
    const zones = await DeliveryZone.find({ isActive: true }).lean();
    const stores = await Store.find({ isActive: true, verificationStatus: 'VERIFIED' })
      .select('name code address location prepTimeMinutes serviceRadiusKm serviceablePincodes')
      .lean();
    res.json({ success: true, data: { zones, stores } });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
    res.json({ success: true, data: categories });
  })
);

router.get(
  '/brands',
  asyncHandler(async (_req, res) => {
    const brands = await Brand.find({ isActive: true }).sort({ name: 1 }).lean();
    res.json({ success: true, data: brands });
  })
);

async function enrichProductsWithStoreInventory(products: any[], storeId?: string) {
  let effectiveStoreId = storeId;
  if (!effectiveStoreId) {
    const firstStore = await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).select('_id').lean();
    effectiveStoreId = firstStore ? String(firstStore._id) : undefined;
  }

  const productIds = products.map((p) => p._id);
  const invRows = effectiveStoreId
    ? await Inventory.find({ storeId: effectiveStoreId, productId: { $in: productIds } }).lean()
    : [];

  const invMap = new Map<string, any>();
  for (const row of invRows) {
    invMap.set(`${row.productId}:${row.variantSku}`, row);
  }

  return products.map((p) => {
    const variants = (p.variants || []).map((v: any) => {
      const inv = invMap.get(`${p._id}:${v.sku}`);
      return {
        sku: v.sku,
        label: v.label,
        weightGrams: v.weightGrams,
        mrpPaise: inv?.mrpPaise ?? v.mrpPaise,
        sellingPricePaise: inv?.sellingPricePaise ?? v.sellingPricePaise,
        availableQty: inv ? (inv.isAvailable ? inv.availableQty : 0) : 0,
        isDefault: v.isDefault,
      };
    });
    const primary = variants[0] || {
      mrpPaise: p.mrpPaise,
      sellingPricePaise: p.sellingPricePaise,
      availableQty: 0,
    };
    return {
      _id: String(p._id),
      name: p.name,
      slug: p.slug,
      description: p.description,
      shortDescription: p.shortDescription,
      category: p.categoryId && typeof p.categoryId === 'object' ? p.categoryId : { _id: String(p.categoryId), name: 'Groceries', slug: 'groceries' },
      subcategory: p.subcategory,
      brand: p.brandId && typeof p.brandId === 'object' ? p.brandId : { _id: String(p.brandId), name: 'GrocDash', slug: 'grocdash' },
      images: p.images?.length ? p.images : [`/api/v1/assets/product/${p.slug}.svg`],
      tags: p.tags || [],
      unitLabel: p.unitLabel,
      mrpPaise: primary.mrpPaise,
      sellingPricePaise: primary.sellingPricePaise,
      discountPercent: calcDiscountPercent(primary.mrpPaise, primary.sellingPricePaise),
      availableQty: primary.availableQty,
      inStock: variants.some((v: any) => v.availableQty > 0),
      storeId: effectiveStoreId,
      rating: p.rating ?? 4.5,
      reviewCount: p.reviewCount ?? 0,
      isFeatured: p.isFeatured,
      isTrending: p.isTrending,
      isBestseller: p.isBestseller,
      has3DModel: p.has3DModel,
      model3DType: p.model3DType,
      dietaryTags: p.dietaryTags || [],
      nutrition: p.nutrition instanceof Map ? Object.fromEntries(p.nutrition) : p.nutrition,
      shelfLifeDays: p.shelfLifeDays,
      variants,
    };
  });
}

// Homepage aggregated data
router.get(
  '/home',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const [categories, bestsellers, trending, deals, newArrivalDocs, featured3D, recipes, platformConfig, activeStoreDoc] = await Promise.all([
      Category.find({ isActive: true }).sort({ sortOrder: 1 }).limit(14).lean(),
      Product.find({ isActive: true, deletedAt: null, isBestseller: true }).populate('categoryId brandId').limit(10).lean(),
      Product.find({ isActive: true, deletedAt: null, isTrending: true }).populate('categoryId brandId').limit(10).lean(),
      Product.find({ isActive: true, deletedAt: null, $expr: { $lt: ['$sellingPricePaise', '$mrpPaise'] } })
        .populate('categoryId brandId')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      Product.find({ isActive: true, deletedAt: null }).populate('categoryId brandId').sort({ createdAt: -1 }).limit(10).lean(),
      Product.find({ isActive: true, deletedAt: null, has3DModel: true }).populate('categoryId brandId').limit(6).lean(),
      Recipe.find().limit(6).lean(),
      PlatformConfig.findOne({ key: 'global' }).lean(),
      storeId
        ? Store.findById(storeId).select('name code address prepTimeMinutes serviceRadiusKm phone').lean()
        : Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).select('name code address prepTimeMinutes serviceRadiusKm phone').lean(),
    ]);

    let recentlyPurchased: any[] = [];
    let recommendations: any[] = [];
    let favoriteBrands: Array<{ name: string; slug: string; orderCount: number }> = [];
    if (req.user) {
      const orders = await Order.find({
        customerId: req.user.userId,
        status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
      })
        .sort({ createdAt: -1 })
        .limit(12)
        .lean();
      const pids = Array.from(new Set(orders.flatMap((o) => o.items.map((i) => String(i.productId))))).slice(0, 12);
      if (pids.length) {
        const docs = await Product.find({ _id: { $in: pids }, isActive: true }).populate('categoryId brandId').lean();
        recentlyPurchased = await enrichProductsWithStoreInventory(docs.slice(0, 8), storeId);

        // Real favourite brands derived solely from customer's actual order history
        const brandCounts = new Map<string, { name: string; slug: string; orderCount: number }>();
        const categoryIds = new Set<string>();
        for (const d of docs) {
          const b: any = d.brandId;
          if (b && typeof b === 'object' && b.name) {
            const cur = brandCounts.get(b.slug) || { name: b.name, slug: b.slug, orderCount: 0 };
            cur.orderCount += 1;
            brandCounts.set(b.slug, cur);
          }
          const c: any = d.categoryId;
          if (c) categoryIds.add(String(c._id || c));
        }
        favoriteBrands = Array.from(brandCounts.values()).sort((a, b) => b.orderCount - a.orderCount).slice(0, 6);

        // Real category-affinity recommendations excluding already-purchased products
        if (categoryIds.size > 0) {
          const recDocs = await Product.find({
            categoryId: { $in: Array.from(categoryIds) },
            _id: { $nin: pids },
            isActive: true,
            deletedAt: null,
          })
            .populate('categoryId brandId')
            .sort({ isBestseller: -1, rating: -1 })
            .limit(8)
            .lean();
          recommendations = await enrichProductsWithStoreInventory(recDocs, storeId);
        }
      }
    }

    const [enrichedBest, enrichedTrend, enrichedDeals, enrichedNew, enriched3D] = await Promise.all([
      enrichProductsWithStoreInventory(bestsellers, storeId),
      enrichProductsWithStoreInventory(trending, storeId),
      enrichProductsWithStoreInventory(deals, storeId),
      enrichProductsWithStoreInventory(newArrivalDocs, storeId),
      enrichProductsWithStoreInventory(featured3D, storeId),
    ]);

    res.json({
      success: true,
      data: {
        categories,
        bestsellers: enrichedBest,
        trending: enrichedTrend,
        deals: enrichedDeals,
        newArrivals: enrichedNew,
        featured3D: enriched3D,
        recentlyPurchased,
        recommendations,
        favoriteBrands,
        recipes,
        activeStore: activeStoreDoc
          ? {
              ...activeStoreDoc,
              deliveryFeePaise: platformConfig?.defaultDeliveryFeePaise ?? 2500,
              freeDeliveryThresholdPaise: platformConfig?.freeDeliveryThresholdPaise ?? 39900,
              platformFeePaise: platformConfig?.platformFeePaise ?? 500,
            }
          : null,
      },
    });
  })
);

// Search autocomplete & typo-tolerant suggestions
router.get(
  '/products/suggestions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 60);
    const trendingSearches = ['Milk', 'Atta', 'Paneer', 'Eggs', 'Banana', 'Curd', 'Cold Coffee', 'Potato'];

    let recentSearches: string[] = [];
    if (req.user) {
      const u = await User.findById(req.user.userId).select('recentSearches').lean();
      recentSearches = u?.recentSearches || [];
    }

    if (!q) {
      return res.json({ success: true, data: { suggestions: [], trendingSearches, recentSearches } });
    }

    const safe = escapeRegex(q);
    // ReDoS-safe bounded fuzzy matching: escape EVERY character and cap fuzzy length at 12 chars
    const fuzzyPattern =
      q.length >= 4 && q.length <= 12
        ? q.split('').map((ch) => escapeRegex(ch)).join('.?')
        : safe;

    const [products, categories, brands] = await Promise.all([
      Product.find({
        isActive: true,
        deletedAt: null,
        $or: [
          { name: new RegExp(safe, 'i') },
          { tags: new RegExp(safe, 'i') },
          { searchKeywords: new RegExp(safe, 'i') },
          { name: new RegExp(fuzzyPattern, 'i') },
        ],
      })
        .select('name slug sellingPricePaise images unitLabel')
        .limit(8)
        .lean(),
      Category.find({ isActive: true, name: new RegExp(safe, 'i') }).select('name slug icon').limit(4).lean(),
      Brand.find({ isActive: true, name: new RegExp(safe, 'i') }).select('name slug').limit(4).lean(),
    ]);

    res.json({
      success: true,
      data: {
        suggestions: products.map((p) => ({
          type: 'product',
          label: p.name,
          slug: p.slug,
          unitLabel: p.unitLabel,
          sellingPricePaise: p.sellingPricePaise,
          image: p.images?.[0],
        })),
        categories,
        brands,
        trendingSearches,
        recentSearches,
      },
    });
  })
);

// Clear customer's saved recent searches
router.delete(
  '/products/recent-searches',
  authenticate,
  asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.user!.userId, { $set: { recentSearches: [] } });
    res.json({ success: true, data: { cleared: true } });
  })
);

// Catalogue listing with search, category, brand, price, dietary, sorting, pagination
router.get(
  '/products',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 24, 100);
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const filter: any = { isActive: true, deletedAt: null };

    if (req.query.q) {
      const q = String(req.query.q).trim();
      const safe = escapeRegex(q);
      filter.$or = [
        { name: new RegExp(safe, 'i') },
        { description: new RegExp(safe, 'i') },
        { tags: new RegExp(safe, 'i') },
        { searchKeywords: new RegExp(safe, 'i') },
      ];
      // Only record explicitly submitted global searches (never debounced category typing!)
      if (req.user && q.length >= 2 && req.query.trackSearch === 'true') {
        await User.findByIdAndUpdate(req.user.userId, {
          $pull: { recentSearches: q },
        });
        await User.findByIdAndUpdate(req.user.userId, {
          $push: { recentSearches: { $each: [q], $position: 0, $slice: 8 } },
        });
      }
    }

    if (req.query.category) {
      const cat = await Category.findOne({ slug: String(req.query.category) }).select('_id').lean();
      if (cat) filter.categoryId = cat._id;
    }

    if (req.query.brand) {
      const brand = await Brand.findOne({ slug: String(req.query.brand) }).select('_id').lean();
      if (brand) filter.brandId = brand._id;
    }

    if (req.query.dietary) {
      filter.dietaryTags = String(req.query.dietary);
    }

    if (req.query.featured === 'true') filter.isFeatured = true;
    if (req.query.trending === 'true') filter.isTrending = true;
    if (req.query.bestseller === 'true') filter.isBestseller = true;
    if (req.query.has3D === 'true') filter.has3DModel = true;

    if (req.query.minPrice || req.query.maxPrice) {
      filter.sellingPricePaise = {};
      if (req.query.minPrice) filter.sellingPricePaise.$gte = Number(req.query.minPrice);
      if (req.query.maxPrice) filter.sellingPricePaise.$lte = Number(req.query.maxPrice);
    }

    let sort: any = { isBestseller: -1, createdAt: -1 };
    switch (req.query.sort) {
      case 'price_asc':
        sort = { sellingPricePaise: 1 };
        break;
      case 'price_desc':
        sort = { sellingPricePaise: -1 };
        break;
      case 'rating':
        sort = { rating: -1, reviewCount: -1 };
        break;
      case 'newest':
        sort = { createdAt: -1 };
        break;
      case 'name':
        sort = { name: 1 };
        break;
    }

    const [docs, total] = await Promise.all([
      Product.find(filter).populate('categoryId brandId').sort(sort).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);

    const data = await enrichProductsWithStoreInventory(docs, storeId);
    res.json({
      success: true,
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

router.get(
  '/products/:slug',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const product = await Product.findOne({ slug: req.params.slug, isActive: true, deletedAt: null })
      .populate('categoryId brandId')
      .lean();
    if (!product) throw new AppError('Product not found', 404);

    const [enriched] = await enrichProductsWithStoreInventory([product], storeId);
    const [reviews, relatedDocs] = await Promise.all([
      Review.find({ productId: product._id }).sort({ createdAt: -1 }).limit(20).lean(),
      Product.find({
        categoryId: (product.categoryId as any)._id || product.categoryId,
        _id: { $ne: product._id },
        isActive: true,
      })
        .populate('categoryId brandId')
        .limit(6)
        .lean(),
    ]);
    const related = await enrichProductsWithStoreInventory(relatedDocs, storeId);

    res.json({ success: true, data: { product: enriched, reviews, related } });
  })
);

router.post(
  '/products/:productId/reviews',
  authenticate,
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const product = await Product.findById(productId);
    if (!product) throw new AppError('Product not found', 404);

    const hasPurchased = await Order.exists({
      customerId: req.user!.userId,
      'items.productId': product._id,
      status: 'DELIVERED',
    });

    const review = await Review.findOneAndUpdate(
      { productId, userId: req.user!.userId },
      {
        userName: req.user!.name,
        rating: req.body.rating,
        title: req.body.title,
        comment: req.body.comment,
        isVerifiedPurchase: Boolean(hasPurchased),
      },
      { upsert: true, new: true }
    );

    const agg = await Review.aggregate([
      { $match: { productId: product._id } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    product.rating = Math.round((agg[0]?.avg ?? 4.5) * 10) / 10;
    product.reviewCount = agg[0]?.count ?? 0;
    await product.save();

    res.status(201).json({ success: true, data: review });
  })
);

// Wishlist
router.get(
  '/wishlist',
  authenticate,
  asyncHandler(async (req, res) => {
    const w = await Wishlist.findOne({ userId: req.user!.userId }).lean();
    const docs = w?.productIds?.length
      ? await Product.find({ _id: { $in: w.productIds }, isActive: true }).populate('categoryId brandId').lean()
      : [];
    const data = await enrichProductsWithStoreInventory(docs);
    res.json({ success: true, data });
  })
);

router.post(
  '/wishlist/:productId',
  authenticate,
  asyncHandler(async (req, res) => {
    const w = await Wishlist.findOne({ userId: req.user!.userId });
    const pid = req.params.productId;
    if (!w) {
      await Wishlist.create({ userId: req.user!.userId, productIds: [pid] });
      return res.json({ success: true, data: { inWishlist: true } });
    }
    const exists = w.productIds.some((id) => String(id) === pid);
    if (exists) {
      w.productIds = w.productIds.filter((id) => String(id) !== pid);
    } else {
      w.productIds.push(pid as any);
    }
    await w.save();
    res.json({ success: true, data: { inWishlist: !exists } });
  })
);

// Price drop alerts
router.get(
  '/price-alerts',
  authenticate,
  asyncHandler(async (req, res) => {
    const alerts = await PriceAlert.find({ userId: req.user!.userId, isActive: true })
      .populate('productId', 'name slug images sellingPricePaise mrpPaise unitLabel')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: alerts });
  })
);

router.post(
  '/price-alerts',
  authenticate,
  validate(priceAlertSchema),
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.body.productId).lean();
    if (!product) throw new AppError('Product not found', 404);
    const alert = await PriceAlert.findOneAndUpdate(
      { userId: req.user!.userId, productId: product._id },
      {
        targetPricePaise: req.body.targetPricePaise,
        currentPriceAtCreationPaise: product.sellingPricePaise,
        isTriggered: false,
        isActive: true,
      },
      { upsert: true, new: true }
    );
    res.status(201).json({ success: true, data: alert });
  })
);

router.delete(
  '/price-alerts/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    await PriceAlert.findOneAndDelete({ _id: req.params.id, userId: req.user!.userId });
    res.json({ success: true, data: { deleted: true } });
  })
);

// Curated Smart Grocery Combos — assembled strictly from live DB products & store inventory (zero fake prices)
const COMBO_DEFINITIONS = [
  {
    id: 'breakfast-essentials',
    title: 'Breakfast Essentials',
    subtitle: 'Quick morning staples for a smooth start',
    keywords: ['milk', 'bread', 'egg', 'butter', 'oats', 'banana'],
    tag: 'Morning',
  },
  {
    id: 'monthly-kitchen-pack',
    title: 'Monthly Kitchen Pack',
    subtitle: 'Core grains, dal, oil & everyday cooking needs',
    keywords: ['atta', 'rice', 'dal', 'oil', 'salt', 'sugar'],
    tag: 'Pantry',
  },
  {
    id: 'hostel-starter-kit',
    title: 'Hostel Starter Kit',
    subtitle: 'Ready staples for quick meals & late study nights',
    keywords: ['noodle', 'biscuit', 'milk', 'tea', 'coffee', 'bread'],
    tag: 'Student',
  },
  {
    id: 'weekend-snacks',
    title: 'Weekend Snacks',
    subtitle: 'Chips, drinks & munchies from live stock',
    keywords: ['chip', 'juice', 'coffee', 'chocolate', 'cookie', 'cola'],
    tag: 'Snacks',
  },
  {
    id: 'cleaning-essentials',
    title: 'Cleaning Essentials',
    subtitle: 'Kitchen & home hygiene restock',
    keywords: ['dishwash', 'detergent', 'soap', 'cleaner', 'tissue', 'scrub'],
    tag: 'Home Care',
  },
];

router.get(
  '/combos',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const allProducts = await Product.find({ isActive: true, deletedAt: null })
      .populate('categoryId brandId')
      .lean();
    const enrichedAll = await enrichProductsWithStoreInventory(allProducts, storeId);

    const combos = COMBO_DEFINITIONS.map((def) => {
      const matched: any[] = [];
      const usedIds = new Set<string>();
      for (const kw of def.keywords) {
        const re = new RegExp(escapeRegex(kw), 'i');
        const hit = enrichedAll.find(
          (p) =>
            !usedIds.has(p._id) &&
            (re.test(p.name) || p.tags?.some((t: string) => re.test(t)) || re.test(p.category?.name || ''))
        );
        if (hit) {
          usedIds.add(hit._id);
          matched.push(hit);
        }
        if (matched.length >= 5) break;
      }
      if (matched.length < 2) return null;

      const items = matched.map((p) => {
        const v = p.variants?.find((x: any) => x.availableQty > 0) || p.variants?.[0];
        return {
          productId: p._id,
          variantSku: v?.sku || '',
          slug: p.slug,
          name: p.name,
          unitLabel: v?.label || p.unitLabel,
          weightGrams: v?.weightGrams,
          image: p.images?.[0],
          mrpPaise: v?.mrpPaise ?? p.mrpPaise,
          sellingPricePaise: v?.sellingPricePaise ?? p.sellingPricePaise,
          availableQty: v?.availableQty ?? 0,
          inStock: Boolean(v && v.availableQty > 0),
        };
      });

      const inStockItems = items.filter((i) => i.inStock);
      const mrpTotalPaise = items.reduce((s, i) => s + i.mrpPaise, 0);
      const totalPricePaise = items.reduce((s, i) => s + i.sellingPricePaise, 0);
      return {
        ...def,
        items,
        inStockCount: inStockItems.length,
        totalItemCount: items.length,
        mrpTotalPaise,
        totalPricePaise,
        verifiedSavingsPaise: Math.max(0, mrpTotalPaise - totalPricePaise),
      };
    }).filter(Boolean);

    res.json({ success: true, data: combos });
  })
);

// Back-in-stock notifications (isolated per authenticated user)
router.get(
  '/stock-alerts',
  authenticate,
  asyncHandler(async (req, res) => {
    const alerts = await StockAlert.find({ userId: req.user!.userId, isActive: true })
      .populate('productId', 'name slug images unitLabel')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: alerts });
  })
);

router.post(
  '/stock-alerts',
  authenticate,
  asyncHandler(async (req, res) => {
    const { productId, variantSku, storeId } = req.body;
    if (!productId || !variantSku) throw new AppError('productId and variantSku are required', 400);
    const product = await Product.findById(productId).select('_id name').lean();
    if (!product) throw new AppError('Product not found', 404);
    const alert = await StockAlert.findOneAndUpdate(
      { userId: req.user!.userId, productId, variantSku },
      { storeId: storeId || undefined, isActive: true },
      { upsert: true, new: true }
    );
    res.status(201).json({ success: true, data: alert });
  })
);

router.delete(
  '/stock-alerts/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    await StockAlert.findOneAndDelete({ _id: req.params.id, userId: req.user!.userId });
    res.json({ success: true, data: { deleted: true } });
  })
);

export default router;

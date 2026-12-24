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
  Order,
  Recipe,
  DeliveryZone,
  User,
} from '../models/index.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, escapeRegex, parsePagination } from '../utils/helpers.js';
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

    const resolved = await resolveNearestServiceableStore({
      location: Number.isFinite(lat) && Number.isFinite(lng) ? { lat: lat!, lng: lng! } : undefined,
      pincode,
    });
    if (!resolved) {
      return res.json({ success: true, data: { serviceable: false, reason: 'No active stores configured yet.' } });
    }
    res.json({
      success: true,
      data: {
        ...resolved.eta,
        pricing: resolved.pricingConfig,
        zoneName: resolved.zone?.name,
        city: resolved.store?.address?.city,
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
    const [categories, bestsellers, trending, deals, featured3D, recipes] = await Promise.all([
      Category.find({ isActive: true }).sort({ sortOrder: 1 }).limit(14).lean(),
      Product.find({ isActive: true, deletedAt: null, isBestseller: true }).populate('categoryId brandId').limit(10).lean(),
      Product.find({ isActive: true, deletedAt: null, isTrending: true }).populate('categoryId brandId').limit(10).lean(),
      Product.find({ isActive: true, deletedAt: null, $expr: { $lt: ['$sellingPricePaise', '$mrpPaise'] } })
        .populate('categoryId brandId')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      Product.find({ isActive: true, deletedAt: null, has3DModel: true }).populate('categoryId brandId').limit(6).lean(),
      Recipe.find().limit(6).lean(),
    ]);

    let recentlyPurchased: any[] = [];
    if (req.user) {
      const orders = await Order.find({ customerId: req.user.userId }).sort({ createdAt: -1 }).limit(5).lean();
      const pids = Array.from(new Set(orders.flatMap((o) => o.items.map((i) => String(i.productId))))).slice(0, 8);
      if (pids.length) {
        const docs = await Product.find({ _id: { $in: pids }, isActive: true }).populate('categoryId brandId').lean();
        recentlyPurchased = await enrichProductsWithStoreInventory(docs, storeId);
      }
    }

    const [enrichedBest, enrichedTrend, enrichedDeals, enriched3D] = await Promise.all([
      enrichProductsWithStoreInventory(bestsellers, storeId),
      enrichProductsWithStoreInventory(trending, storeId),
      enrichProductsWithStoreInventory(deals, storeId),
      enrichProductsWithStoreInventory(featured3D, storeId),
    ]);

    res.json({
      success: true,
      data: {
        categories,
        bestsellers: enrichedBest,
        trending: enrichedTrend,
        deals: enrichedDeals,
        featured3D: enriched3D,
        recentlyPurchased,
        recipes,
      },
    });
  })
);

// Search autocomplete & typo-tolerant suggestions
router.get(
  '/products/suggestions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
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
    // Build slightly typo-tolerant regex (allow missing/wrong vowel/single char)
    const fuzzyPattern = q.length >= 4 ? q.split('').join('.{0,1}') : safe;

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
      if (req.user && q.length >= 2) {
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

export default router;

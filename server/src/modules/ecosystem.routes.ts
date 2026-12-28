import crypto from 'node:crypto';
import { Router } from 'express';
import {
  Household,
  HouseholdInventoryItem,
  ShoppingList,
  RecurringPlan,
  QualityReport,
  RiderSafetyIncident,
  Experiment,
  Order,
  Product,
  Inventory,
  Store,
  Cart,
  GroupCart,
  GroupCartMember,
  User,
} from '../models/index.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, escapeRegex, generateInviteCode } from '../utils/helpers.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';
import { emitToGroupCart } from '../sockets/index.js';

const router = Router();

// ==================== MODULE 1: AI HOUSEHOLD GROCERY MANAGER ====================
async function ensureHousehold(userId: string, userName: string) {
  let hh = await Household.findOne({
    $or: [{ ownerId: userId }, { 'members.userId': userId }],
  });
  if (!hh) {
    hh = await Household.create({
      name: `${userName}'s Household`,
      ownerId: userId,
      memberCount: 2,
      members: [{ userId: userId as any, name: userName, role: 'OWNER', invitedAt: new Date() }],
    });
  }
  return hh;
}

router.get(
  '/household',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const [inventory, lists] = await Promise.all([
      HouseholdInventoryItem.find({ householdId: household._id }).sort({ estimatedDepletionAt: 1, name: 1 }).lean(),
      ShoppingList.find({ $or: [{ householdId: household._id }, { userId: req.user!.userId }] })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);
    res.json({ success: true, data: { household, inventory, lists } });
  })
);

router.put(
  '/household',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    if (req.body.name) household.name = String(req.body.name).trim().slice(0, 80);
    if (typeof req.body.memberCount === 'number') {
      household.memberCount = Math.max(1, Math.min(30, Math.round(req.body.memberCount)));
    }
    if (Array.isArray(req.body.dietaryPreferences)) {
      household.dietaryPreferences = req.body.dietaryPreferences.map(String).slice(0, 12);
    }
    if (Array.isArray(req.body.preferredBrands)) {
      household.preferredBrands = req.body.preferredBrands.map(String).slice(0, 20);
    }
    if (Array.isArray(req.body.favoriteCategories)) {
      household.favoriteCategories = req.body.favoriteCategories.map(String).slice(0, 15);
    }
    if (typeof req.body.monthlyBudgetPaise === 'number' && req.body.monthlyBudgetPaise >= 0) {
      household.monthlyBudgetPaise = Math.round(req.body.monthlyBudgetPaise);
    }
    await household.save();
    res.json({ success: true, data: household });
  })
);

router.post(
  '/household/invite',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const name = String(req.body.name || '').trim();
    const email = req.body.email ? String(req.body.email).trim().toLowerCase() : undefined;
    if (!name) throw new AppError('Member name is required', 400);
    const existingUser = email ? await User.findOne({ email }).select('_id name').lean() : null;
    household.members.push({
      userId: existingUser?._id,
      name,
      email,
      role: 'MEMBER',
      invitedAt: new Date(),
    });
    household.memberCount = Math.max(household.memberCount, household.members.length);
    await household.save();
    if (existingUser) {
      await createNotification({
        userId: String(existingUser._id),
        title: `Invited to ${household.name}`,
        message: `${req.user!.name} added you to their GrocDash household pantry.`,
        type: 'SMART_BASKET',
        link: '/smart-basket?tab=household',
      });
    }
    res.status(201).json({ success: true, data: household });
  })
);

router.post(
  '/household/inventory',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const name = String(req.body.name || '').trim();
    if (!name) throw new AppError('Item name is required', 400);
    const avgDays = Math.max(1, Math.min(365, Number(req.body.avgConsumptionDays) || 7));
    const qty = Math.max(0, Number(req.body.quantityRemaining) || 0);
    const depletion = new Date(Date.now() + (qty > 0 ? avgDays : 0) * 86_400_000);
    const item = await HouseholdInventoryItem.create({
      householdId: household._id,
      productId: req.body.productId || undefined,
      variantSku: req.body.variantSku || undefined,
      name,
      category: String(req.body.category || 'Essentials'),
      unitLabel: String(req.body.unitLabel || '1 unit'),
      quantityRemaining: qty,
      quantitySource: 'USER_ENTERED',
      avgConsumptionDays: avgDays,
      lastPurchasedAt: req.body.lastPurchasedAt ? new Date(req.body.lastPurchasedAt) : new Date(),
      estimatedDepletionAt: depletion,
      notes: req.body.notes ? String(req.body.notes).slice(0, 200) : undefined,
    });
    res.status(201).json({ success: true, data: item });
  })
);

router.patch(
  '/household/inventory/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const item = await HouseholdInventoryItem.findOne({ _id: req.params.id, householdId: household._id });
    if (!item) throw new AppError('Inventory item not found', 404);
    if (typeof req.body.quantityRemaining === 'number') {
      item.quantityRemaining = Math.max(0, req.body.quantityRemaining);
      item.quantitySource = 'USER_ENTERED';
    }
    if (typeof req.body.avgConsumptionDays === 'number') {
      item.avgConsumptionDays = Math.max(1, Math.min(365, Math.round(req.body.avgConsumptionDays)));
    }
    item.estimatedDepletionAt = new Date(
      Date.now() + (item.quantityRemaining > 0 ? item.avgConsumptionDays : 0) * 86_400_000
    );
    await item.save();
    res.json({ success: true, data: item });
  })
);

router.delete(
  '/household/inventory/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    await HouseholdInventoryItem.deleteOne({ _id: req.params.id, householdId: household._id });
    res.json({ success: true, data: { deleted: true } });
  })
);

// Sync digital pantry estimates from REAL past delivered/confirmed orders (explicitly tagged AI_ESTIMATED)
router.post(
  '/household/inventory/sync-orders',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const orders = await Order.find({
      customerId: req.user!.userId,
      status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
    })
      .sort({ createdAt: 1 })
      .lean();

    const byProduct = new Map<string, { productId: string; variantSku: string; name: string; unitLabel: string; dates: number[] }>();
    for (const o of orders) {
      const ts = new Date(o.createdAt).getTime();
      for (const it of o.items) {
        const key = String(it.productId);
        const rec = byProduct.get(key) || {
          productId: key,
          variantSku: it.variantSku,
          name: it.name,
          unitLabel: it.unitLabel,
          dates: [],
        };
        rec.dates.push(ts);
        byProduct.set(key, rec);
      }
    }

    let syncedCount = 0;
    for (const rec of byProduct.values()) {
      const gaps: number[] = [];
      for (let i = 1; i < rec.dates.length; i++) {
        const d = Math.round((rec.dates[i] - rec.dates[i - 1]) / 86_400_000);
        if (d > 0) gaps.push(d);
      }
      const avgDays = gaps.length ? Math.max(2, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)) : 7;
      const lastDate = new Date(rec.dates[rec.dates.length - 1]);
      const depletion = new Date(lastDate.getTime() + avgDays * 86_400_000);
      const elapsedRatio = Math.min(1, Math.max(0, (Date.now() - lastDate.getTime()) / (avgDays * 86_400_000)));
      const estQty = Math.round((1 - elapsedRatio) * 100) / 100;

      const existing = await HouseholdInventoryItem.findOne({
        householdId: household._id,
        productId: rec.productId,
      });
      if (existing && existing.quantitySource === 'USER_ENTERED') {
        // Never overwrite customer-entered quantities silently
        existing.lastPurchasedAt = lastDate;
        await existing.save();
      } else if (existing) {
        existing.avgConsumptionDays = avgDays;
        existing.lastPurchasedAt = lastDate;
        existing.estimatedDepletionAt = depletion;
        existing.quantityRemaining = estQty;
        await existing.save();
      } else {
        await HouseholdInventoryItem.create({
          householdId: household._id,
          productId: rec.productId as any,
          variantSku: rec.variantSku,
          name: rec.name,
          unitLabel: rec.unitLabel,
          quantityRemaining: estQty,
          quantitySource: 'AI_ESTIMATED',
          avgConsumptionDays: avgDays,
          lastPurchasedAt: lastDate,
          estimatedDepletionAt: depletion,
        });
      }
      syncedCount += 1;
    }

    const updated = await HouseholdInventoryItem.find({ householdId: household._id })
      .sort({ estimatedDepletionAt: 1 })
      .lean();
    res.json({ success: true, data: { syncedCount, inventory: updated } });
  })
);

// Smart Shopping Lists
router.post(
  '/shopping-lists',
  authenticate,
  asyncHandler(async (req, res) => {
    const household = await ensureHousehold(req.user!.userId, req.user!.name);
    const name = String(req.body.name || '').trim();
    if (!name) throw new AppError('List name is required', 400);
    const list = await ShoppingList.create({
      userId: req.user!.userId,
      householdId: household._id,
      name: name.slice(0, 80),
      isShared: Boolean(req.body.isShared),
      shareCode: req.body.isShared ? generateInviteCode() : undefined,
      reminderDate: req.body.reminderDate ? new Date(req.body.reminderDate) : undefined,
      items: Array.isArray(req.body.items)
        ? req.body.items.map((it: any) => ({
            productId: it.productId || undefined,
            variantSku: it.variantSku || undefined,
            name: String(it.name || '').trim(),
            quantity: Math.max(1, Math.min(50, Number(it.quantity) || 1)),
            unitLabel: it.unitLabel || undefined,
            checked: false,
          })).filter((it: any) => it.name)
        : [],
    });
    res.status(201).json({ success: true, data: list });
  })
);

router.patch(
  '/shopping-lists/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const list = await ShoppingList.findOne({ _id: req.params.id, userId: req.user!.userId });
    if (!list) throw new AppError('Shopping list not found', 404);
    if (req.body.name) list.name = String(req.body.name).trim().slice(0, 80);
    if (Array.isArray(req.body.items)) list.items = req.body.items;
    if (typeof req.body.isShared === 'boolean') {
      list.isShared = req.body.isShared;
      if (req.body.isShared && !list.shareCode) list.shareCode = generateInviteCode();
    }
    if (req.body.reminderDate !== undefined) {
      list.reminderDate = req.body.reminderDate ? new Date(req.body.reminderDate) : undefined;
    }
    await list.save();
    res.json({ success: true, data: list });
  })
);

router.delete(
  '/shopping-lists/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    await ShoppingList.deleteOne({ _id: req.params.id, userId: req.user!.userId });
    res.json({ success: true, data: { deleted: true } });
  })
);

router.post(
  '/shopping-lists/:id/to-cart',
  authenticate,
  asyncHandler(async (req, res) => {
    const list = await ShoppingList.findOne({ _id: req.params.id, userId: req.user!.userId }).lean();
    if (!list) throw new AppError('Shopping list not found', 404);
    const store = req.body.storeId
      ? await Store.findById(req.body.storeId).lean()
      : await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).lean();
    if (!store) throw new AppError('No active store available', 404);

    let cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) cart = await Cart.create({ userId: req.user!.userId, storeId: store._id, items: [] });

    const added: string[] = [];
    const unmatched: string[] = [];

    for (const it of list.items) {
      if (it.checked) continue;
      let product: any = it.productId ? await Product.findById(it.productId).lean() : null;
      if (!product) {
        product = await Product.findOne({
          isActive: true,
          name: new RegExp(escapeRegex(it.name), 'i'),
        }).lean();
      }
      const sku = it.variantSku || product?.variants?.[0]?.sku;
      if (!product || !sku) {
        unmatched.push(it.name);
        continue;
      }
      const inv = await Inventory.findOne({
        storeId: store._id,
        productId: product._id,
        variantSku: sku,
        isAvailable: true,
        availableQty: { $gte: it.quantity },
      }).lean();
      if (!inv) {
        unmatched.push(it.name);
        continue;
      }
      const idx = cart.items.findIndex((ci) => String(ci.productId) === String(product._id) && ci.variantSku === sku);
      if (idx >= 0) cart.items[idx].quantity = Math.min(50, cart.items[idx].quantity + it.quantity);
      else cart.items.push({ productId: product._id, variantSku: sku, quantity: it.quantity, savedForLater: false, addedAt: new Date() });
      added.push(product.name);
    }

    await cart.save();
    res.json({ success: true, data: { added, unmatched, addedCount: added.length } });
  })
);

router.get(
  '/shopping-lists/:id/estimate',
  authenticate,
  asyncHandler(async (req, res) => {
    const list = await ShoppingList.findOne({ _id: req.params.id, userId: req.user!.userId }).lean();
    if (!list) throw new AppError('Shopping list not found', 404);
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const store = storeId
      ? await Store.findById(storeId).lean()
      : await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).lean();

    let estimatedTotalPaise = 0;
    let availableCount = 0;
    const items = [];
    for (const it of list.items) {
      let product: any = it.productId ? await Product.findById(it.productId).lean() : null;
      if (!product) {
        product = await Product.findOne({ isActive: true, name: new RegExp(escapeRegex(it.name), 'i') }).lean();
      }
      const sku = it.variantSku || product?.variants?.[0]?.sku;
      const inv =
        product && sku && store
          ? await Inventory.findOne({ storeId: store._id, productId: product._id, variantSku: sku, isAvailable: true }).lean()
          : null;
      const inStock = Boolean(inv && inv.availableQty >= it.quantity);
      const unitPricePaise = inv?.sellingPricePaise ?? product?.variants?.[0]?.sellingPricePaise ?? 0;
      if (inStock) {
        availableCount += 1;
        estimatedTotalPaise += unitPricePaise * it.quantity;
      }
      items.push({
        name: it.name,
        quantity: it.quantity,
        matchedName: product?.name || null,
        unitPricePaise,
        inStock,
        missing: !product || !inStock,
      });
    }
    res.json({
      success: true,
      data: {
        listId: String(list._id),
        name: list.name,
        storeName: store?.name,
        availableCount,
        missingCount: items.length - availableCount,
        estimatedTotalPaise,
        items,
      },
    });
  })
);

// ==================== MODULE 3: HINDI / HINGLISH / ENGLISH VOICE SHOPPING ====================
const HINGLISH_QTY_MAP: Record<string, number> = {
  ek: 1, one: 1, 'एक': 1,
  do: 2, two: 2, 'दो': 2,
  teen: 3, three: 3, 'तीन': 3,
  char: 4, chaar: 4, four: 4, 'चार': 4,
  paanch: 5, panch: 5, five: 5, 'पांच': 5, 'पाँच': 5,
  aadha: 1, half: 1, 'आधा': 1,
};

const HINGLISH_TERM_MAP: Array<{ patterns: string[]; search: string[]; label: string }> = [
  { patterns: ['aata', 'atta', 'flour', 'आटा'], search: ['atta', 'flour'], label: 'Atta / Wheat Flour' },
  { patterns: ['doodh', 'dudh', 'milk', 'दूध'], search: ['milk'], label: 'Milk' },
  { patterns: ['chini', 'cheeni', 'sugar', 'शक्कर', 'चीनी'], search: ['sugar'], label: 'Sugar' },
  { patterns: ['chawal', 'rice', 'चावल'], search: ['rice'], label: 'Rice' },
  { patterns: ['pyaaz', 'pyaj', 'onion', 'प्याज'], search: ['onion'], label: 'Onion' },
  { patterns: ['aloo', 'alu', 'potato', 'आलू'], search: ['potato'], label: 'Potato' },
  { patterns: ['tamatar', 'tomato', 'टमाटर'], search: ['tomato'], label: 'Tomato' },
  { patterns: ['paneer', 'पनीर'], search: ['paneer'], label: 'Paneer' },
  { patterns: ['dahi', 'curd', 'yogurt', 'दही'], search: ['curd', 'yogurt'], label: 'Curd / Dahi' },
  { patterns: ['tel', 'oil', 'तेल'], search: ['oil'], label: 'Cooking Oil' },
  { patterns: ['namak', 'salt', 'नमक'], search: ['salt'], label: 'Salt' },
  { patterns: ['dal', 'daal', 'lentil', 'दाल'], search: ['dal'], label: 'Dal / Lentils' },
  { patterns: ['ande', 'anda', 'egg', 'eggs', 'अंडे', 'अंडा'], search: ['egg'], label: 'Eggs' },
  { patterns: ['bread', 'pav', 'ब्रेड'], search: ['bread'], label: 'Bread' },
  { patterns: ['chai', 'tea', 'चाय'], search: ['tea'], label: 'Tea / Chai' },
  { patterns: ['seb', 'apple', 'सेब'], search: ['apple'], label: 'Apples' },
  { patterns: ['kela', 'banana', 'केला'], search: ['banana'], label: 'Bananas' },
  { patterns: ['butter', 'makkhan', 'मक्खन'], search: ['butter'], label: 'Butter' },
  { patterns: ['biscuit', 'cookies', 'बिस्किट'], search: ['biscuit', 'cookie'], label: 'Biscuits' },
  { patterns: ['chips', 'namkeen', 'चिप्स'], search: ['chips'], label: 'Chips / Snacks' },
  { patterns: ['soap', 'sabun', 'साबुन'], search: ['soap'], label: 'Soap' },
  { patterns: ['detergent', 'surf', 'सर्फ'], search: ['detergent'], label: 'Detergent' },
];

router.post(
  '/ai/voice-parse',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const transcript = String(req.body.transcript || '').trim();
    const language = String(req.body.language || 'hinglish');
    const storeId = req.body.storeId ? String(req.body.storeId) : undefined;
    if (transcript.length < 2) throw new AppError('Please provide voice transcript text.', 400);

    const lower = transcript.toLowerCase();
    const intent =
      /\b(remove|hatao|hatado|nikalo)\b/.test(lower)
        ? 'REMOVE_ITEM'
        : /\b(cheaper|sasta|saste|alternative)\b/.test(lower)
        ? 'FIND_ALTERNATIVES'
        : /\b(monthly|weekly|list|mahine|hafte)\b/.test(lower)
        ? 'BUILD_LIST'
        : 'ADD_ITEMS';

    // Split clauses to extract localized quantities paired with each product mention
    const clauses = lower.split(/,| aur | and | plus |\+/i).map((c) => c.trim()).filter(Boolean);
    const parsedItems: Array<{
      spokenTerm: string;
      quantity: number;
      ambiguous: boolean;
      selected: any | null;
      alternatives: any[];
    }> = [];
    const seenTerms = new Set<string>();

    const checkClauses = clauses.length ? clauses : [lower];
    for (const clause of checkClauses) {
      const words = clause.split(/\s+/);
      let detectedQty = 1;
      for (const w of words) {
        if (/^\d+$/.test(w)) {
          detectedQty = Math.min(20, Math.max(1, Number(w)));
          break;
        }
        if (HINGLISH_QTY_MAP[w] !== undefined) {
          detectedQty = HINGLISH_QTY_MAP[w];
          break;
        }
      }

      for (const entry of HINGLISH_TERM_MAP) {
        if (seenTerms.has(entry.label)) continue;
        if (!entry.patterns.some((pat) => clause.includes(pat))) continue;
        seenTerms.add(entry.label);

        const reList = entry.search.map((s) => new RegExp(escapeRegex(s), 'i'));
        const products = await Product.find({
          isActive: true,
          deletedAt: null,
          $or: [{ name: { $in: reList } }, { tags: { $in: reList } }, { searchKeywords: { $in: reList } }],
        })
          .limit(6)
          .lean();

        const matches: any[] = [];
        for (const p of products) {
          const v = p.variants?.[0];
          if (!v) continue;
          const inv = await Inventory.findOne({
            ...(storeId ? { storeId } : {}),
            productId: p._id,
            variantSku: v.sku,
            isAvailable: true,
            availableQty: { $gt: 0 },
          }).lean();
          if (!inv) continue;
          matches.push({
            productId: String(p._id),
            variantSku: v.sku,
            name: p.name,
            unitLabel: v.label,
            image: p.images?.[0],
            unitPricePaise: inv.sellingPricePaise,
            mrpPaise: inv.mrpPaise,
            availableQty: inv.availableQty,
          });
        }

        matches.sort((a, b) => a.unitPricePaise - b.unitPricePaise);
        const chosen = intent === 'FIND_ALTERNATIVES' ? matches[0] : matches[0] || null;
        parsedItems.push({
          spokenTerm: entry.label,
          quantity: detectedQty,
          ambiguous: matches.length > 1,
          selected: chosen,
          alternatives: matches.slice(1, 4),
        });
      }
    }

    const totalEstimatedPaise = parsedItems.reduce(
      (sum, it) => sum + (it.selected ? it.selected.unitPricePaise * it.quantity : 0),
      0
    );

    res.json({
      success: true,
      data: {
        transcript,
        language,
        intent,
        requiresConfirmation: true,
        parsedItems,
        totalEstimatedPaise,
        reply:
          parsedItems.length === 0
            ? language === 'hi'
              ? 'माफ कीजिए, मुझे कोई उपलब्ध उत्पाद नहीं मिला। कृपया स्पष्ट रूप से बोलें।'
              : 'No matching in-stock items were found. Try saying e.g. "Ek kilo aata aur do litre doodh".'
            : language === 'hi'
            ? `${parsedItems.length} उत्पाद मिले (कुल ₹${(totalEstimatedPaise / 100).toFixed(0)})। कार्ट में जोड़ने से पहले कृपया पुष्टि करें।`
            : `Matched ${parsedItems.length} item(s) totaling ₹${(totalEstimatedPaise / 100).toFixed(0)}. Please review and confirm before adding to cart.`,
      },
    });
  })
);

// ==================== MODULE 6: GROUP SHOPPING 2.0 ====================
router.patch(
  '/group-carts/:id/items/:variantSku/assign',
  authenticate,
  asyncHandler(async (req, res) => {
    const member = await GroupCartMember.findOne({ groupCartId: req.params.id, userId: req.user!.userId }).lean();
    if (!member) throw new AppError('Not authorized for this group cart', 403);
    const cart = await GroupCart.findById(req.params.id);
    if (!cart || cart.status !== 'OPEN') throw new AppError('Group cart not open', 404);
    const item = cart.items.find((i: any) => i.variantSku === req.params.variantSku);
    if (!item) throw new AppError('Item not found in group cart', 404);
    (item as any).assignedTo = req.body.userId || undefined;
    (item as any).assignedToName = req.body.userName ? String(req.body.userName).slice(0, 60) : undefined;
    (cart as any).activityLog = [
      ...((cart as any).activityLog || []).slice(-29),
      { actorName: req.user!.name, action: `assigned ${item.name} to ${req.body.userName || 'Anyone'}`, createdAt: new Date() },
    ];
    cart.version += 1;
    await cart.save();
    emitToGroupCart(String(cart._id), 'group_cart:updated', { groupCartId: String(cart._id), version: cart.version });
    res.json({ success: true, data: cart });
  })
);

router.get(
  '/group-carts/:id/contributions',
  authenticate,
  asyncHandler(async (req, res) => {
    const member = await GroupCartMember.findOne({ groupCartId: req.params.id, userId: req.user!.userId }).lean();
    if (!member) throw new AppError('Not authorized for this group cart', 403);
    const cart = await GroupCart.findById(req.params.id).lean();
    if (!cart) throw new AppError('Group cart not found', 404);
    const byMember = new Map<string, { name: string; totalPaise: number; itemCount: number }>();
    let grandTotalPaise = 0;
    for (const it of cart.items) {
      const lineTotal = it.unitPricePaise * it.quantity;
      grandTotalPaise += lineTotal;
      const key = (it as any).assignedToName || it.addedByName || 'Member';
      const cur = byMember.get(key) || { name: key, totalPaise: 0, itemCount: 0 };
      cur.totalPaise += lineTotal;
      cur.itemCount += it.quantity;
      byMember.set(key, cur);
    }
    res.json({
      success: true,
      data: {
        grandTotalPaise,
        budgetPaise: cart.budgetPaise || null,
        contributions: Array.from(byMember.values()),
        activityLog: ((cart as any).activityLog || []).slice().reverse(),
      },
    });
  })
);

// ==================== MODULE 7: RECURRING ESSENTIALS SUBSCRIPTIONS ====================
function nextDateForFrequency(frequency: string, customDays?: number): Date {
  const days =
    frequency === 'DAILY' ? 1 : frequency === 'WEEKLY' ? 7 : frequency === 'MONTHLY' ? 30 : Math.max(1, customDays || 7);
  return new Date(Date.now() + days * 86_400_000);
}

router.get(
  '/subscriptions',
  authenticate,
  asyncHandler(async (req, res) => {
    const list = await RecurringPlan.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: list });
  })
);

router.post(
  '/subscriptions',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, frequency = 'WEEKLY', customDays, preferredWindow = '07:00 AM - 09:00 AM', addressLabel, items = [], paymentConsentConfirmed, paymentMethod = 'COD', storeId } = req.body;
    if (!name || !Array.isArray(items) || !items.length) {
      throw new AppError('Subscription name and at least one product are required.', 400);
    }
    if (!paymentConsentConfirmed) {
      throw new AppError('Please confirm payment & order reminder consent to activate a recurring subscription.', 400);
    }

    const hydratedItems = [];
    for (const raw of items) {
      const p = await Product.findById(raw.productId).lean();
      if (!p) continue;
      const v = p.variants?.find((x: any) => x.sku === raw.variantSku) || p.variants?.[0];
      if (!v) continue;
      hydratedItems.push({
        productId: p._id,
        variantSku: v.sku,
        name: p.name,
        unitLabel: v.label,
        quantity: Math.max(1, Math.min(50, Number(raw.quantity) || 1)),
        lastUnitPricePaise: v.sellingPricePaise,
      });
    }
    if (!hydratedItems.length) throw new AppError('No valid catalog products found for subscription.', 400);

    const sub = await RecurringPlan.create({
      userId: req.user!.userId,
      storeId: storeId || undefined,
      name: String(name).trim().slice(0, 80),
      frequency,
      customDays: frequency === 'CUSTOM' ? Math.max(1, Math.min(90, Number(customDays) || 7)) : undefined,
      preferredWindow: String(preferredWindow).slice(0, 40),
      addressLabel: addressLabel ? String(addressLabel).slice(0, 40) : undefined,
      items: hydratedItems,
      status: 'ACTIVE',
      nextDeliveryDate: req.body.nextDeliveryDate ? new Date(req.body.nextDeliveryDate) : nextDateForFrequency(frequency, customDays),
      paymentConsentConfirmed: true,
      paymentMethod,
    });
    res.status(201).json({ success: true, data: sub });
  })
);

router.patch(
  '/subscriptions/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const sub = await RecurringPlan.findOne({ _id: req.params.id, userId: req.user!.userId });
    if (!sub) throw new AppError('Subscription not found', 404);
    if (req.body.status && ['ACTIVE', 'PAUSED', 'CANCELLED'].includes(req.body.status)) {
      sub.status = req.body.status;
    }
    if (req.body.frequency && ['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM'].includes(req.body.frequency)) {
      sub.frequency = req.body.frequency;
      sub.nextDeliveryDate = nextDateForFrequency(sub.frequency, req.body.customDays ?? sub.customDays);
    }
    if (req.body.preferredWindow) sub.preferredWindow = String(req.body.preferredWindow).slice(0, 40);
    if (Array.isArray(req.body.items) && req.body.items.length) sub.items = req.body.items;
    await sub.save();
    res.json({ success: true, data: sub });
  })
);

router.post(
  '/subscriptions/:id/skip',
  authenticate,
  asyncHandler(async (req, res) => {
    const sub = await RecurringPlan.findOne({ _id: req.params.id, userId: req.user!.userId });
    if (!sub) throw new AppError('Subscription not found', 404);
    const isoDay = sub.nextDeliveryDate.toISOString().slice(0, 10);
    if (!sub.skippedDates.includes(isoDay)) sub.skippedDates.push(isoDay);
    sub.nextDeliveryDate = nextDateForFrequency(sub.frequency, sub.customDays);
    await sub.save();
    res.json({ success: true, data: sub });
  })
);

router.delete(
  '/subscriptions/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    await RecurringPlan.deleteOne({ _id: req.params.id, userId: req.user!.userId });
    res.json({ success: true, data: { deleted: true } });
  })
);

// ==================== MODULE 5: CUSTOMER QUALITY REPORTS ====================
router.get(
  '/quality-reports',
  authenticate,
  asyncHandler(async (req, res) => {
    const reports = await QualityReport.find({ reportedBy: req.user!.userId })
      .populate('orderId', 'orderNumber status')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: reports });
  })
);

router.post(
  '/quality-reports',
  authenticate,
  asyncHandler(async (req, res) => {
    const { orderId, productId, productName, batchNumber, type, description } = req.body;
    if (!type || !description || String(description).trim().length < 5) {
      throw new AppError('Issue type and description (min 5 chars) are required.', 400);
    }
    let storeId: any = undefined;
    if (orderId) {
      const order = await Order.findOne({ _id: orderId, customerId: req.user!.userId }).select('storeId').lean();
      if (!order) throw new AppError('Order not found for your account', 404);
      storeId = order.storeId;
    }
    const report = await QualityReport.create({
      reportNumber: `QLT-${Date.now().toString(36).toUpperCase()}`,
      orderId: orderId || undefined,
      productId: productId || undefined,
      productName: productName ? String(productName).slice(0, 140) : undefined,
      storeId,
      batchNumber: batchNumber ? String(batchNumber).slice(0, 60) : undefined,
      reportedBy: req.user!.userId,
      type,
      description: String(description).trim().slice(0, 1500),
    });

    const admins = await User.find({ role: { $in: ['SUPER_ADMIN', 'ADMIN'] }, isActive: true }).select('_id').limit(10).lean();
    await Promise.all(
      admins.map((a) =>
        createNotification({
          userId: String(a._id),
          title: `Quality alert ${report.reportNumber} (${type})`,
          message: String(description).slice(0, 120),
          type: 'SYSTEM',
          link: '/?tab=quality',
        })
      )
    );
    res.status(201).json({ success: true, data: report });
  })
);

// ==================== MODULE 8: RIDER SAFETY INCIDENTS ====================
router.get(
  '/delivery/safety-incidents',
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await RiderSafetyIncident.find({ riderId: req.user!.userId }).sort({ createdAt: -1 }).limit(30).lean();
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/delivery/safety-incidents',
  authenticate,
  asyncHandler(async (req, res) => {
    const { type = 'SOS', note, orderId, location } = req.body;
    if (!note || String(note).trim().length < 3) throw new AppError('Please include a brief note.', 400);
    const incident = await RiderSafetyIncident.create({
      riderId: req.user!.userId,
      orderId: orderId || undefined,
      type,
      note: String(note).trim().slice(0, 1000),
      location: location && typeof location.lat === 'number' ? { lat: location.lat, lng: location.lng } : undefined,
    });
    const admins = await User.find({ role: { $in: ['SUPER_ADMIN', 'ADMIN'] }, isActive: true }).select('_id').limit(10).lean();
    await Promise.all(
      admins.map((a) =>
        createNotification({
          userId: String(a._id),
          title: `Rider ${type} Alert: ${req.user!.name}`,
          message: String(note).slice(0, 120),
          type: 'DELIVERY',
          link: '/?tab=liveops',
        })
      )
    );
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: `RIDER_SAFETY_${type}`,
      entity: 'RiderSafetyIncident',
      entityId: String(incident._id),
    });
    res.status(201).json({ success: true, data: incident });
  })
);

// ==================== MODULE 13: DETERMINISTIC EXPERIMENT ASSIGNMENT ====================
router.get(
  '/experiments/assign/:key',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const exp = await Experiment.findOne({ key: req.params.key.toLowerCase(), status: 'RUNNING' }).lean();
    if (!exp || !exp.variants?.length) {
      return res.json({ success: true, data: { active: false, variant: 'control' } });
    }
    const seed = `${req.user?.userId || req.ip || 'anon'}:${exp.key}`;
    const hash = crypto.createHash('sha256').update(seed).digest().readUInt16BE(0) % 100;
    let acc = 0;
    let chosen = exp.variants[0].name;
    for (const v of exp.variants) {
      acc += v.allocation;
      if (hash < acc) {
        chosen = v.name;
        break;
      }
    }
    res.json({ success: true, data: { active: true, key: exp.key, surface: exp.surface, variant: chosen } });
  })
);

export default router;

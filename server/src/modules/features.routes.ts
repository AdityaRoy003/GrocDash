import { Router } from 'express';
import {
  aiChatSchema,
  smartBudgetSchema,
  groupCartCreateSchema,
  supportTicketSchema,
} from '@grocdash/validation';
import {
  AIConversation,
  Recipe,
  Product,
  Inventory,
  GroupCart,
  GroupCartMember,
  Cart,
  Wallet,
  WalletTransaction,
  Notification,
  SupportTicket,
  Order,
  Store,
  User,
} from '../models/index.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, escapeRegex, generateInviteCode } from '../utils/helpers.js';
import { runAIShoppingAssistant, computeSmartBasketForUser, searchRealCatalogForAI } from '../services/ai.service.js';
import { createNotification } from '../services/notification.service.js';
import { emitToGroupCart } from '../sockets/index.js';
import { buildCartSummary } from './cart.routes.js';

const router = Router();

// ==================== AI SHOPPING ASSISTANT ====================
router.post(
  '/ai/chat',
  authenticate,
  validate(aiChatSchema),
  asyncHandler(async (req, res) => {
    const { message, conversationId, storeId, budgetPaise } = req.body;

    const aiRes = await runAIShoppingAssistant({ message, storeId, budgetPaise });

    let convo = conversationId
      ? await AIConversation.findOne({ _id: conversationId, userId: req.user!.userId })
      : null;

    if (!convo) {
      convo = await AIConversation.create({
        userId: req.user!.userId,
        title: message.slice(0, 60),
        messages: [],
      });
    }

    convo.messages.push({ role: 'user', content: message, createdAt: new Date() } as any);
    convo.messages.push({
      role: 'assistant',
      content: aiRes.reply,
      suggestedProducts: aiRes.suggestedProducts.map((p) => ({
        productId: p.productId,
        variantSku: p.variantSku,
        name: p.name,
        quantity: p.quantity,
        unitPricePaise: p.unitPricePaise,
        image: p.image,
        unitLabel: p.unitLabel,
      })),
      recipes: aiRes.recipes,
      totalEstimatedPaise: aiRes.totalEstimatedPaise,
      provider: aiRes.provider,
      createdAt: new Date(),
    } as any);
    await convo.save();

    res.json({
      success: true,
      data: {
        conversationId: String(convo._id),
        ...aiRes,
      },
    });
  })
);

router.get(
  '/ai/conversations',
  authenticate,
  asyncHandler(async (req, res) => {
    const convos = await AIConversation.find({ userId: req.user!.userId }).sort({ updatedAt: -1 }).limit(15).lean();
    res.json({ success: true, data: convos });
  })
);

// Real in-stock alternatives for an AI-recommended product
router.get(
  '/ai/alternatives/:productId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const source = await Product.findById(req.params.productId).lean();
    if (!source) throw new AppError('Product not found', 404);
    const storeId = req.query.storeId ? String(req.query.storeId) : undefined;
    const candidates = await Product.find({
      _id: { $ne: source._id },
      categoryId: source.categoryId,
      isActive: true,
      deletedAt: null,
    })
      .populate('brandId', 'name')
      .populate('categoryId', 'name')
      .limit(12)
      .lean();

    const results: any[] = [];
    for (const p of candidates) {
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
      results.push({
        productId: String(p._id),
        variantSku: v.sku,
        slug: p.slug,
        name: p.name,
        brand: (p as any).brandId?.name || 'GrocDash',
        category: (p as any).categoryId?.name || 'Essentials',
        quantity: 1,
        unitPricePaise: inv.sellingPricePaise,
        mrpPaise: inv.mrpPaise,
        discountPercent: inv.mrpPaise > inv.sellingPricePaise ? Math.round(((inv.mrpPaise - inv.sellingPricePaise) / inv.mrpPaise) * 100) : 0,
        availableQty: inv.availableQty,
        inStock: true,
        image: p.images?.[0] || `/api/v1/assets/product/${p.slug}.svg`,
        unitLabel: v.label || p.unitLabel,
      });
      if (results.length >= 6) break;
    }
    res.json({ success: true, data: results });
  })
);

// Smart Budget Mode
router.post(
  '/ai/smart-budget',
  optionalAuth,
  validate(smartBudgetSchema),
  asyncHandler(async (req, res) => {
    const { budgetPaise, peopleCount, days, dietaryPreferences, storeId } = req.body;
    const baseKeywords = ['milk', 'bread', 'egg', 'rice', 'atta', 'dal', 'oil', 'potato', 'tomato', 'onion', 'banana', 'curd', 'paneer', 'tea', 'oats'];
    if (dietaryPreferences?.includes('vegetarian') || dietaryPreferences?.includes('veg')) {
      const idx = baseKeywords.indexOf('egg');
      if (idx >= 0) baseKeywords.splice(idx, 1);
    }
    const items = await searchRealCatalogForAI({
      keywords: baseKeywords,
      storeId,
      budgetPaise,
      limit: Math.min(20, Math.max(4, peopleCount * 3)),
    });
    const totalPaise = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
    res.json({
      success: true,
      data: {
        budgetPaise,
        peopleCount,
        days,
        items,
        totalPaise,
        remainingPaise: Math.max(0, budgetPaise - totalPaise),
      },
    });
  })
);

// Smart Basket (purchase history replenishment)
router.get(
  '/smart-basket',
  authenticate,
  asyncHandler(async (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const recommendations = await computeSmartBasketForUser(req.user!.userId, storeId);
    res.json({ success: true, data: recommendations });
  })
);

// ==================== RECIPES -> CART ====================
router.get(
  '/recipes',
  asyncHandler(async (_req, res) => {
    const recipes = await Recipe.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: recipes });
  })
);

router.get(
  '/recipes/:slug/match',
  asyncHandler(async (req, res) => {
    const recipe = await Recipe.findOne({ slug: req.params.slug }).lean();
    if (!recipe) throw new AppError('Recipe not found', 404);
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const effectiveStore = storeId
      ? await Store.findById(storeId).lean()
      : await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).lean();

    const matched = [];
    let estimatedTotalPaise = 0;

    for (const ing of recipe.ingredients) {
      const re = new RegExp(escapeRegex(ing.keyword), 'i');
      const candidates = await Product.find({
        isActive: true,
        $or: [{ name: re }, { tags: re }, { searchKeywords: re }],
      })
        .limit(3)
        .lean();

      const enrichedCandidates = [];
      for (const p of candidates) {
        const v = p.variants[0];
        if (!v) continue;
        const inv = effectiveStore
          ? await Inventory.findOne({ storeId: effectiveStore._id, productId: p._id, variantSku: v.sku }).lean()
          : null;
        enrichedCandidates.push({
          productId: String(p._id),
          variantSku: v.sku,
          name: p.name,
          slug: p.slug,
          unitLabel: v.label,
          image: p.images?.[0],
          sellingPricePaise: inv?.sellingPricePaise ?? v.sellingPricePaise,
          mrpPaise: inv?.mrpPaise ?? v.mrpPaise,
          availableQty: inv?.availableQty ?? 0,
          inStock: Boolean(inv && inv.availableQty > 0),
        });
      }

      const best = enrichedCandidates.find((c) => c.inStock) || enrichedCandidates[0] || null;
      if (best?.inStock) estimatedTotalPaise += best.sellingPricePaise;

      matched.push({
        ingredient: ing,
        selectedProduct: best,
        alternatives: enrichedCandidates.slice(1),
      });
    }

    res.json({ success: true, data: { recipe, matched, estimatedTotalPaise } });
  })
);

// Bulk add verified DB products to cart (used by AI Assistant, Recipe-to-Cart, Smart Basket, Smart Budget)
router.post(
  '/cart/bulk-add',
  authenticate,
  asyncHandler(async (req, res) => {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) throw new AppError('No items supplied', 400);

    const store = req.body.storeId
      ? await Store.findById(req.body.storeId).lean()
      : await Store.findOne({ isActive: true, verificationStatus: 'VERIFIED' }).lean();
    if (!store) throw new AppError('No active store available', 404);

    let cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) {
      cart = await Cart.create({ userId: req.user!.userId, storeId: store._id, items: [] });
    }

    const added: string[] = [];
    const skipped: string[] = [];

    for (const raw of items) {
      const qty = Math.max(1, Math.min(20, Number(raw.quantity) || 1));
      const inv = await Inventory.findOne({
        storeId: store._id,
        productId: raw.productId,
        variantSku: raw.variantSku,
        isAvailable: true,
        availableQty: { $gte: qty },
      }).lean();
      if (!inv) {
        skipped.push(String(raw.name || raw.variantSku));
        continue;
      }
      const idx = cart.items.findIndex(
        (ci) => String(ci.productId) === String(raw.productId) && ci.variantSku === raw.variantSku
      );
      if (idx >= 0) {
        cart.items[idx].quantity = Math.min(50, cart.items[idx].quantity + qty);
        cart.items[idx].savedForLater = false;
      } else {
        cart.items.push({
          productId: raw.productId,
          variantSku: raw.variantSku,
          quantity: qty,
          savedForLater: false,
          addedAt: new Date(),
        } as any);
      }
      added.push(String(raw.name || raw.variantSku));
    }

    await cart.save();
    const summary = await buildCartSummary(req.user!.userId, String(store._id));
    res.json({ success: true, data: { cart: summary, added, skipped } });
  })
);

// ==================== GROUP CART (Collaborative Real-Time Shopping) ====================
async function hydrateGroupCart(groupCartId: string) {
  const gc = await GroupCart.findById(groupCartId).lean();
  if (!gc) return null;
  const members = await GroupCartMember.find({ groupCartId }).lean();
  const totalPaise = gc.items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
  const contributions = members.map((m) => {
    const memberTotal = gc.items
      .filter((i) => String(i.addedBy) === String(m.userId))
      .reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
    return {
      userId: String(m.userId),
      userName: m.userName,
      role: m.role,
      totalPaise: memberTotal,
      itemCount: gc.items.filter((i) => String(i.addedBy) === String(m.userId)).reduce((s, i) => s + i.quantity, 0),
    };
  });
  return { ...gc, members, totalPaise, contributions };
}

router.get(
  '/group-carts',
  authenticate,
  asyncHandler(async (req, res) => {
    const memberships = await GroupCartMember.find({ userId: req.user!.userId }).select('groupCartId').lean();
    const ids = memberships.map((m) => m.groupCartId);
    const list = await Promise.all(ids.map((id) => hydrateGroupCart(String(id))));
    res.json({ success: true, data: list.filter(Boolean) });
  })
);

router.post(
  '/group-carts',
  authenticate,
  validate(groupCartCreateSchema),
  asyncHandler(async (req, res) => {
    const inviteCode = generateInviteCode(6);
    const gc = await GroupCart.create({
      name: req.body.name,
      inviteCode,
      ownerId: req.user!.userId,
      storeId: req.body.storeId,
      budgetPaise: req.body.budgetPaise,
      items: [],
    });
    await GroupCartMember.create({
      groupCartId: gc._id,
      userId: req.user!.userId,
      userName: req.user!.name,
      role: 'OWNER',
    });
    res.status(201).json({ success: true, data: await hydrateGroupCart(String(gc._id)) });
  })
);

router.post(
  '/group-carts/join',
  authenticate,
  asyncHandler(async (req, res) => {
    const code = String(req.body.inviteCode || '').trim().toUpperCase();
    const gc = await GroupCart.findOne({ inviteCode: code, status: 'OPEN' });
    if (!gc) throw new AppError('Open group cart not found with that invite code', 404);
    await GroupCartMember.findOneAndUpdate(
      { groupCartId: gc._id, userId: req.user!.userId },
      { userName: req.user!.name, role: String(gc.ownerId) === req.user!.userId ? 'OWNER' : 'MEMBER' },
      { upsert: true }
    );
    emitToGroupCart(String(gc._id), 'group_cart:updated', {
      groupCartId: String(gc._id),
      version: gc.version,
      actorName: req.user!.name,
      action: 'member_joined',
    });
    res.json({ success: true, data: await hydrateGroupCart(String(gc._id)) });
  })
);

router.post(
  '/group-carts/:id/items',
  authenticate,
  asyncHandler(async (req, res) => {
    const member = await GroupCartMember.findOne({ groupCartId: req.params.id, userId: req.user!.userId }).lean();
    if (!member) throw new AppError('You are not a member of this group cart', 403);
    const gc = await GroupCart.findOne({ _id: req.params.id, status: 'OPEN' });
    if (!gc) throw new AppError('Group cart not found or already closed', 404);

    const { productId, variantSku, quantity = 1 } = req.body;
    const safeQty = Math.round(Number(quantity));
    if (!Number.isFinite(safeQty) || safeQty < 1 || safeQty > 50) {
      throw new AppError('Quantity must be an integer between 1 and 50', 400);
    }
    const product = await Product.findById(productId).lean();
    if (!product) throw new AppError('Product not found', 404);
    const variant = product.variants.find((v) => v.sku === variantSku) || product.variants[0];
    const inv = await Inventory.findOne({ productId, variantSku: variant.sku }).lean();

    const idx = gc.items.findIndex(
      (i) => String(i.productId) === String(productId) && i.variantSku === variant.sku && String(i.addedBy) === req.user!.userId
    );
    if (idx >= 0) {
      gc.items[idx].quantity = Math.min(50, gc.items[idx].quantity + safeQty);
    } else {
      gc.items.push({
        productId: product._id,
        variantSku: variant.sku,
        addedBy: req.user!.userId as any,
        addedByName: req.user!.name,
        quantity: safeQty,
        unitPricePaise: inv?.sellingPricePaise ?? variant.sellingPricePaise,
        name: product.name,
        image: product.images?.[0] || '',
        unitLabel: variant.label,
      } as any);
    }
    gc.version += 1;
    await gc.save();

    emitToGroupCart(String(gc._id), 'group_cart:updated', {
      groupCartId: String(gc._id),
      version: gc.version,
      actorName: req.user!.name,
      action: `added ${product.name}`,
    });
    res.json({ success: true, data: await hydrateGroupCart(String(gc._id)) });
  })
);

router.delete(
  '/group-carts/:id/items/:variantSku',
  authenticate,
  asyncHandler(async (req, res) => {
    const member = await GroupCartMember.findOne({ groupCartId: req.params.id, userId: req.user!.userId }).lean();
    if (!member) throw new AppError('Not a member of this group cart', 403);
    const gc = await GroupCart.findOne({ _id: req.params.id, status: 'OPEN' });
    if (!gc) throw new AppError('Group cart not found', 404);

    // Members can only remove their own items; Owner can remove any
    gc.items = gc.items.filter(
      (i) =>
        !(
          i.variantSku === req.params.variantSku &&
          (member.role === 'OWNER' || String(i.addedBy) === req.user!.userId)
        )
    ) as any;
    gc.version += 1;
    await gc.save();

    emitToGroupCart(String(gc._id), 'group_cart:updated', {
      groupCartId: String(gc._id),
      version: gc.version,
      actorName: req.user!.name,
      action: 'removed_item',
    });
    res.json({ success: true, data: await hydrateGroupCart(String(gc._id)) });
  })
);

// Owner-only transfer of Group Cart into personal Cart for checkout
router.post(
  '/group-carts/:id/move-to-checkout',
  authenticate,
  asyncHandler(async (req, res) => {
    const gc = await GroupCart.findOne({ _id: req.params.id, status: 'OPEN' });
    if (!gc) throw new AppError('Open group cart not found', 404);
    if (String(gc.ownerId) !== req.user!.userId) {
      throw new AppError('Only the group cart owner can initiate checkout', 403);
    }
    if (gc.items.length === 0) throw new AppError('Group cart is empty', 400);

    let cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) cart = await Cart.create({ userId: req.user!.userId, items: [] });

    for (const item of gc.items) {
      const idx = cart.items.findIndex(
        (ci) => String(ci.productId) === String(item.productId) && ci.variantSku === item.variantSku
      );
      if (idx >= 0) cart.items[idx].quantity = Math.min(50, cart.items[idx].quantity + Math.max(1, item.quantity));
      else
        cart.items.push({
          productId: item.productId,
          variantSku: item.variantSku,
          quantity: Math.min(50, Math.max(1, item.quantity)),
          savedForLater: false,
          addedAt: new Date(),
        } as any);
    }
    await cart.save();
    gc.status = 'CHECKED_OUT';
    await gc.save();
    emitToGroupCart(String(gc._id), 'group_cart:updated', {
      groupCartId: String(gc._id),
      version: gc.version + 1,
      actorName: req.user!.name,
      action: 'moved_to_checkout',
    });
    res.json({ success: true, data: await buildCartSummary(req.user!.userId) });
  })
);

// ==================== WALLET, NOTIFICATIONS, SUPPORT & CUSTOMER ANALYTICS ====================
router.get(
  '/wallet',
  authenticate,
  asyncHandler(async (req, res) => {
    let wallet = await Wallet.findOne({ userId: req.user!.userId }).lean();
    if (!wallet) wallet = (await Wallet.create({ userId: req.user!.userId, balancePaise: 0 })).toObject();
    const transactions = await WalletTransaction.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).limit(30).lean();
    res.json({ success: true, data: { balancePaise: wallet.balancePaise, transactions } });
  })
);

router.get(
  '/notifications',
  authenticate,
  asyncHandler(async (req, res) => {
    const notifications = await Notification.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).limit(40).lean();
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ success: true, data: { notifications, unreadCount } });
  })
);

router.patch(
  '/notifications/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user!.userId, isRead: false }, { isRead: true });
    res.json({ success: true, data: { updated: true, unreadCount: 0 } });
  })
);

router.patch(
  '/notifications/:id/read',
  authenticate,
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

router.get(
  '/support-tickets',
  authenticate,
  asyncHandler(async (req, res) => {
    const tickets = await SupportTicket.find({ userId: req.user!.userId })
      .populate('orderId', 'orderNumber status storeName pricing.grandTotalPaise createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: tickets });
  })
);

router.post(
  '/support-tickets',
  authenticate,
  validate(supportTicketSchema),
  asyncHandler(async (req, res) => {
    let linkedOrderNumber = '';
    if (req.body.orderId) {
      const order = await Order.findOne({ _id: req.body.orderId, customerId: req.user!.userId })
        .select('orderNumber')
        .lean();
      if (!order) throw new AppError('Order not found for this account', 404);
      linkedOrderNumber = order.orderNumber;
    }

    const ticket = await SupportTicket.create({
      ticketNumber: `TKT-${Date.now().toString(36).toUpperCase()}`,
      userId: req.user!.userId,
      orderId: req.body.orderId || undefined,
      itemContext: req.body.itemContext || undefined,
      subject: req.body.subject,
      category: req.body.category,
      attachments: Array.isArray(req.body.attachments) ? req.body.attachments.slice(0, 2) : [],
      priority: req.body.orderId ? 'HIGH' : 'MEDIUM',
      messages: [
        {
          senderId: req.user!.userId,
          senderRole: req.user!.role,
          senderName: req.user!.name,
          text: req.body.message,
          createdAt: new Date(),
        },
      ],
    });

    const staff = await User.find({
      role: { $in: ['SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT'] },
      isActive: true,
    })
      .select('_id')
      .limit(20)
      .lean();

    const itemHint = req.body.itemContext?.name ? ` • Item: ${req.body.itemContext.name}` : '';
    const orderHint = linkedOrderNumber ? ` (${linkedOrderNumber}${itemHint})` : '';
    await Promise.all(
      staff.map((u) =>
        createNotification({
          userId: String(u._id),
          title: `New ticket ${ticket.ticketNumber}${orderHint}`,
          message: req.body.subject,
          type: 'SYSTEM',
          link: '/?tab=tickets',
        })
      )
    );

    res.status(201).json({ success: true, data: ticket });
  })
);

router.get(
  '/analytics/customer',
  authenticate,
  asyncHandler(async (req, res) => {
    const orders = await Order.find({
      customerId: req.user!.userId,
      status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
    }).lean();
    const totalSpentPaise = orders.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
    const totalSavedPaise = orders.reduce((s, o) => s + o.pricing.productDiscountPaise + o.pricing.couponDiscountPaise, 0);
    const freqMap = new Map<string, number>();
    for (const o of orders) {
      for (const i of o.items) freqMap.set(i.name, (freqMap.get(i.name) || 0) + i.quantity);
    }
    const topProducts = Array.from(freqMap.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);
    res.json({
      success: true,
      data: {
        orderCount: orders.length,
        totalSpentPaise,
        totalSavedPaise,
        avgOrderPaise: orders.length ? Math.round(totalSpentPaise / orders.length) : 0,
        topProducts,
      },
    });
  })
);

export default router;

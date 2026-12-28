import { env } from '../config/env.js';
import { Product, Inventory, Recipe, Order } from '../models/index.js';
import { escapeRegex } from '../utils/helpers.js';

export interface SuggestedProductItem {
  productId: string;
  variantSku: string;
  slug?: string;
  name: string;
  brand?: string;
  category?: string;
  quantity: number;
  unitPricePaise: number;
  mrpPaise: number;
  discountPercent?: number;
  availableQty: number;
  inStock?: boolean;
  image: string;
  unitLabel: string;
}

export interface AIShoppingResponse {
  reply: string;
  provider: 'gemini' | 'openai' | 'catalog-engine';
  suggestedProducts: SuggestedProductItem[];
  recipes: Array<{ _id: string; title: string; slug: string; prepTimeMinutes: number; description: string }>;
  totalEstimatedPaise: number;
  budgetPaise?: number;
}

function parseBudgetPaiseFromText(text: string): number | undefined {
  const match = text.match(/(?:rs\.?|₹|inr|under|budget|within)\s*(\d{2,6})/i);
  if (match) {
    return Number(match[1]) * 100;
  }
  return undefined;
}

function pickKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  const stopWords = new Set([
    'i', 'need', 'want', 'for', 'the', 'and', 'with', 'under', 'rs', 'inr', 'me', 'a', 'an', 'to', 'of', 'in', 'my',
    'please', 'create', 'suggest', 'list', 'items', 'groceries', 'grocery', 'can', 'cook', 'what', 'show', 'give', 'some',
    'make', 'buy', 'people', 'one', 'week', 'month', 'days', 'budget', 'rupees',
  ]);
  const tokens = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w) && !/^\d+$/.test(w));

  // Intent expansions
  if (lower.includes('breakfast') || lower.includes('healthy')) {
    tokens.push('oats', 'milk', 'egg', 'bread', 'banana', 'yogurt', 'curd', 'honey', 'muesli', 'almonds', 'peanut');
  }
  if (lower.includes('monthly') || lower.includes('essentials') || lower.includes('household')) {
    tokens.push('atta', 'rice', 'dal', 'oil', 'salt', 'sugar', 'tea', 'detergent', 'soap', 'toothpaste', 'dishwash');
  }
  if (lower.includes('weekly') || lower.includes('family') || lower.includes('four')) {
    tokens.push('atta', 'rice', 'dal', 'milk', 'curd', 'paneer', 'bread', 'egg', 'potato', 'tomato', 'onion', 'banana', 'apple', 'oil');
  }
  if (lower.includes('snack') || lower.includes('party') || lower.includes('movie')) {
    tokens.push('chips', 'juice', 'cola', 'biscuit', 'chocolate', 'popcorn', 'noodles', 'coffee');
  }
  if (lower.includes('protein') || lower.includes('gym') || lower.includes('fitness')) {
    tokens.push('paneer', 'egg', 'milk', 'oats', 'peanut', 'almond', 'curd', 'banana', 'dal');
  }
  if (lower.includes('chai') || lower.includes('tea')) {
    tokens.push('tea', 'milk', 'ginger', 'sugar', 'biscuit');
  }
  return Array.from(new Set(tokens)).slice(0, 14);
}

/**
 * Loads ONLY real, in-stock products from MongoDB for a given store.
 * The AI NEVER invents products, prices, or stock.
 */
export async function searchRealCatalogForAI(params: {
  keywords: string[];
  storeId?: string;
  limit?: number;
  budgetPaise?: number;
  dietaryPreferences?: string[];
}): Promise<SuggestedProductItem[]> {
  const limit = params.limit ?? 14;
  const regexes = params.keywords.map((k) => new RegExp(escapeRegex(k), 'i'));

  const filter: any = { isActive: true, deletedAt: null };
  if (regexes.length > 0) {
    filter.$or = [
      { name: { $in: regexes } },
      { tags: { $in: regexes } },
      { searchKeywords: { $in: regexes } },
    ];
  }

  let products = await Product.find(filter)
    .populate('brandId', 'name')
    .populate('categoryId', 'name')
    .limit(40)
    .lean();
  if (products.length < 4) {
    const fallback = await Product.find({ isActive: true, deletedAt: null, isBestseller: true })
      .populate('brandId', 'name')
      .populate('categoryId', 'name')
      .limit(20)
      .lean();
    const seen = new Set(products.map((p) => String(p._id)));
    for (const f of fallback) {
      if (!seen.has(String(f._id))) products.push(f);
    }
  }

  const results: SuggestedProductItem[] = [];
  let runningTotal = 0;

  for (const p of products) {
    const variant = p.variants?.[0];
    if (!variant) continue;
    const inv = await Inventory.findOne({
      ...(params.storeId ? { storeId: params.storeId } : {}),
      productId: p._id,
      variantSku: variant.sku,
      isAvailable: true,
      availableQty: { $gt: 0 },
    }).lean();

    if (!inv) continue;

    const unitPrice = inv.sellingPricePaise;
    if (params.budgetPaise && runningTotal + unitPrice > params.budgetPaise) {
      continue;
    }

    const discountPercent =
      inv.mrpPaise > unitPrice ? Math.round(((inv.mrpPaise - unitPrice) / inv.mrpPaise) * 100) : 0;

    results.push({
      productId: String(p._id),
      variantSku: variant.sku,
      slug: p.slug,
      name: p.name,
      brand: (p as any).brandId?.name || 'GrocDash',
      category: (p as any).categoryId?.name || 'Essentials',
      quantity: 1,
      unitPricePaise: unitPrice,
      mrpPaise: inv.mrpPaise,
      discountPercent,
      availableQty: inv.availableQty,
      inStock: inv.availableQty > 0,
      image: p.images?.[0] || `/api/v1/assets/product/${p.slug}.svg`,
      unitLabel: variant.label || p.unitLabel,
    });
    runningTotal += unitPrice;
    if (results.length >= limit) break;
  }

  return results;
}

async function callOptionalLLM(prompt: string, catalogContext: string): Promise<{ text: string; provider: 'gemini' | 'openai' } | null> {
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `You are GrocDash AI, a friendly hyperlocal Indian grocery shopping assistant. ONLY recommend products from the verified catalog list below. Do not invent prices or claim to modify orders/payments. Keep reply concise, warm, and actionable (2-4 sentences plus brief bullet highlights).\n\nVERIFIED IN-STOCK CATALOG:\n${catalogContext}\n\nUSER QUERY:\n${prompt}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (resp.ok) {
        const json = (await resp.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { text, provider: 'gemini' };
      }
    } catch (err) {
      console.warn('[AI] Gemini call failed, falling back to catalog engine:', err);
    }
  }

  if (env.OPENAI_API_KEY) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          messages: [
            {
              role: 'system',
              content: `You are GrocDash AI, an Indian grocery assistant. Only reference items from the verified in-stock catalog below. Never invent prices or modify orders/payments.\n\nCATALOG:\n${catalogContext}`,
            },
            { role: 'user', content: prompt },
          ],
          max_tokens: 320,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as any;
        const text = json?.choices?.[0]?.message?.content;
        if (text) return { text, provider: 'openai' };
      }
    } catch (err) {
      console.warn('[AI] OpenAI call failed, falling back to catalog engine:', err);
    }
  }

  return null;
}

export async function runAIShoppingAssistant(params: {
  message: string;
  storeId?: string;
  budgetPaise?: number;
}): Promise<AIShoppingResponse> {
  const budgetPaise = params.budgetPaise || parseBudgetPaiseFromText(params.message);
  const keywords = pickKeywords(params.message);
  const suggestedProducts = await searchRealCatalogForAI({
    keywords,
    storeId: params.storeId,
    limit: budgetPaise ? 16 : 8,
    budgetPaise,
  });

  // Match recipes if user mentions ingredients or cooking
  const recipeRegexes = keywords.slice(0, 6).map((k) => new RegExp(escapeRegex(k), 'i'));
  const recipes = recipeRegexes.length
    ? await Recipe.find({
        $or: [
          { title: { $in: recipeRegexes } },
          { 'ingredients.keyword': { $in: recipeRegexes } },
          { 'ingredients.name': { $in: recipeRegexes } },
        ],
      })
        .select('title slug prepTimeMinutes description')
        .limit(3)
        .lean()
    : [];

  const totalEstimatedPaise = suggestedProducts.reduce((sum, p) => sum + p.unitPricePaise * p.quantity, 0);

  const catalogContext = suggestedProducts
    .map((p) => `- ${p.name} (${p.unitLabel}) — ₹${(p.unitPricePaise / 100).toFixed(0)} [${p.availableQty} in stock]`)
    .join('\n');

  const llm = await callOptionalLLM(params.message, catalogContext);

  let reply: string;
  let provider: AIShoppingResponse['provider'] = 'catalog-engine';

  if (llm) {
    reply = llm.text;
    provider = llm.provider;
  } else {
    const lower = params.message.toLowerCase();
    const totalRupees = Math.round(totalEstimatedPaise / 100);
    if (suggestedProducts.length === 0) {
      reply =
        "I checked our live store inventory and couldn't find exact in-stock matches for that query. Try asking for daily essentials, healthy breakfast items, recipes with potatoes and tomatoes, or a weekly budget basket!";
    } else if (budgetPaise) {
      const budgetRupees = Math.round(budgetPaise / 100);
      reply = `Here is a live, in-stock basket tailored within your ₹${budgetRupees} budget. I selected ${suggestedProducts.length} real products totaling ₹${totalRupees} (saving ₹${Math.round(
        suggestedProducts.reduce((s, p) => s + Math.max(0, p.mrpPaise - p.unitPricePaise), 0) / 100
      )} off MRP). You can review stock and add any or all items to your cart below.`;
    } else if (lower.includes('cook') || lower.includes('recipe')) {
      reply = recipes.length
        ? `Great ingredients! Based on what we have in stock, you can make ${recipes.map((r) => `**${r.title}**`).join(', ')}. I've also pulled the matching live grocery items totaling ₹${totalRupees}.`
        : `I found ${suggestedProducts.length} fresh, in-stock ingredients totaling ₹${totalRupees} that pair well for quick Indian home cooking. Add the ones you need below!`;
    } else {
      reply = `I found ${suggestedProducts.length} verified, in-stock picks from your local GrocDash store totaling ₹${totalRupees}. Every price and stock count is pulled directly from our database — click below to add any item to your cart.`;
    }
  }

  return {
    reply,
    provider,
    suggestedProducts,
    recipes: recipes.map((r) => ({
      _id: String(r._id),
      title: r.title,
      slug: r.slug,
      prepTimeMinutes: r.prepTimeMinutes,
      description: r.description,
    })),
    totalEstimatedPaise,
    budgetPaise,
  };
}

/**
 * Generates Smart Basket replenishment recommendations from real customer order history.
 */
export async function computeSmartBasketForUser(userId: string, storeId?: string) {
  const orders = await Order.find({
    customerId: userId,
    status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] },
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  const stats = new Map<
    string,
    { productId: string; variantSku: string; name: string; image: string; unitLabel: string; count: number; totalQty: number; lastBought: Date; dates: Date[] }
  >();

  for (const order of orders) {
    for (const item of order.items) {
      const key = `${item.productId}:${item.variantSku}`;
      const existing = stats.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalQty += item.quantity;
        existing.dates.push(order.createdAt);
        if (order.createdAt > existing.lastBought) existing.lastBought = order.createdAt;
      } else {
        stats.set(key, {
          productId: String(item.productId),
          variantSku: item.variantSku,
          name: item.name,
          image: item.image,
          unitLabel: item.unitLabel,
          count: 1,
          totalQty: item.quantity,
          lastBought: order.createdAt,
          dates: [order.createdAt],
        });
      }
    }
  }

  const recommendations: Array<Record<string, unknown>> = [];

  if (stats.size > 0) {
    for (const entry of stats.values()) {
      const prod = await Product.findById(entry.productId).select('replenishmentDays sellingPricePaise mrpPaise slug name images').lean();
      if (!prod) continue;
      const inv = await Inventory.findOne({
        ...(storeId ? { storeId } : {}),
        productId: entry.productId,
        variantSku: entry.variantSku,
      }).lean();

      let intervalDays = prod.replenishmentDays || 7;
      if (entry.dates.length >= 2) {
        const sorted = [...entry.dates].sort((a, b) => a.getTime() - b.getTime());
        let totalGap = 0;
        for (let i = 1; i < sorted.length; i++) {
          totalGap += (sorted[i].getTime() - sorted[i - 1].getTime()) / (1000 * 60 * 60 * 24);
        }
        intervalDays = Math.max(2, Math.min(60, Math.round(totalGap / (sorted.length - 1))));
      }

      const daysSinceLast = Math.floor((Date.now() - entry.lastBought.getTime()) / (1000 * 60 * 60 * 24));
      const dueInDays = intervalDays - daysSinceLast;

      recommendations.push({
        productId: entry.productId,
        variantSku: entry.variantSku,
        name: prod.name,
        slug: prod.slug,
        image: prod.images?.[0] || entry.image,
        unitLabel: entry.unitLabel,
        purchaseCount: entry.count,
        estimatedIntervalDays: intervalDays,
        daysSinceLastPurchase: daysSinceLast,
        dueInDays,
        isDueSoon: dueInDays <= 2,
        sellingPricePaise: inv?.sellingPricePaise ?? prod.sellingPricePaise,
        mrpPaise: inv?.mrpPaise ?? prod.mrpPaise,
        inStock: Boolean(inv && inv.availableQty > 0),
        reason:
          entry.count > 1
            ? `Usually bought every ${intervalDays} days (${entry.count} past orders)`
            : `Replenish every ~${intervalDays} days`,
      });
    }
  } else {
    // New customer fallback: curated daily essentials from real DB
    const essentials = await Product.find({
      isActive: true,
      tags: { $in: ['daily-essential', 'staple', 'dairy', 'breakfast'] },
    })
      .limit(8)
      .lean();
    for (const p of essentials) {
      const v = p.variants?.[0];
      if (!v) continue;
      const inv = await Inventory.findOne({ ...(storeId ? { storeId } : {}), productId: p._id, variantSku: v.sku }).lean();
      if (!inv || inv.availableQty <= 0) continue;
      recommendations.push({
        productId: String(p._id),
        variantSku: v.sku,
        name: p.name,
        slug: p.slug,
        image: p.images?.[0],
        unitLabel: v.label,
        purchaseCount: 0,
        estimatedIntervalDays: p.replenishmentDays || 7,
        daysSinceLastPurchase: 0,
        dueInDays: 0,
        isDueSoon: true,
        sellingPricePaise: inv.sellingPricePaise,
        mrpPaise: inv.mrpPaise,
        inStock: true,
        reason: 'Popular Indian household essential to start your Smart Basket',
      });
    }
  }

  return recommendations.sort((a: any, b: any) => a.dueInDays - b.dueInDays).slice(0, 12);
}

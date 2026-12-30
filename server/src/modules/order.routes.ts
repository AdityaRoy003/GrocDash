import { Router } from 'express';
import { ORDER_ALLOWED_TRANSITIONS, SUBSTITUTION_PREFERENCES, type OrderStatus } from '@grocdash/shared-types';
import { checkoutSchema, verifyPaymentSchema } from '@grocdash/validation';
import {
  Order,
  Cart,
  Address,
  Payment,
  Refund,
  Coupon,
  Store,
  Wallet,
  WalletTransaction,
  Delivery,
  WebhookEvent,
  PlatformConfig,
  User,
} from '../models/index.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { withOptionalTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError, asyncHandler, generateOrderNumber, generateOtp, parsePagination } from '../utils/helpers.js';
import { buildCartSummary, calculateCouponDiscount } from './cart.routes.js';
import { resolveNearestServiceableStore } from '../services/eta.service.js';
import {
  reserveInventoryItems,
  commitReservationsForOrder,
  releaseReservationsForOrder,
  restockOrderItems,
} from '../services/inventory.service.js';
import {
  createPaymentProviderOrder,
  verifyPaymentSignature,
  computePaymentSignature,
  verifyWebhookSignature,
} from '../services/payment.service.js';
import { createNotification, enqueueOutboxEvent, writeAuditLog } from '../services/notification.service.js';
import { emitToOrder, emitToStore, emitToUser, emitToAdmin } from '../sockets/index.js';

const router = Router();

export async function transitionOrderStatus(params: {
  orderId: string;
  targetStatus: OrderStatus;
  note?: string;
  actorId?: string;
  actorRole?: any;
}) {
  const order = await Order.findById(params.orderId);
  if (!order) throw new AppError('Order not found', 404);
  const allowed = ORDER_ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowed.includes(params.targetStatus)) {
    throw new AppError(`Cannot transition order from ${order.status} to ${params.targetStatus}`, 409);
  }
  order.status = params.targetStatus;
  order.statusHistory.push({
    status: params.targetStatus,
    timestamp: new Date(),
    note: params.note,
    actorId: params.actorId as any,
    actorRole: params.actorRole,
  });
  await order.save();

  const eventPayload = {
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    storeId: String(order.storeId),
    deliveryPartnerId: order.deliveryPartnerId ? String(order.deliveryPartnerId) : undefined,
    status: order.status,
    note: params.note,
    etaMinutes: order.etaMinutes,
    timestamp: new Date().toISOString(),
  };
  emitToOrder(String(order._id), 'order:updated', eventPayload);
  emitToUser(String(order.customerId), 'order:updated', eventPayload);
  emitToStore(String(order.storeId), 'order:updated', eventPayload);
  emitToAdmin('order:updated', eventPayload);
  if (order.deliveryPartnerId) {
    emitToUser(String(order.deliveryPartnerId), 'order:updated', eventPayload);
  }

  return order;
}

// Checkout & Order Placement (atomic reservation, server-side pricing, idempotency)
router.post(
  '/checkout',
  authenticate,
  validate(checkoutSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const { addressId, paymentMethod, deliveryInstructions, scheduledSlot, couponCode, idempotencyKey } = req.body;

    if (idempotencyKey) {
      const existingOrder = await Order.findOne({ idempotencyKey, customerId: userId }).lean();
      if (existingOrder) {
        return res.json({ success: true, data: { order: existingOrder, duplicate: true } });
      }
    }

    const address = await Address.findOne({ _id: addressId, userId, deletedAt: null }).lean();
    if (!address) throw new AppError('Selected delivery address not found', 404);

    const resolved = await resolveNearestServiceableStore({
      location: address.location,
      pincode: address.pincode,
    });
    if (!resolved || !resolved.eta.serviceable) {
      throw new AppError(
        resolved?.eta.reason || 'Sorry, your selected address is outside our serviceable area.',
        400
      );
    }

    const cartSummary = await buildCartSummary(userId, String(resolved.store._id));
    if (cartSummary.items.length === 0) {
      throw new AppError('Your cart is empty', 400);
    }

    const platformConfig = await PlatformConfig.findOne({ key: 'global' }).lean();
    if (paymentMethod === 'COD' && platformConfig && !platformConfig.codEnabled) {
      throw new AppError('Cash on Delivery is currently disabled', 400);
    }
    if (paymentMethod === 'COD' && platformConfig && cartSummary.grandTotalPaise > platformConfig.maxCodOrderPaise) {
      throw new AppError(`COD is available only up to ₹${Math.round(platformConfig.maxCodOrderPaise / 100)}`, 400);
    }

    // Recompute coupon server-side (never trust client totals)
    let appliedCouponCode = couponCode || cartSummary.couponCode;
    let couponDiscountPaise = 0;
    if (appliedCouponCode) {
      const check = await calculateCouponDiscount(appliedCouponCode, cartSummary.subtotalPaise, userId);
      if (check.coupon) {
        appliedCouponCode = check.coupon.code;
        couponDiscountPaise = check.discountPaise;
      } else {
        appliedCouponCode = undefined;
      }
    }

    const customerDoc = await User.findById(userId).select('substitutionPreference').lean();
    const rawSubPref = req.body?.substitutionPreference || customerDoc?.substitutionPreference || 'SIMILAR_BRAND';
    const substitutionPreference = (SUBSTITUTION_PREFERENCES as readonly string[]).includes(rawSubPref)
      ? rawSubPref
      : 'SIMILAR_BRAND';

    const deliveryFeePaise =
      cartSummary.subtotalPaise >= resolved.pricingConfig.freeDeliveryThresholdPaise
        ? 0
        : resolved.pricingConfig.deliveryFeePaise;
    const platformFeePaise = resolved.pricingConfig.platformFeePaise;
    const rawTip = Number(req.body?.tipPaise || 0);
    const tipPaise = Number.isFinite(rawTip) && rawTip > 0 ? Math.min(50000, Math.round(rawTip)) : 0;
    const grandTotalPaise = Math.max(
      0,
      cartSummary.subtotalPaise - couponDiscountPaise + deliveryFeePaise + platformFeePaise + tipPaise + cartSummary.taxPaise
    );
    const commissionPercent = resolved.store.commissionPercent ?? platformConfig?.defaultCommissionPercent ?? 8;
    const commissionPaise = Math.round((cartSummary.subtotalPaise * commissionPercent) / 100);

    const etaMinutes = Math.round((resolved.eta.estimatedMinutesMin + resolved.eta.estimatedMinutesMax) / 2);
    const estimatedDeliveryAt = new Date(Date.now() + etaMinutes * 60 * 1000);
    const deliveryOtp = generateOtp(4);
    const orderNumber = generateOrderNumber();

    const createdOrder = await withOptionalTransaction(async (session) => {
      // Reserve stock atomically first (throws 409 on race condition / last unit)
      await reserveInventoryItems({
        storeId: String(resolved.store._id),
        userId,
        items: cartSummary.items.map((i) => ({
          productId: i.productId,
          variantSku: i.variantSku,
          quantity: i.quantity,
        })),
        session,
      });

      const isCod = paymentMethod === 'COD';
      const isWallet = paymentMethod === 'WALLET';

      if (isWallet) {
        const debited = await Wallet.findOneAndUpdate(
          { userId, balancePaise: { $gte: grandTotalPaise } },
          { $inc: { balancePaise: -grandTotalPaise } },
          { new: true, session }
        );
        if (!debited) {
          throw new AppError('Insufficient GrocDash Wallet balance', 400);
        }
        await WalletTransaction.create(
          [
            {
              walletId: debited._id,
              userId,
              type: 'DEBIT',
              category: 'ORDER_PAYMENT',
              amountPaise: grandTotalPaise,
              balanceAfterPaise: debited.balancePaise,
              referenceId: orderNumber,
              description: `Order payment for ${orderNumber}`,
            },
          ],
          { session }
        );
      }

      const initialStatus: OrderStatus = isCod || isWallet ? 'PAYMENT_CONFIRMED' : 'PAYMENT_PENDING';

      const [orderDoc] = await Order.create(
        [
          {
            orderNumber,
            customerId: userId,
            storeId: resolved.store._id,
            idempotencyKey: idempotencyKey || undefined,
            status: initialStatus,
            paymentStatus: isWallet ? 'CAPTURED' : 'PENDING',
            paymentMethod,
            items: cartSummary.items.map((i) => ({
              productId: i.productId,
              variantSku: i.variantSku,
              name: i.name,
              unitLabel: i.unitLabel,
              image: i.image,
              quantity: i.quantity,
              mrpPaise: i.mrpPaise,
              unitPricePaise: i.unitPricePaise,
              taxPercent: i.taxPercent || 0,
              lineTotalPaise: i.lineTotalPaise,
              picked: false,
              status: 'ACTIVE',
            })),
            address: {
              label: address.label,
              recipientName: address.recipientName,
              phone: address.phone,
              line1: address.line1,
              line2: address.line2,
              landmark: address.landmark,
              city: address.city,
              state: address.state,
              pincode: address.pincode,
              location: address.location,
            },
            pricing: {
              mrpTotalPaise: cartSummary.mrpTotalPaise,
              subtotalPaise: cartSummary.subtotalPaise,
              productDiscountPaise: cartSummary.productDiscountPaise,
              couponDiscountPaise,
              deliveryFeePaise,
              platformFeePaise,
              tipPaise,
              taxPaise: cartSummary.taxPaise,
              grandTotalPaise,
              commissionPaise,
            },
            couponCode: appliedCouponCode,
            deliveryInstructions,
            substitutionPreference,
            scheduledSlot,
            deliveryOtp,
            estimatedDeliveryAt,
            etaMinutes,
            distanceKm: resolved.eta.distanceKm,
            statusHistory: [
              { status: 'CREATED', timestamp: new Date(), note: 'Order placed', actorId: userId as any, actorRole: 'CUSTOMER' },
              {
                status: initialStatus,
                timestamp: new Date(),
                note: isCod ? 'Cash on delivery confirmed' : isWallet ? 'Paid via GrocDash Wallet' : 'Awaiting online payment verification',
                actorId: userId as any,
                actorRole: 'CUSTOMER',
              },
            ],
          },
        ],
        { session }
      );

      // Associate reservations created just above with this order
      // (Re-query active user reservations for these items in this store)
      const { InventoryReservation } = await import('../models/index.js');
      await InventoryReservation.updateMany(
        { storeId: resolved.store._id, userId, status: 'ACTIVE', orderId: { $exists: false } },
        { orderId: orderDoc._id },
        { session }
      );

      if (isCod || isWallet) {
        await commitReservationsForOrder(String(orderDoc._id), session);
        await Store.findByIdAndUpdate(resolved.store._id, { $inc: { currentActiveOrders: 1 } }, { session });
        if (appliedCouponCode) {
          await Coupon.findOneAndUpdate({ code: appliedCouponCode }, { $inc: { usedCount: 1 } }, { session });
        }
        await Cart.findOneAndUpdate({ userId }, { items: [], $unset: { couponCode: '' } }, { session });
      }

      return orderDoc;
    });

    let paymentOrder = null;
    if (createdOrder.status === 'PAYMENT_PENDING') {
      const providerOrder = await createPaymentProviderOrder({
        amountPaise: grandTotalPaise,
        receipt: createdOrder.orderNumber,
      });
      await Payment.create({
        orderId: createdOrder._id,
        customerId: userId,
        method: paymentMethod,
        provider: providerOrder.provider,
        providerOrderId: providerOrder.providerOrderId,
        amountPaise: grandTotalPaise,
        status: 'PENDING',
        signatureVerified: false,
      });
      paymentOrder = {
        ...providerOrder,
        // Only expose demo test signature helper when explicitly running DEMO_MODE without live Razorpay keys
        ...(providerOrder.isDemoMode && env.DEMO_MODE
          ? {
              demoPaymentIdHint: `pay_demo_${Date.now()}`,
            }
          : {}),
      };
    } else {
      await Payment.create({
        orderId: createdOrder._id,
        customerId: userId,
        method: paymentMethod,
        provider: paymentMethod === 'WALLET' ? 'WALLET' : 'COD',
        amountPaise: grandTotalPaise,
        status: paymentMethod === 'WALLET' ? 'CAPTURED' : 'PENDING',
        signatureVerified: paymentMethod === 'WALLET',
      });
      emitToStore(String(resolved.store._id), 'store:new_order', {
        orderId: String(createdOrder._id),
        orderNumber: createdOrder.orderNumber,
        grandTotalPaise,
        itemCount: createdOrder.items.length,
        storeId: String(resolved.store._id),
      });
      await createNotification({
        userId,
        title: `Order ${createdOrder.orderNumber} confirmed!`,
        message: `Assigned to ${resolved.store.name}. Estimated delivery: ${resolved.eta.estimatedMinutesMin}–${resolved.eta.estimatedMinutesMax} mins.`,
        type: 'ORDER',
        link: `/orders/${createdOrder._id}`,
      });
      await enqueueOutboxEvent('ORDER_CONFIRMED', { orderId: String(createdOrder._id), orderNumber: createdOrder.orderNumber });
    }

    res.status(201).json({
      success: true,
      data: {
        order: createdOrder,
        paymentOrder,
        etaBreakdown: resolved.eta,
      },
    });
  })
);

// Helper endpoint for DEMO/TEST mode checkout dialog to get a signed test payload
// Refuses to operate if live Razorpay credentials are configured or DEMO_MODE is false.
router.post(
  '/payments/demo-sign',
  authenticate,
  asyncHandler(async (req, res) => {
    if (!env.DEMO_MODE) {
      throw new AppError('Demo payment signing is disabled in production mode', 403);
    }
    const { razorpayOrderId } = req.body;
    const payment = await Payment.findOne({ providerOrderId: razorpayOrderId, customerId: req.user!.userId }).lean();
    if (!payment || payment.provider !== 'DEMO_GATEWAY') {
      throw new AppError('Demo payment order not found', 404);
    }
    const razorpayPaymentId = `pay_demo_${Date.now()}`;
    const razorpaySignature = computePaymentSignature(razorpayOrderId, razorpayPaymentId);
    res.json({
      success: true,
      data: { razorpayOrderId, razorpayPaymentId, razorpaySignature, mode: 'DEMO_GATEWAY' },
    });
  })
);

// Backend-verified payment confirmation (HMAC SHA-256)
router.post(
  '/payments/verify',
  authenticate,
  validate(verifyPaymentSchema),
  asyncHandler(async (req, res) => {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    const order = await Order.findOne({ _id: orderId, customerId: req.user!.userId });
    if (!order) throw new AppError('Order not found', 404);

    // Idempotency: if already confirmed, return safely
    if (order.paymentStatus === 'CAPTURED' && order.status !== 'PAYMENT_PENDING') {
      return res.json({ success: true, message: 'Payment already verified', data: { order, alreadyProcessed: true } });
    }

    const isValid = verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
    if (!isValid) {
      await Payment.findOneAndUpdate(
        { orderId: order._id, providerOrderId: razorpayOrderId },
        { status: 'FAILED', signatureVerified: false }
      );
      throw new AppError('Payment signature verification failed. Order not marked paid.', 400);
    }

    await withOptionalTransaction(async (session) => {
      await Payment.findOneAndUpdate(
        { orderId: order._id, providerOrderId: razorpayOrderId },
        { status: 'CAPTURED', providerPaymentId: razorpayPaymentId, signatureVerified: true },
        { session }
      );
      order.paymentStatus = 'CAPTURED';
      order.status = 'PAYMENT_CONFIRMED';
      order.statusHistory.push({
        status: 'PAYMENT_CONFIRMED',
        timestamp: new Date(),
        note: `Payment verified (${razorpayPaymentId})`,
        actorId: req.user!.userId as any,
        actorRole: 'CUSTOMER',
      });
      await order.save({ session });
      await commitReservationsForOrder(String(order._id), session);
      await Store.findByIdAndUpdate(order.storeId, { $inc: { currentActiveOrders: 1 } }, { session });
      if (order.couponCode) {
        await Coupon.findOneAndUpdate({ code: order.couponCode }, { $inc: { usedCount: 1 } }, { session });
      }
      await Cart.findOneAndUpdate({ userId: req.user!.userId }, { items: [], $unset: { couponCode: '' } }, { session });
    });

    emitToStore(String(order.storeId), 'store:new_order', {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      grandTotalPaise: order.pricing.grandTotalPaise,
      itemCount: order.items.length,
      storeId: String(order.storeId),
    });
    emitToOrder(String(order._id), 'order:updated', {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: 'PAYMENT_CONFIRMED',
      timestamp: new Date().toISOString(),
    });
    await createNotification({
      userId: String(order.customerId),
      title: `Payment verified for ${order.orderNumber}`,
      message: `Your order of ₹${(order.pricing.grandTotalPaise / 100).toFixed(0)} is confirmed and sent to the store.`,
      type: 'PAYMENT',
      link: `/orders/${order._id}`,
    });

    res.json({ success: true, data: { order } });
  })
);

// Signed payment webhook with duplicate-event idempotency protection
router.post(
  '/payments/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'] as string | undefined;
    const rawBody = (req as any).rawBody || JSON.stringify(req.body);

    if (!verifyWebhookSignature(rawBody, signature)) {
      throw new AppError('Invalid webhook signature', 401);
    }

    const eventId = String(req.headers['x-razorpay-event-id'] || req.body?.eventId || req.body?.id || '');
    if (!eventId) throw new AppError('Missing webhook event ID', 400);

    // Duplicate webhook protection via unique index
    try {
      await WebhookEvent.create({
        eventId,
        provider: 'RAZORPAY',
        eventType: req.body?.event || 'payment.captured',
        payload: req.body,
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        return res.json({ success: true, data: { duplicate: true, message: 'Webhook already processed' } });
      }
      throw err;
    }

    const paymentEntity = req.body?.payload?.payment?.entity || req.body?.payment || {};
    const providerOrderId = paymentEntity.order_id;
    const providerPaymentId = paymentEntity.id;

    if (req.body?.event === 'payment.captured' && providerOrderId) {
      const payment = await Payment.findOne({ providerOrderId });
      if (payment && payment.status !== 'CAPTURED') {
        payment.status = 'CAPTURED';
        payment.providerPaymentId = providerPaymentId;
        payment.signatureVerified = true;
        await payment.save();
        const order = await Order.findById(payment.orderId);
        if (order && order.status === 'PAYMENT_PENDING') {
          order.paymentStatus = 'CAPTURED';
          order.status = 'PAYMENT_CONFIRMED';
          order.statusHistory.push({
            status: 'PAYMENT_CONFIRMED',
            timestamp: new Date(),
            note: `Confirmed via webhook (${eventId})`,
          });
          await order.save();
          await commitReservationsForOrder(String(order._id));
        }
      }
    }

    res.json({ success: true, data: { processed: true, eventId } });
  })
);

// Customer order list
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 15, 50);
    const filter: any = { customerId: req.user!.userId };
    if (req.query.status === 'active') {
      filter.status = { $nin: ['DELIVERED', 'CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'] };
    } else if (req.query.status === 'past') {
      filter.status = { $in: ['DELIVERED', 'CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'] };
    }
    const [orders, total] = await Promise.all([
      Order.find(filter).populate('storeId', 'name address phone').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);
    res.json({
      success: true,
      data: orders.map((o: any) => ({
        ...o,
        storeName: o.storeId?.name,
        storeAddress: o.storeId?.address,
        storeId: String(o.storeId?._id || o.storeId),
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id)
      .populate('storeId', 'name address phone location')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .lean();
    if (!order) throw new AppError('Order not found', 404);

    const role = req.user!.role;
    const isOwner = String(order.customerId) === req.user!.userId;
    const isRider = order.deliveryPartnerId && String((order.deliveryPartnerId as any)._id) === req.user!.userId;
    const isStoreStaff =
      (role === 'STORE_MANAGER' || role === 'STORE_STAFF') && String((order.storeId as any)._id) === req.user!.storeId;
    const isAdmin = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'SUPPORT_AGENT';

    if (!isOwner && !isRider && !isStoreStaff && !isAdmin) {
      throw new AppError('Forbidden: you cannot view this order', 403);
    }

    const delivery = await Delivery.findOne({ orderId: order._id }).lean();
    const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: -1 }).lean();

    res.json({
      success: true,
      data: {
        ...order,
        storeName: (order.storeId as any)?.name,
        storeLocation: (order.storeId as any)?.location,
        deliveryPartner: order.deliveryPartnerId
          ? {
              name: (order.deliveryPartnerId as any).name,
              phone: (order.deliveryPartnerId as any).phone,
              rating: (order.deliveryPartnerId as any).riderProfile?.rating,
              location: (order.deliveryPartnerId as any).riderProfile?.currentLocation,
              vehicleType: (order.deliveryPartnerId as any).riderProfile?.vehicleType,
            }
          : null,
        delivery,
        payments,
      },
    });
  })
);

router.post(
  '/:id/cancel',
  authenticate,
  asyncHandler(async (req, res) => {
    const cancellable: OrderStatus[] = ['CREATED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ACCEPTED'];
    const reason = String(req.body?.reason || 'Cancelled by customer').slice(0, 200);

    // Atomic status transition prevents double-restock / double-refund under concurrent requests!
    const previousOrder = await Order.findOneAndUpdate(
      { _id: req.params.id, customerId: req.user!.userId, status: { $in: cancellable } },
      {
        $set: { status: 'CANCELLED', cancellationReason: reason },
        $push: {
          statusHistory: {
            status: 'CANCELLED',
            timestamp: new Date(),
            note: reason,
            actorId: req.user!.userId as any,
            actorRole: 'CUSTOMER',
          },
        },
      },
      { new: false }
    );
    if (!previousOrder) {
      const exists = await Order.findOne({ _id: req.params.id, customerId: req.user!.userId }).select('status').lean();
      if (!exists) throw new AppError('Order not found', 404);
      throw new AppError(`Order cannot be cancelled after it reaches ${exists.status}`, 409);
    }

    const wasPendingPayment = previousOrder.status === 'PAYMENT_PENDING' || previousOrder.status === 'CREATED';
    if (wasPendingPayment) {
      await releaseReservationsForOrder(String(previousOrder._id), 'RELEASED');
    } else {
      await restockOrderItems(
        String(previousOrder.storeId),
        previousOrder.items.map((i) => ({ productId: String(i.productId), variantSku: i.variantSku, quantity: i.quantity }))
      );
      await Store.findByIdAndUpdate(previousOrder.storeId, { $inc: { currentActiveOrders: -1 } });
    }

    const order = await Order.findById(previousOrder._id);
    if (!order) throw new AppError('Order not found', 404);

    if (order.paymentStatus === 'CAPTURED') {
      order.refundAmountPaise = order.pricing.grandTotalPaise;
      order.paymentStatus = 'REFUND_PENDING';
      await Refund.create({
        orderId: order._id,
        customerId: order.customerId,
        amountPaise: order.pricing.grandTotalPaise,
        reason,
        status: 'PENDING',
      });
      await createNotification({
        userId: String(order.customerId),
        title: `Refund initiated for ${order.orderNumber}`,
        message: `₹${(order.pricing.grandTotalPaise / 100).toFixed(0)} refund request queued.`,
        type: 'REFUND',
        link: `/orders/${order._id}`,
      });
      await order.save();
    }
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: 'CUSTOMER',
      action: 'ORDER_CANCEL',
      entity: 'Order',
      entityId: String(order._id),
      metadata: { reason },
    });
    emitToOrder(String(order._id), 'order:updated', {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: 'CANCELLED',
      note: reason,
      timestamp: new Date().toISOString(),
    });
    res.json({ success: true, data: order });
  })
);

router.post(
  '/:id/reorder',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.user!.userId }).lean();
    if (!order) throw new AppError('Order not found', 404);

    let cart = await Cart.findOne({ userId: req.user!.userId });
    if (!cart) {
      cart = await Cart.create({ userId: req.user!.userId, storeId: order.storeId, items: [] });
    }
    for (const item of order.items) {
      const idx = cart.items.findIndex(
        (ci) => String(ci.productId) === String(item.productId) && ci.variantSku === item.variantSku
      );
      if (idx >= 0) {
        cart.items[idx].quantity = Math.min(50, cart.items[idx].quantity + item.quantity);
      } else {
        cart.items.push({
          productId: item.productId,
          variantSku: item.variantSku,
          quantity: item.quantity,
          savedForLater: false,
          addedAt: new Date(),
        } as any);
      }
    }
    await cart.save();
    const summary = await buildCartSummary(req.user!.userId);
    res.json({ success: true, message: `${order.items.length} items added back to your cart`, data: summary });
  })
);

router.post(
  '/:id/refund-request',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.user!.userId });
    if (!order) throw new AppError('Order not found', 404);
    if (order.paymentStatus !== 'CAPTURED') {
      throw new AppError('No captured payment available to refund', 400);
    }
    const existingPending = await Refund.exists({ orderId: order._id, status: 'PENDING' });
    if (existingPending) {
      throw new AppError('A refund request is already pending for this order.', 409);
    }
    const maxRefundable = Math.max(0, order.pricing.grandTotalPaise - (order.refundAmountPaise || 0));
    if (maxRefundable <= 0) {
      throw new AppError('This order has already been fully refunded.', 409);
    }
    const reason = String(req.body?.reason || 'Customer requested refund').slice(0, 300);
    const requested = req.body?.amountPaise !== undefined ? Number(req.body.amountPaise) : maxRefundable;
    if (!Number.isFinite(requested) || requested <= 0) {
      throw new AppError('Refund amount must be a positive number.', 400);
    }
    const amountPaise = Math.min(maxRefundable, Math.round(requested));

    const refund = await Refund.create({
      orderId: order._id,
      customerId: order.customerId,
      amountPaise,
      reason,
      status: 'PENDING',
    });
    order.status = 'REFUND_PENDING';
    order.statusHistory.push({ status: 'REFUND_PENDING', timestamp: new Date(), note: reason });
    await order.save();
    res.status(201).json({ success: true, data: refund });
  })
);

router.get(
  '/payments/history',
  authenticate,
  asyncHandler(async (req, res) => {
    const payments = await Payment.find({ customerId: req.user!.userId })
      .populate('orderId', 'orderNumber status createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ success: true, data: payments });
  })
);

// Export User reference check helper for rider lookups
export { User };
export default router;

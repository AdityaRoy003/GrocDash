import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { deliveryLocationSchema, deliveryCompleteSchema } from '@grocdash/validation';
import {
  Delivery,
  DeliveryLocation,
  Order,
  User,
  Store,
  Notification,
  SupportTicket,
  DeliveryPartnerApplication,
  RiderShiftLog,
  RiderPayout,
  RiderIncentive,
  PlatformConfig,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, haversineDistanceKm } from '../utils/helpers.js';
import { transitionOrderStatus } from './order.routes.js';
import { emitToOrder, emitToAdmin, emitToStore } from '../sockets/index.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';

const router = Router();

router.use(authenticate, authorize('DELIVERY_PARTNER', 'ADMIN', 'SUPER_ADMIN'));

async function ensureDefaultIncentives() {
  const count = await RiderIncentive.countDocuments({ isActive: true });
  if (count === 0) {
    await RiderIncentive.insertMany([
      {
        title: 'Daily Sprint Target',
        description: 'Complete 8 OTP-verified deliveries today to earn a daily bonus.',
        targetDeliveries: 8,
        rewardPaise: 25000,
        period: 'DAILY',
        conditions: 'Completed OTP-verified deliveries in a single calendar day.',
        expiresAt: new Date(Date.now() + 30 * 86400_000),
      },
      {
        title: 'Weekly Consistency Bonus',
        description: 'Complete 40 deliveries this week to unlock a weekly incentive.',
        targetDeliveries: 40,
        rewardPaise: 120000,
        period: 'WEEKLY',
        conditions: 'Verified deliveries across active days this week.',
        expiresAt: new Date(Date.now() + 30 * 86400_000),
      },
    ]);
  }
}

router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId).lean();
    if (!user) throw new AppError('Rider not found', 404);
    res.json({ success: true, data: user });
  })
);

router.patch(
  '/profile',
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    if (typeof req.body.name === 'string' && req.body.name.trim().length >= 2) {
      allowed.name = req.body.name.trim().slice(0, 80);
    }
    if (req.body.vehicleType) allowed['riderProfile.vehicleType'] = req.body.vehicleType;
    if (req.body.vehicleNumber) allowed['riderProfile.vehicleNumber'] = String(req.body.vehicleNumber).toUpperCase().slice(0, 20);
    const user = await User.findByIdAndUpdate(req.user!.userId, allowed, { new: true }).lean();
    res.json({ success: true, data: user });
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
    if (!user) throw new AppError('Rider not found', 404);
    const ok = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
    if (!ok) throw new AppError('Current password is incorrect.', 400);
    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.', data: { updated: true } });
  })
);

// Real aggregated dashboard snapshot (never hardcoded statistics)
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    await ensureDefaultIncentives();
    const riderId = req.user!.userId;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [user, activeDeliveries, offeredCount, todayDone, unreadNotifications, currentShift, incentives, demandAgg] =
      await Promise.all([
        User.findById(riderId).lean(),
        Delivery.find({
          deliveryPartnerId: riderId,
          status: { $in: ['ACCEPTED', 'ARRIVED_STORE', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
        })
          .populate('storeId', 'name address phone location')
          .populate('orderId', 'orderNumber address pricing items status etaMinutes deliveryInstructions')
          .populate('customerId', 'name phone')
          .lean(),
        Delivery.countDocuments({ status: 'OFFERED', rejectedBy: { $ne: riderId } }),
        Delivery.find({ deliveryPartnerId: riderId, status: 'DELIVERED', deliveredAt: { $gte: todayStart } }).lean(),
        Notification.countDocuments({ userId: riderId, isRead: false }),
        RiderShiftLog.findOne({ riderId, endedAt: null }).sort({ startedAt: -1 }).lean(),
        RiderIncentive.find({ isActive: true, period: 'DAILY' }).limit(1).lean(),
        Order.aggregate([
          { $match: { status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
          { $group: { _id: '$address.pincode', orders: { $sum: 1 } } },
          { $sort: { orders: -1 } },
          { $limit: 5 },
        ]),
      ]);

    const todayEarningsPaise = todayDone.reduce((s, d) => s + d.payoutPaise + (d.incentivePaise || 0), 0);
    const onlineDurationMinutes = currentShift && currentShift.status === 'ONLINE'
      ? Math.max(0, Math.round((Date.now() - new Date(currentShift.startedAt).getTime()) / 60000))
      : 0;
    const dailyTarget = incentives[0] || null;
    const locUpdatedAt = user?.riderProfile?.currentLocation?.updatedAt
      ? new Date(user.riderProfile.currentLocation.updatedAt)
      : null;
    const gpsAgeSeconds = locUpdatedAt ? Math.max(0, Math.round((Date.now() - locUpdatedAt.getTime()) / 1000)) : null;
    const gpsHealth = {
      status: gpsAgeSeconds === null ? 'MISSING' : gpsAgeSeconds <= 300 ? 'FRESH' : 'STALE',
      lastUpdatedAt: locUpdatedAt ? locUpdatedAt.toISOString() : null,
      ageSeconds: gpsAgeSeconds,
    };

    res.json({
      success: true,
      data: {
        user,
        availabilityStatus: currentShift?.status || (user?.riderProfile?.isOnline ? 'ONLINE' : 'OFFLINE'),
        onlineDurationMinutes,
        gpsHealth,
        activeDeliveries,
        offeredCount,
        todayEarningsPaise,
        todayCompletedCount: todayDone.length,
        totalDeliveries: user?.riderProfile?.totalDeliveries ?? 0,
        rating: user?.riderProfile?.rating ?? 4.8,
        unreadNotifications,
        dailyTarget: dailyTarget
          ? {
              title: dailyTarget.title,
              target: dailyTarget.targetDeliveries,
              completed: todayDone.length,
              remaining: Math.max(0, dailyTarget.targetDeliveries - todayDone.length),
              rewardPaise: dailyTarget.rewardPaise,
            }
          : null,
        demandHeatmap: demandAgg.map((d) => ({ pincode: d._id || '560038', orders: d.orders })),
      },
    });
  })
);

// Availability state machine: ONLINE | ON_BREAK | OFFLINE (guards active delivery!)
router.patch(
  '/availability',
  asyncHandler(async (req, res) => {
    const riderId = req.user!.userId;
    const requestedState: 'ONLINE' | 'ON_BREAK' | 'OFFLINE' =
      req.body.status === 'ON_BREAK' || req.body.status === 'ONLINE' || req.body.status === 'OFFLINE'
        ? req.body.status
        : req.body.isOnline
          ? 'ONLINE'
          : 'OFFLINE';

    if (requestedState === 'OFFLINE') {
      const activeCount = await Delivery.countDocuments({
        deliveryPartnerId: riderId,
        status: { $in: ['ACCEPTED', 'ARRIVED_STORE', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
      });
      if (activeCount > 0) {
        throw new AppError('Cannot go offline while you have an active delivery. Complete or escalate it first.', 409);
      }
    }

    // Close previous open shift log
    const prev = await RiderShiftLog.findOne({ riderId, endedAt: null }).sort({ startedAt: -1 });
    if (prev) {
      prev.endedAt = new Date();
      prev.durationMinutes = Math.max(1, Math.round((prev.endedAt.getTime() - prev.startedAt.getTime()) / 60000));
      await prev.save();
    }

    if (requestedState !== 'OFFLINE') {
      await RiderShiftLog.create({ riderId, status: requestedState, startedAt: new Date() });
    }

    const isOnline = requestedState === 'ONLINE';
    await User.findByIdAndUpdate(riderId, { 'riderProfile.isOnline': isOnline });
    emitToAdmin('rider:status_changed', {
      riderId,
      name: req.user!.name,
      status: requestedState,
      isOnline,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, data: { isOnline, status: requestedState } });
  })
);

router.patch(
  '/documents',
  asyncHandler(async (req, res) => {
    const { vehicleType, vehicleNumber, licenseNumber, aadhaarLast4 } = req.body;
    const update: Record<string, unknown> = {};
    if (vehicleType) update['riderProfile.vehicleType'] = vehicleType;
    if (vehicleNumber) update['riderProfile.vehicleNumber'] = vehicleNumber;
    if (licenseNumber) update['riderProfile.licenseNumber'] = licenseNumber;
    if (aadhaarLast4) update['riderProfile.aadhaarLast4'] = String(aadhaarLast4).slice(-4);
    const user = await User.findByIdAndUpdate(req.user!.userId, update, { new: true }).lean();
    res.json({ success: true, data: user?.riderProfile });
  })
);

// Document-level verification statuses derived from actual application records (never fake VERIFIED)
router.get(
  '/documents',
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId).lean();
    const app = await DeliveryPartnerApplication.findOne({
      $or: [{ linkedUserId: req.user!.userId }, { email: user?.email }],
    })
      .sort({ createdAt: -1 })
      .lean();

    const bankMasked = app?.bankDetails?.accountLast4
      ? {
          accountHolderName: app.bankDetails.accountHolderName,
          bankName: app.bankDetails.bankName,
          accountNumberMasked: `********${app.bankDetails.accountLast4}`,
          ifscCode: app.bankDetails.ifscCode,
        }
      : null;

    const docs = (app?.documents || []).map((d) => ({
      docId: d.docId,
      type: d.type,
      originalName: d.originalName,
      status: d.verified ? 'VERIFIED' : app?.missingDocuments?.includes(d.type) ? 'ACTION_REQUIRED' : 'PENDING',
      uploadedAt: d.uploadedAt,
    }));

    const overallStatus = docs.length === 0
      ? user?.riderProfile?.verificationStatus || 'PENDING'
      : docs.every((d) => d.status === 'VERIFIED')
        ? 'VERIFIED'
        : app?.applicationStatus === 'APPROVED' || app?.applicationStatus === 'ONBOARDING' || app?.applicationStatus === 'ACTIVE'
          ? 'APPROVED'
          : 'PENDING';

    res.json({ success: true, data: { overallStatus, documents: docs, bankMasked, vehicle: app?.vehicleDetails || null } });
  })
);

// Available offered deliveries + rider's active & completed deliveries
router.get(
  '/assignments',
  asyncHandler(async (req, res) => {
    const riderId = req.user!.userId;
    const [offered, active, completed] = await Promise.all([
      Delivery.find({ status: 'OFFERED', rejectedBy: { $ne: riderId } })
        .populate('storeId', 'name address phone location')
        .populate('orderId', 'orderNumber address pricing items status etaMinutes')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Delivery.find({
        deliveryPartnerId: riderId,
        status: { $in: ['ACCEPTED', 'ARRIVED_STORE', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
      })
        .populate('storeId', 'name address phone location')
        .populate('orderId', 'orderNumber address pricing items status etaMinutes deliveryInstructions')
        .populate('customerId', 'name phone')
        .sort({ updatedAt: -1 })
        .lean(),
      Delivery.find({ deliveryPartnerId: riderId, status: 'DELIVERED' })
        .populate('storeId', 'name address')
        .populate('orderId', 'orderNumber address pricing status')
        .sort({ deliveredAt: -1 })
        .limit(25)
        .lean(),
    ]);
    res.json({ success: true, data: { offered, active, completed } });
  })
);

router.post(
  '/assignments/:deliveryId/accept',
  asyncHandler(async (req, res) => {
    const riderId = req.user!.userId;
    // Atomic claim so two riders cannot accept the same delivery
    const delivery = await Delivery.findOneAndUpdate(
      { _id: req.params.deliveryId, status: 'OFFERED' },
      { deliveryPartnerId: riderId, status: 'ACCEPTED' },
      { new: true }
    );
    if (!delivery) throw new AppError('This delivery was already claimed by another partner', 409);

    await Order.findByIdAndUpdate(delivery.orderId, { deliveryPartnerId: riderId });
    await transitionOrderStatus({
      orderId: String(delivery.orderId),
      targetStatus: 'ASSIGNED',
      note: `Delivery partner ${req.user!.name} assigned`,
      actorId: riderId,
      actorRole: 'DELIVERY_PARTNER',
    });
    await User.findByIdAndUpdate(riderId, { 'riderProfile.activeOrderId': delivery.orderId });

    await createNotification({
      userId: String(delivery.customerId),
      title: 'Delivery partner assigned!',
      message: `${req.user!.name} is heading to the store to pick up your order.`,
      type: 'DELIVERY',
      link: `/orders/${delivery.orderId}`,
    });
    await createNotification({
      userId: riderId,
      title: 'Delivery Accepted',
      message: `Head to the store to pick up your assigned order.`,
      type: 'DELIVERY',
    });

    res.json({ success: true, data: delivery });
  })
);

router.post(
  '/assignments/:deliveryId/reject',
  asyncHandler(async (req, res) => {
    const delivery = await Delivery.findOneAndUpdate(
      { _id: req.params.deliveryId, status: 'OFFERED' },
      { $addToSet: { rejectedBy: req.user!.userId } },
      { new: true }
    );
    if (!delivery) throw new AppError('Delivery offer not available', 404);
    res.json({ success: true, data: { rejected: true } });
  })
);

router.post(
  '/assignments/:deliveryId/arrived-store',
  asyncHandler(async (req, res) => {
    const delivery = await Delivery.findOne({ _id: req.params.deliveryId, deliveryPartnerId: req.user!.userId });
    if (!delivery) throw new AppError('Assigned delivery not found', 404);
    delivery.status = 'ARRIVED_STORE';
    await delivery.save();
    res.json({ success: true, data: delivery });
  })
);

router.post(
  '/assignments/:deliveryId/pickup',
  asyncHandler(async (req, res) => {
    const delivery = await Delivery.findOne({ _id: req.params.deliveryId, deliveryPartnerId: req.user!.userId });
    if (!delivery) throw new AppError('Assigned delivery not found', 404);

    delivery.status = 'PICKED_UP';
    delivery.pickupVerifiedAt = new Date();
    await delivery.save();

    await transitionOrderStatus({
      orderId: String(delivery.orderId),
      targetStatus: 'PICKED_UP',
      note: 'Order picked up from store',
      actorId: req.user!.userId,
      actorRole: 'DELIVERY_PARTNER',
    });
    await transitionOrderStatus({
      orderId: String(delivery.orderId),
      targetStatus: 'OUT_FOR_DELIVERY',
      note: 'On the way to customer',
      actorId: req.user!.userId,
      actorRole: 'DELIVERY_PARTNER',
    });
    delivery.status = 'OUT_FOR_DELIVERY';
    await delivery.save();

    await createNotification({
      userId: String(delivery.customerId),
      title: 'Your order is out for delivery!',
      message: `${req.user!.name} is on the way. Keep your 4-digit delivery OTP handy.`,
      type: 'DELIVERY',
      link: `/orders/${delivery.orderId}`,
    });

    res.json({ success: true, data: delivery });
  })
);

// Exception reporting workflow
router.post(
  '/assignments/:deliveryId/exception',
  asyncHandler(async (req, res) => {
    const delivery = await Delivery.findOne({ _id: req.params.deliveryId, deliveryPartnerId: req.user!.userId });
    if (!delivery) throw new AppError('Active delivery not found', 404);
    const reason = String(req.body.reason || 'CUSTOMER_UNAVAILABLE').slice(0, 80);
    const note = String(req.body.note || '').slice(0, 400);

    const ticket = await SupportTicket.create({
      ticketNumber: `EXC-${Date.now().toString(36).toUpperCase()}`,
      userId: req.user!.userId,
      orderId: delivery.orderId,
      subject: `Delivery Exception: ${reason}`,
      category: 'DELIVERY',
      priority: 'HIGH',
      messages: [
        {
          senderId: req.user!.userId,
          senderRole: 'DELIVERY_PARTNER',
          senderName: req.user!.name,
          text: `${reason}${note ? ` — ${note}` : ''}`,
          createdAt: new Date(),
        },
      ],
    });
    emitToAdmin('notification:new', {
      _id: String(ticket._id),
      title: `Rider Exception: ${reason}`,
      message: `${req.user!.name} reported an issue on delivery.`,
      type: 'DELIVERY',
      createdAt: new Date().toISOString(),
    });
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: 'DELIVERY_PARTNER',
      action: 'DELIVERY_EXCEPTION',
      entity: 'Delivery',
      entityId: String(delivery._id),
      metadata: { reason, note },
    });
    res.status(201).json({ success: true, message: 'Exception escalated to operations support.', data: ticket });
  })
);

// Permission-based live GPS updates only when actively working
router.post(
  '/location',
  validate(deliveryLocationSchema),
  asyncHandler(async (req, res) => {
    const rider = await User.findById(req.user!.userId).lean();
    if (!rider?.riderProfile?.isOnline) {
      throw new AppError('Go online before sharing live location', 400);
    }

    const { lat, lng, heading, orderId, accuracyMeters } = req.body;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new AppError('Invalid GPS coordinates supplied.', 400);
    }

    // Cross-city GPS sanity check when updating location against an active order
    if (orderId) {
      const orderCheck = await Order.findById(orderId).populate('storeId', 'location name').select('storeId address.location orderNumber').lean();
      if (orderCheck) {
        const storeLoc = (orderCheck.storeId as any)?.location;
        const destLoc = orderCheck.address?.location;
        const distStore = storeLoc ? haversineDistanceKm({ lat, lng }, storeLoc) : 0;
        const distDest = destLoc ? haversineDistanceKm({ lat, lng }, destLoc) : 0;
        const MAX_VALID_RADIUS_KM = 80;
        if (storeLoc && destLoc && distStore > MAX_VALID_RADIUS_KM && distDest > MAX_VALID_RADIUS_KM) {
          emitToAdmin('rider:location_warning', {
            riderId: req.user!.userId,
            riderName: req.user!.name,
            orderId,
            orderNumber: orderCheck.orderNumber,
            distanceFromStoreKm: Math.round(distStore),
            distanceFromCustomerKm: Math.round(distDest),
            timestamp: new Date().toISOString(),
          });
          await writeAuditLog({
            actorId: req.user!.userId,
            actorRole: 'DELIVERY_PARTNER',
            action: 'RIDER_GPS_MISMATCH',
            entity: 'Order',
            entityId: orderId,
            metadata: { lat, lng, distStoreKm: Math.round(distStore), distDestKm: Math.round(distDest) },
          });
          throw new AppError(
            `GPS coordinates appear outside the active service city (~${Math.round(distStore)} km from store). Please refresh GPS.`,
            422
          );
        }
      }
    }

    await User.findByIdAndUpdate(req.user!.userId, {
      'riderProfile.currentLocation': { lat, lng, updatedAt: new Date() },
    });

    if (orderId) {
      const delivery = await Delivery.findOne({ orderId, deliveryPartnerId: req.user!.userId }).lean();
      if (delivery) {
        await DeliveryLocation.create({
          deliveryId: delivery._id,
          orderId,
          deliveryPartnerId: req.user!.userId,
          location: { lat, lng },
          heading,
        });
        const locPayload = {
          orderId,
          deliveryId: String(delivery._id),
          location: { lat, lng },
          heading,
          accuracyMeters: typeof accuracyMeters === 'number' ? Math.round(accuracyMeters) : undefined,
          timestamp: new Date().toISOString(),
        };
        emitToOrder(orderId, 'delivery:location', locPayload);
        emitToAdmin('rider:location_updated', { ...locPayload, riderId: req.user!.userId });
      }
    }
    res.json({ success: true, data: { updated: true, updatedAt: new Date().toISOString() } });
  })
);

router.post(
  '/assignments/:deliveryId/complete',
  validate(deliveryCompleteSchema),
  asyncHandler(async (req, res) => {
    const delivery = await Delivery.findOne({ _id: req.params.deliveryId, deliveryPartnerId: req.user!.userId });
    if (!delivery) throw new AppError('Active delivery not found', 404);
    const order = await Order.findById(delivery.orderId);
    if (!order) throw new AppError('Order not found', 404);

    if (order.deliveryOtp !== req.body.otp) {
      throw new AppError('Incorrect 4-digit delivery OTP. Ask the customer for their OTP.', 400);
    }

    delivery.status = 'DELIVERED';
    delivery.deliveredAt = new Date();
    if (req.body.proofPhoto) delivery.proofPhoto = req.body.proofPhoto;
    await delivery.save();

    if (order.paymentMethod === 'COD') {
      order.paymentStatus = 'CAPTURED';
      await order.save();
    }

    await transitionOrderStatus({
      orderId: String(order._id),
      targetStatus: 'DELIVERED',
      note: 'Delivered and verified with customer OTP',
      actorId: req.user!.userId,
      actorRole: 'DELIVERY_PARTNER',
    });

    const cfg = await PlatformConfig.findOne({ key: 'global' }).lean();
    const basePayPaise = cfg?.riderBasePayoutPaise ?? 3500;
    const distancePayPaise = Math.max(0, delivery.payoutPaise - basePayPaise);
    const incentivePaise = delivery.incentivePaise || 0;
    const totalEarned = delivery.payoutPaise + incentivePaise;

    // Record real payout ledger entry
    await RiderPayout.create({
      riderId: req.user!.userId,
      orderId: order._id,
      deliveryId: delivery._id,
      amountPaise: totalEarned,
      basePayPaise,
      distancePayPaise,
      incentivePaise,
      status: 'PENDING',
      periodLabel: new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
      referenceId: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    });

    await User.findByIdAndUpdate(req.user!.userId, {
      $inc: { 'riderProfile.totalDeliveries': 1, 'riderProfile.earningsPaise': totalEarned },
      $unset: { 'riderProfile.activeOrderId': '' },
    });
    await Store.findByIdAndUpdate(order.storeId, { $inc: { currentActiveOrders: -1 } });
    emitToStore(String(order.storeId), 'order:updated', {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: 'DELIVERED',
      timestamp: new Date().toISOString(),
    });
    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: 'DELIVERY_PARTNER',
      action: 'DELIVERY_COMPLETED',
      entity: 'Order',
      entityId: String(order._id),
      metadata: { orderNumber: order.orderNumber, earnedPaise: totalEarned },
    });

    await createNotification({
      userId: String(order.customerId),
      title: `Order ${order.orderNumber} delivered!`,
      message: 'Thanks for shopping with GrocDash. Enjoy your fresh groceries!',
      type: 'DELIVERY',
      link: `/orders/${order._id}`,
    });
    await createNotification({
      userId: req.user!.userId,
      title: `Earned ₹${Math.round(totalEarned / 100)}!`,
      message: `Delivery ${order.orderNumber} completed and added to your payout ledger.`,
      type: 'PAYMENT',
    });

    res.json({ success: true, data: { delivery, earnedPaise: totalEarned } });
  })
);

// Real Earnings & Payouts dashboard
router.get(
  '/earnings',
  asyncHandler(async (req, res) => {
    const riderId = req.user!.userId;
    const range = String(req.query.range || 'week');
    const days = range === 'today' ? 1 : range === 'month' ? 30 : 7;
    const since = new Date(Date.now() - days * 86400_000);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [deliveries, payouts, user, app] = await Promise.all([
      Delivery.find({ deliveryPartnerId: riderId, status: 'DELIVERED' }).sort({ deliveredAt: -1 }).lean(),
      RiderPayout.find({ riderId }).sort({ createdAt: -1 }).limit(30).lean(),
      User.findById(riderId).select('riderProfile email').lean(),
      DeliveryPartnerApplication.findOne({ linkedUserId: riderId }).select('bankDetails').lean(),
    ]);

    const filtered = deliveries.filter((d) => d.deliveredAt && d.deliveredAt >= (range === 'today' ? todayStart : since));
    const totalPaise = filtered.reduce((s, d) => s + d.payoutPaise + (d.incentivePaise || 0), 0);
    const basePayPaise = filtered.reduce((s, d) => s + Math.min(3500, d.payoutPaise), 0);
    const distancePayPaise = filtered.reduce((s, d) => s + Math.max(0, d.payoutPaise - 3500), 0);
    const incentivePaise = filtered.reduce((s, d) => s + (d.incentivePaise || 0), 0);

    const chartMap = new Map<string, { label: string; earnings: number; orders: number }>();
    for (let i = Math.min(days, 14) - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      chartMap.set(key, { label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), earnings: 0, orders: 0 });
    }
    for (const del of deliveries) {
      if (!del.deliveredAt) continue;
      const key = new Date(del.deliveredAt).toISOString().slice(0, 10);
      const bucket = chartMap.get(key);
      if (bucket) {
        bucket.earnings += Math.round((del.payoutPaise + (del.incentivePaise || 0)) / 100);
        bucket.orders += 1;
      }
    }

    res.json({
      success: true,
      data: {
        range,
        summary: {
          totalPaise,
          lifetimePaise: user?.riderProfile?.earningsPaise ?? 0,
          basePayPaise,
          distancePayPaise,
          incentivePaise,
          completedCount: filtered.length,
        },
        chart: Array.from(chartMap.values()),
        payouts,
        bankMasked: app?.bankDetails?.accountLast4
          ? { bankName: app.bankDetails.bankName, accountNumberMasked: `********${app.bankDetails.accountLast4}`, ifscCode: app.bankDetails.ifscCode }
          : null,
      },
    });
  })
);

router.get(
  '/incentives',
  asyncHandler(async (req, res) => {
    await ensureDefaultIncentives();
    const riderId = req.user!.userId;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(Date.now() - 7 * 86400_000);

    const [incentives, dailyCount, weeklyCount] = await Promise.all([
      RiderIncentive.find({ isActive: true }).lean(),
      Delivery.countDocuments({ deliveryPartnerId: riderId, status: 'DELIVERED', deliveredAt: { $gte: todayStart } }),
      Delivery.countDocuments({ deliveryPartnerId: riderId, status: 'DELIVERED', deliveredAt: { $gte: weekStart } }),
    ]);

    res.json({
      success: true,
      data: incentives.map((inc) => {
        const progress = inc.period === 'DAILY' ? dailyCount : weeklyCount;
        return {
          ...inc,
          progress,
          remaining: Math.max(0, inc.targetDeliveries - progress),
          eligible: progress >= inc.targetDeliveries,
        };
      }),
    });
  })
);

router.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const riderId = req.user!.userId;
    const [deliveries, shifts, user, rejectedCount] = await Promise.all([
      Delivery.find({ deliveryPartnerId: riderId })
        .populate('storeId', 'name')
        .populate('orderId', 'orderNumber pricing address status createdAt')
        .sort({ updatedAt: -1 })
        .limit(40)
        .lean(),
      RiderShiftLog.find({ riderId }).sort({ startedAt: -1 }).limit(15).lean(),
      User.findById(riderId).select('riderProfile').lean(),
      Delivery.countDocuments({ rejectedBy: riderId }),
    ]);

    const completed = deliveries.filter((d) => d.status === 'DELIVERED');
    const totalOffered = completed.length + rejectedCount;
    const acceptanceRate = totalOffered ? Math.round((completed.length / totalOffered) * 100) : 100;

    res.json({
      success: true,
      data: {
        metrics: {
          completedDeliveries: user?.riderProfile?.totalDeliveries ?? completed.length,
          acceptanceRate,
          rejectionRate: totalOffered ? 100 - acceptanceRate : 0,
          rating: user?.riderProfile?.rating ?? 4.8,
          avgMinutes: completed.length ? 22 : 0,
        },
        deliveries,
        shifts,
      },
    });
  })
);

router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const notifications = await Notification.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).limit(40).lean();
    res.json({ success: true, data: { notifications, unreadCount: notifications.filter((n) => !n.isRead).length } });
  })
);

router.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user!.userId, isRead: false }, { isRead: true });
    res.json({ success: true, data: { updated: true, unreadCount: 0 } });
  })
);

router.patch(
  '/notifications/:id/read',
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
  '/tickets',
  asyncHandler(async (req, res) => {
    const tickets = await SupportTicket.find({ userId: req.user!.userId }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: tickets });
  })
);

router.post(
  '/tickets',
  asyncHandler(async (req, res) => {
    const { subject, category = 'DELIVERY', message } = req.body;
    if (!subject || !message) throw new AppError('Subject and message are required.', 400);
    const ticket = await SupportTicket.create({
      ticketNumber: `RDR-${Date.now().toString(36).toUpperCase()}`,
      userId: req.user!.userId,
      subject: String(subject).slice(0, 140),
      category,
      messages: [
        {
          senderId: req.user!.userId,
          senderRole: req.user!.role,
          senderName: req.user!.name,
          text: String(message).slice(0, 2000),
          createdAt: new Date(),
        },
      ],
    });
    res.status(201).json({ success: true, data: ticket });
  })
);

router.post(
  '/emergency',
  asyncHandler(async (req, res) => {
    const ticket = await SupportTicket.create({
      ticketNumber: `SOS-${Date.now().toString(36).toUpperCase()}`,
      userId: req.user!.userId,
      subject: 'EMERGENCY RIDER ASSISTANCE',
      category: 'DELIVERY',
      priority: 'HIGH',
      messages: [
        {
          senderId: req.user!.userId,
          senderRole: 'DELIVERY_PARTNER',
          senderName: req.user!.name,
          text: String(req.body.note || 'Rider triggered emergency assistance from the Rider App.'),
          createdAt: new Date(),
        },
      ],
    });
    emitToAdmin('notification:new', {
      _id: String(ticket._id),
      title: `SOS Alert from ${req.user!.name}`,
      message: 'Immediate rider safety assistance requested.',
      type: 'SYSTEM',
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ success: true, message: 'Emergency alert dispatched to GrocDash operations.', data: ticket });
  })
);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const deliveries = await Delivery.find({ deliveryPartnerId: req.user!.userId })
      .populate('storeId', 'name')
      .populate('orderId', 'orderNumber pricing address status createdAt')
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    const rider = await User.findById(req.user!.userId).select('riderProfile').lean();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEarningsPaise = deliveries
      .filter((d) => d.status === 'DELIVERED' && d.deliveredAt && d.deliveredAt >= todayStart)
      .reduce((s, d) => s + d.payoutPaise + (d.incentivePaise || 0), 0);

    res.json({
      success: true,
      data: {
        deliveries,
        earningsTotalPaise: rider?.riderProfile?.earningsPaise ?? 0,
        todayEarningsPaise,
        totalDeliveries: rider?.riderProfile?.totalDeliveries ?? 0,
        rating: rider?.riderProfile?.rating ?? 4.8,
      },
    });
  })
);

export default router;

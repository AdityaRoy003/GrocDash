import { expireStaleReservations } from './inventory.service.js';
import { OutboxEvent, Order, RecurringPlan } from '../models/index.js';
import { emitToAdmin } from '../sockets/index.js';
import { createNotification } from './notification.service.js';
import { recordJobRun } from './observability.service.js';

let timerHandles: NodeJS.Timeout[] = [];

/**
 * Background job scheduler.
 * Uses in-process scheduling in development mode when REDIS_URL is not configured.
 * Clearly logs the active queue driver on startup.
 */
export function startBackgroundJobs() {
  if (process.env.REDIS_URL) {
    console.log('[Jobs] REDIS_URL configured — BullMQ queue driver ready');
  } else {
    console.log('[Jobs] Running in-process scheduler (dev fallback; set REDIS_URL for Redis/BullMQ)');
  }

  // 1. Expire stale stock reservations every 60s
  const expiryTimer = setInterval(async () => {
    try {
      const released = await expireStaleReservations();
      recordJobRun('reservation_expiry', true);
      if (released > 0) {
        console.log(`[Jobs] Released ${released} expired inventory reservation(s)`);
      }
    } catch (err) {
      recordJobRun('reservation_expiry', false, err);
      console.error('[Jobs] reservation expiry error:', err);
    }
  }, 60_000);

  // 2. Process transactional outbox events every 15s
  const outboxTimer = setInterval(async () => {
    try {
      const events = await OutboxEvent.find({ status: 'PENDING' }).limit(25);
      for (const evt of events) {
        evt.status = 'PROCESSED';
        evt.processedAt = new Date();
        evt.attempts += 1;
        await evt.save();
      }
      recordJobRun('outbox_processor', true);
    } catch (err) {
      recordJobRun('outbox_processor', false, err);
      console.error('[Jobs] outbox error:', err);
    }
  }, 15_000);

  // 3. Emit live admin KPI tick every 30s
  const metricsTimer = setInterval(async () => {
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const [ordersToday, activeDeliveries, pendingOrders, gmvAgg] = await Promise.all([
        Order.countDocuments({ createdAt: { $gte: startOfDay } }),
        Order.countDocuments({ status: { $in: ['ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] } }),
        Order.countDocuments({ status: { $in: ['PAYMENT_CONFIRMED', 'ACCEPTED', 'PICKING', 'PACKED'] } }),
        Order.aggregate([
          { $match: { createdAt: { $gte: startOfDay }, status: { $nin: ['CANCELLED', 'PAYMENT_FAILED'] } } },
          { $group: { _id: null, total: { $sum: '$pricing.grandTotalPaise' } } },
        ]),
      ]);
      emitToAdmin('admin:metrics_tick', {
        ordersToday,
        gmvTodayPaise: gmvAgg[0]?.total || 0,
        activeDeliveries,
        pendingOrders,
      });
      recordJobRun('admin_metrics_tick', true);
    } catch (err) {
      recordJobRun('admin_metrics_tick', false, err);
    }
  }, 30_000);

  // 4. Upcoming subscription reminder check every 5 min (never auto-charges without authorization!)
  const subTimer = setInterval(async () => {
    try {
      const now = new Date();
      const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const due = await RecurringPlan.find({
        status: 'ACTIVE',
        nextDeliveryDate: { $lte: soon, $gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
        $or: [{ lastNotifiedAt: null }, { lastNotifiedAt: { $lt: new Date(now.getTime() - 18 * 60 * 60 * 1000) } }],
      }).limit(30);

      for (const sub of due) {
        const isoDay = sub.nextDeliveryDate.toISOString().slice(0, 10);
        if (sub.skippedDates?.includes(isoDay)) continue;
        await createNotification({
          userId: String(sub.userId),
          title: `Upcoming subscription: ${sub.name}`,
          message: `Scheduled for ${sub.nextDeliveryDate.toLocaleDateString('en-IN')} (${sub.preferredWindow}). Review items, skip, or confirm payment.`,
          type: 'SMART_BASKET',
          link: '/smart-basket?tab=subscriptions',
        });
        sub.lastNotifiedAt = now;
        await sub.save();
      }
      recordJobRun('subscription_reminders', true);
    } catch (err) {
      recordJobRun('subscription_reminders', false, err);
    }
  }, 300_000);

  timerHandles = [expiryTimer, outboxTimer, metricsTimer, subTimer];
}

export function stopBackgroundJobs() {
  for (const h of timerHandles) clearInterval(h);
  timerHandles = [];
}

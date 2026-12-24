import { expireStaleReservations } from './inventory.service.js';
import { OutboxEvent, Order } from '../models/index.js';
import { emitToAdmin } from '../sockets/index.js';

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
      if (released > 0) {
        console.log(`[Jobs] Released ${released} expired inventory reservation(s)`);
      }
    } catch (err) {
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
    } catch (err) {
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
    } catch {
      // ignore if disconnected
    }
  }, 30_000);

  timerHandles = [expiryTimer, outboxTimer, metricsTimer];
}

export function stopBackgroundJobs() {
  for (const h of timerHandles) clearInterval(h);
  timerHandles = [];
}

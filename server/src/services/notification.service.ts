import { Notification, AuditLog, OutboxEvent, type UserRole } from '../models/index.js';
import { emitToUser } from '../sockets/index.js';

export async function createNotification(input: {
  userId: string;
  title: string;
  message: string;
  type: 'ORDER' | 'PAYMENT' | 'DELIVERY' | 'REFUND' | 'LOW_STOCK' | 'PRICE_DROP' | 'SMART_BASKET' | 'PROMO' | 'SYSTEM';
  link?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const doc = await Notification.create(input);
    emitToUser(input.userId, 'notification:new', {
      _id: String(doc._id),
      title: doc.title,
      message: doc.message,
      type: doc.type,
      link: doc.link,
      createdAt: doc.createdAt.toISOString(),
    });
    return doc;
  } catch (err) {
    console.error('[Notify] failed:', err);
    return null;
  }
}

export async function writeAuditLog(input: {
  actorId?: string;
  actorEmail?: string;
  actorRole?: UserRole;
  action: string;
  entity: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await AuditLog.create(input);
  } catch (err) {
    console.error('[Audit] failed:', err);
  }
}

export async function enqueueOutboxEvent(topic: string, payload: Record<string, unknown>) {
  try {
    await OutboxEvent.create({ topic, payload, status: 'PENDING' });
  } catch (err) {
    console.error('[Outbox] failed:', err);
  }
}

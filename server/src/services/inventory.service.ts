import type mongoose from 'mongoose';
import { Inventory, InventoryReservation, Product, PriceAlert, User } from '../models/index.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';
import { emitToStore } from '../sockets/index.js';
import { createNotification } from './notification.service.js';

export interface ReserveItemInput {
  productId: string;
  variantSku: string;
  quantity: number;
}

/**
 * Atomically reserves inventory for each item using conditional findOneAndUpdate.
 * Guarantees zero overselling even under concurrent requests or standalone MongoDB.
 */
export async function reserveInventoryItems(params: {
  storeId: string;
  userId: string;
  items: ReserveItemInput[];
  orderId?: string;
  session?: mongoose.ClientSession;
}) {
  const reserved: Array<{ reservationId: string; item: ReserveItemInput }> = [];
  const expiresAt = new Date(Date.now() + env.STOCK_RESERVATION_MINUTES * 60 * 1000);

  try {
    for (const item of params.items) {
      const updated = await Inventory.findOneAndUpdate(
        {
          storeId: params.storeId,
          productId: item.productId,
          variantSku: item.variantSku,
          isAvailable: true,
          availableQty: { $gte: item.quantity },
        },
        {
          $inc: { availableQty: -item.quantity, reservedQty: item.quantity },
        },
        { new: true, session: params.session }
      );

      if (!updated) {
        const current = await Inventory.findOne({
          storeId: params.storeId,
          productId: item.productId,
          variantSku: item.variantSku,
        })
          .select('availableQty')
          .lean();
        const product = await Product.findById(item.productId).select('name').lean();
        throw new AppError(
          `Insufficient stock for ${product?.name || 'item'} (${item.variantSku}). Available: ${current?.availableQty ?? 0}`,
          409
        );
      }

      const [resDoc] = await InventoryReservation.create(
        [
          {
            storeId: params.storeId,
            productId: item.productId,
            variantSku: item.variantSku,
            orderId: params.orderId,
            userId: params.userId,
            quantity: item.quantity,
            status: 'ACTIVE',
            expiresAt,
          },
        ],
        { session: params.session }
      );

      reserved.push({ reservationId: String(resDoc._id), item });

      if (updated.availableQty <= updated.lowStockThreshold) {
        const prod = await Product.findById(item.productId).select('name').lean();
        emitToStore(params.storeId, 'inventory:low_stock', {
          storeId: params.storeId,
          productId: item.productId,
          productName: prod?.name || 'Product',
          availableQty: updated.availableQty,
        });
      }
    }
    return reserved;
  } catch (err) {
    // Rollback already-reserved items when not inside a replica-set transaction
    if (!params.session && reserved.length > 0) {
      for (const r of reserved) {
        await Inventory.findOneAndUpdate(
          { storeId: params.storeId, productId: r.item.productId, variantSku: r.item.variantSku },
          { $inc: { availableQty: r.item.quantity, reservedQty: -r.item.quantity } }
        );
        await InventoryReservation.findByIdAndUpdate(r.reservationId, { status: 'RELEASED' });
      }
    }
    throw err;
  }
}

export async function commitReservationsForOrder(orderId: string, session?: mongoose.ClientSession) {
  const reservations = await InventoryReservation.find({ orderId, status: 'ACTIVE' }).session(session || null);
  for (const r of reservations) {
    await Inventory.findOneAndUpdate(
      { storeId: r.storeId, productId: r.productId, variantSku: r.variantSku },
      { $inc: { reservedQty: -r.quantity } },
      { session }
    );
    r.status = 'COMMITTED';
    await r.save({ session });
  }
}

export async function releaseReservationsForOrder(
  orderId: string,
  reason: 'RELEASED' | 'EXPIRED' = 'RELEASED',
  session?: mongoose.ClientSession
) {
  const reservations = await InventoryReservation.find({ orderId, status: 'ACTIVE' }).session(session || null);
  for (const r of reservations) {
    await Inventory.findOneAndUpdate(
      { storeId: r.storeId, productId: r.productId, variantSku: r.variantSku },
      { $inc: { availableQty: r.quantity, reservedQty: -r.quantity } },
      { session }
    );
    r.status = reason;
    await r.save({ session });
  }
}

/** Restores stock on order cancellation after commitment. */
export async function restockOrderItems(
  storeId: string,
  items: Array<{ productId: string; variantSku: string; quantity: number }>,
  session?: mongoose.ClientSession
) {
  for (const item of items) {
    await Inventory.findOneAndUpdate(
      { storeId, productId: item.productId, variantSku: item.variantSku },
      { $inc: { availableQty: item.quantity } },
      { session }
    );
  }
}

export async function expireStaleReservations(): Promise<number> {
  const stale = await InventoryReservation.find({
    status: 'ACTIVE',
    expiresAt: { $lt: new Date() },
  }).limit(100);

  let count = 0;
  for (const r of stale) {
    const claimed = await InventoryReservation.findOneAndUpdate(
      { _id: r._id, status: 'ACTIVE' },
      { status: 'EXPIRED' },
      { new: true }
    );
    if (!claimed) continue;
    await Inventory.findOneAndUpdate(
      { storeId: r.storeId, productId: r.productId, variantSku: r.variantSku },
      { $inc: { availableQty: r.quantity, reservedQty: -r.quantity } }
    );
    count += 1;
  }
  return count;
}

export async function triggerPriceDropAlerts(productId: string, newPricePaise: number) {
  const alerts = await PriceAlert.find({
    productId,
    isActive: true,
    isTriggered: false,
    targetPricePaise: { $gte: newPricePaise },
  });
  if (!alerts.length) return;
  const product = await Product.findById(productId).select('name slug').lean();
  for (const alert of alerts) {
    alert.isTriggered = true;
    alert.triggeredAt = new Date();
    await alert.save();
    await createNotification({
      userId: String(alert.userId),
      title: `Price drop alert: ${product?.name || 'Item'}`,
      message: `Great news! ${product?.name} is now ₹${(newPricePaise / 100).toFixed(0)} — at or below your target price.`,
      type: 'PRICE_DROP',
      link: product?.slug ? `/products/${product.slug}` : '/profile',
    });
  }
}

export async function notifyStoreManagersLowStock(storeId: string, productName: string, availableQty: number) {
  const managers = await User.find({
    storeId,
    role: { $in: ['STORE_MANAGER', 'STORE_STAFF'] },
    isActive: true,
  })
    .select('_id')
    .lean();
  for (const m of managers) {
    await createNotification({
      userId: String(m._id),
      title: `Low stock: ${productName}`,
      message: `Only ${availableQty} unit(s) remaining. Please restock soon.`,
      type: 'LOW_STOCK',
      link: '/inventory',
    });
  }
}

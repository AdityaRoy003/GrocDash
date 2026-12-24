import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { verifyAccessToken, type AuthPayload } from '../middleware/auth.js';
import { Order, GroupCartMember } from '../models/index.js';

let ioInstance: SocketIOServer | null = null;

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToStore(storeId: string, event: string, payload: unknown) {
  ioInstance?.to(`store:${storeId}`).emit(event, payload);
}

export function emitToOrder(orderId: string, event: string, payload: unknown) {
  ioInstance?.to(`order:${orderId}`).emit(event, payload);
}

export function emitToGroupCart(groupCartId: string, event: string, payload: unknown) {
  ioInstance?.to(`group:${groupCartId}`).emit(event, payload);
}

export function emitToAdmin(event: string, payload: unknown) {
  ioInstance?.to('admin:live').emit(event, payload);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URLS,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Authenticate every socket handshake via JWT
  io.use((socket: Socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (typeof socket.handshake.headers.authorization === 'string'
          ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
          : undefined);
      if (!token) {
        return next(new Error('Unauthorized: missing token'));
      }
      const user = verifyAccessToken(token);
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Unauthorized: invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as AuthPayload;
    socket.join(`user:${user.userId}`);

    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'SUPPORT_AGENT') {
      socket.join('admin:live');
    }
    if ((user.role === 'STORE_MANAGER' || user.role === 'STORE_STAFF') && user.storeId) {
      socket.join(`store:${user.storeId}`);
    }
    if (user.role === 'DELIVERY_PARTNER') {
      socket.join(`delivery:${user.userId}`);
    }

    socket.on('join:order', async (orderId: string) => {
      if (!orderId || typeof orderId !== 'string') return;
      try {
        const order = await Order.findById(orderId).select('customerId storeId deliveryPartnerId').lean();
        if (!order) return;
        const allowed =
          user.role === 'SUPER_ADMIN' ||
          user.role === 'ADMIN' ||
          user.role === 'SUPPORT_AGENT' ||
          String(order.customerId) === user.userId ||
          String(order.deliveryPartnerId || '') === user.userId ||
          ((user.role === 'STORE_MANAGER' || user.role === 'STORE_STAFF') && String(order.storeId) === user.storeId);
        if (allowed) {
          socket.join(`order:${orderId}`);
        } else {
          socket.emit('error', { message: 'Forbidden: cannot join this order channel' });
        }
      } catch {
        // ignore malformed ID
      }
    });

    socket.on('leave:order', (orderId: string) => {
      if (orderId) socket.leave(`order:${orderId}`);
    });

    socket.on('join:group_cart', async (groupCartId: string) => {
      if (!groupCartId || typeof groupCartId !== 'string') return;
      try {
        const member = await GroupCartMember.findOne({ groupCartId, userId: user.userId }).lean();
        if (member) {
          socket.join(`group:${groupCartId}`);
        } else {
          socket.emit('error', { message: 'Forbidden: not a member of this group cart' });
        }
      } catch {
        // ignore
      }
    });

    socket.on('leave:group_cart', (groupCartId: string) => {
      if (groupCartId) socket.leave(`group:${groupCartId}`);
    });
  });

  ioInstance = io;
  return io;
}

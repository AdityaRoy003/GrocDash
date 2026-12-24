import { createApiClient } from '@grocdash/api-client';
import { io, type Socket } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export const api = createApiClient({
  baseUrl: API_URL,
  storageKeyPrefix: 'grocdash_customer',
  onUnauthorized: () => unauthorizedHandler?.(),
});

export const APP_URLS = {
  store: import.meta.env.VITE_STORE_DASHBOARD_URL || 'http://localhost:5174',
  delivery: import.meta.env.VITE_DELIVERY_APP_URL || 'http://localhost:5175',
  admin: import.meta.env.VITE_ADMIN_DASHBOARD_URL || 'http://localhost:5176',
};

let socketInstance: Socket | null = null;

export function getSocket(): Socket | null {
  const token = api.getToken();
  if (!token) return null;
  if (socketInstance && socketInstance.connected) return socketInstance;
  socketInstance = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
  return socketInstance;
}

export function disconnectSocket() {
  socketInstance?.disconnect();
  socketInstance = null;
}

export const isDemoMode = import.meta.env.VITE_DEMO_MODE !== 'false';

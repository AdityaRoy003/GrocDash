import { createApiClient } from '@grocdash/api-client';
import { io, type Socket } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export const APP_URLS = {
  store: import.meta.env.VITE_STORE_DASHBOARD_URL || 'http://localhost:5174',
  delivery: import.meta.env.VITE_DELIVERY_APP_URL || 'http://localhost:5175',
};

export const api = createApiClient({
  baseUrl: API_URL,
  storageKeyPrefix: 'grocdash_admin',
  onUnauthorized: () => unauthorizedHandler?.(),
});

let socket: Socket | null = null;
export function getSocket() {
  const token = api.getToken();
  if (!token) return null;
  if (socket?.connected) return socket;
  socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
  return socket;
}
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

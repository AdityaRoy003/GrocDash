import type { ApiResponse } from '@grocdash/shared-types';

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field?: string; message: string }>;

  constructor(message: string, status: number, errors?: Array<{ field?: string; message: string }>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  storageKeyPrefix?: string;
  timeoutMs?: number;
  onUnauthorized?: () => void;
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function createApiClient(config: ApiClientConfig) {
  const prefix = config.storageKeyPrefix ?? 'grocdash';
  const accessKey = `${prefix}_access_token`;
  const refreshKey = `${prefix}_refresh_token`;

  const getToken = () => (typeof window !== 'undefined' ? window.localStorage.getItem(accessKey) : null);
  const getRefreshToken = () => (typeof window !== 'undefined' ? window.localStorage.getItem(refreshKey) : null);

  const setTokens = (accessToken?: string | null, refreshToken?: string | null) => {
    if (typeof window === 'undefined') return;
    if (accessToken === null) window.localStorage.removeItem(accessKey);
    else if (accessToken) window.localStorage.setItem(accessKey, accessToken);
    if (refreshToken === null) window.localStorage.removeItem(refreshKey);
    else if (refreshToken) window.localStorage.setItem(refreshKey, refreshToken);
  };

  let refreshingPromise: Promise<boolean> | null = null;

  async function tryRefresh(): Promise<boolean> {
    if (refreshingPromise) return refreshingPromise;
    refreshingPromise = (async () => {
      try {
        const refreshToken = getRefreshToken();
        const res = await fetch(`${config.baseUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(refreshToken ? { refreshToken } : {}),
        });
        if (!res.ok) {
          setTokens(null, null);
          return false;
        }
        const json = (await res.json()) as ApiResponse<{ accessToken: string; refreshToken?: string }>;
        if (json.success && json.data?.accessToken) {
          setTokens(json.data.accessToken, json.data.refreshToken);
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        refreshingPromise = null;
      }
    })();
    return refreshingPromise;
  }

  async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<ApiResponse<T>> {
    const token = getToken();
    const headers: Record<string, string> = {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs ?? 20_000);
    let res: Response;
    try {
      res = await fetch(`${config.baseUrl}${path}`, {
        ...options,
        signal: options.signal ?? controller.signal,
        credentials: 'include',
        headers,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new ApiError('Request timed out. Check your connection and try again.', 408);
      }
      throw new ApiError(err?.message || 'Network error. Please check your connection.', 0);
    } finally {
      clearTimeout(timeoutId);
    }

    if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request<T>(path, options, false);
      }
      config.onUnauthorized?.();
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (!res.ok) {
        throw new ApiError(`Request failed (${res.status})`, res.status);
      }
      return { success: true, data: (await res.text()) as unknown as T };
    }

    const payload = (await res.json()) as ApiResponse<T>;
    if (!res.ok || payload.success === false) {
      throw new ApiError(payload.message || `Request failed (${res.status})`, res.status, payload.errors);
    }
    return payload;
  }

  return {
    baseUrl: config.baseUrl,
    getToken,
    setTokens,
    clearTokens: () => setTokens(null, null),
    get: <T>(path: string) => request<T>(path, { method: 'GET' }),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PUT', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
    patch: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PATCH', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

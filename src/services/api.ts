import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';

// Environment-based API URL:
// - Uses same-origin '/api' automatically on unified full-stack deployments
//   (AI Studio Preview *.run.app, Vercel *.vercel.app, localhost/127.0.0.1, or matching origin)
//   so requests never hit stale external deployments or incur cross-origin CORS preflights.
// - Supports VITE_API_URL only when frontend is hosted separately from the backend.
function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (!configured) return '/api';

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    const isUnifiedHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app');
    if (isUnifiedHost) {
      return '/api';
    }
    try {
      const parsed = new URL(configured, window.location.origin);
      if (parsed.origin === window.location.origin) {
        return '/api';
      }
    } catch {
      return '/api';
    }
  }

  const trimmed = configured.replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

// Access token is strictly kept in JS memory (never localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
  if (!token) {
    clearApiGetCache();
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

// ==========================================
// FAST IN-MEMORY GET CACHE + REQUEST DEDUP
// ==========================================
interface CacheEntry {
  response: AxiosResponse;
  expiresAt: number;
}

const GET_CACHE_TTL_MS = 30_000;
const getCache = new Map<string, CacheEntry>();
const inflightGets = new Map<string, Promise<AxiosResponse>>();

function buildCacheKey(url: string, params?: Record<string, any>): string {
  if (!params || typeof params !== 'object') return url;
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return url;
  return `${url}?${entries.map(([k, v]) => `${k}=${String(v)}`).join('&')}`;
}

function shouldCacheGet(url: string, config?: AxiosRequestConfig): boolean {
  if (url.startsWith('/auth/me') || url.startsWith('/auth/setup-status') || url.startsWith('/search')) {
    return false;
  }
  if (url.includes('fresh=1') || config?.params?.fresh) {
    return false;
  }
  if ((config?.headers as Record<string, any>)?.['X-Bypass-Cache']) {
    return false;
  }
  return true;
}

export function clearApiGetCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) {
      getCache.delete(key);
    }
  }
}

const rawGet = api.get.bind(api);

api.get = (function cachedGet<T = any, R = AxiosResponse<T>, D = any>(
  url: string,
  config?: AxiosRequestConfig<D>
): Promise<R> {
  if (!shouldCacheGet(url, config)) {
    return rawGet<T, R, D>(url, config) as unknown as Promise<R>;
  }

  const key = buildCacheKey(url, config?.params as Record<string, any> | undefined);
  const cached = getCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return Promise.resolve(cached.response as unknown as R);
  }

  const existing = inflightGets.get(key);
  if (existing) {
    return existing as unknown as Promise<R>;
  }

  const req = rawGet<T, AxiosResponse<T>, D>(url, config)
    .then((res) => {
      getCache.set(key, { response: res, expiresAt: Date.now() + GET_CACHE_TTL_MS });
      return res;
    })
    .finally(() => {
      if (inflightGets.get(key) === req) {
        inflightGets.delete(key);
      }
    });

  inflightGets.set(key, req);
  return req as unknown as Promise<R>;
}) as typeof api.get;

export function prefetchApiGet(url: string, params?: Record<string, any>): void {
  if (!inMemoryAccessToken) return;
  const key = buildCacheKey(url, params);
  const cached = getCache.get(key);
  if ((cached && Date.now() < cached.expiresAt) || inflightGets.has(key)) {
    return;
  }
  api.get(url, params ? { params } : undefined).catch(() => {
    // Silent background prefetch
  });
}

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue: Array<{ resolve: (token: string) => void; reject: (err: any) => void }> = [];

function flushQueue(error: any, token: string | null) {
  for (const p of pendingQueue) {
    if (error) p.reject(error);
    else p.resolve(token!);
  }
  pendingQueue = [];
}

api.interceptors.response.use(
  (res) => {
    const method = (res.config.method || 'get').toLowerCase();
    const url = res.config.url || '';
    if (
      method !== 'get' &&
      !url.includes('/ai/assistant') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/login')
    ) {
      clearApiGetCache();
    }
    return res;
  },
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh') &&
      !originalRequest.url?.includes('/auth/setup-status')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (token: string) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(api(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;
      try {
        const res = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true, headers: { 'X-Requested-With': 'XMLHttpRequest' } }
        );
        const newToken = res.data.accessToken;
        setAccessToken(newToken);
        flushQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        setAccessToken(null);
        flushQueue(refreshErr, null);
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export function getApiError(err: any, fallback = 'An unexpected error occurred.'): string {
  const raw = err?.response?.data?.error || err?.message || fallback;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        const innerMsg = parsed?.error?.message || parsed?.message;
        if (typeof innerMsg === 'string' && innerMsg.trim()) {
          return innerMsg.trim();
        }
      } catch {
        // Fall back to raw text if not valid JSON
      }
    }
    return raw;
  }
  if (typeof raw === 'object' && raw !== null && typeof raw.message === 'string') {
    return raw.message;
  }
  return fallback;
}

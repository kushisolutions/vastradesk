export const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || 'http://localhost:4000';

export interface ApiFetchOptions extends RequestInit {
  suppress401Log?: boolean;
  bypassCache?: boolean;
}

const inFlightGetRequests = new Map<string, Promise<any>>();
const GET_RESPONSE_CACHE_TTL_MS = 60_000;
const MAX_GET_CACHE_ENTRIES = 150;
const getResponseCache = new Map<string, { expiresAt: number; data: any }>();

function storeGetCacheEntry(url: string, data: any): void {
  const now = Date.now();
  if (getResponseCache.size >= MAX_GET_CACHE_ENTRIES) {
    for (const [key, entry] of getResponseCache.entries()) {
      if (entry.expiresAt <= now) {
        getResponseCache.delete(key);
      }
    }
    while (getResponseCache.size >= MAX_GET_CACHE_ENTRIES) {
      const oldestKey = getResponseCache.keys().next().value;
      if (oldestKey === undefined) break;
      getResponseCache.delete(oldestKey);
    }
  }
  getResponseCache.delete(url);
  getResponseCache.set(url, {
    expiresAt: now + GET_RESPONSE_CACHE_TTL_MS,
    data,
  });
}

const CACHEABLE_READ_PREFIXES = [
  '/api/v1/store/services-catalog',
  '/api/v1/store/rates',
  '/api/v1/store/catalog-meta',
  '/api/v1/store/catalog-hierarchy',
  '/api/v1/store/settings',
  '/api/v1/store/profile',
  '/api/v1/public/stores',
  '/api/v1/public/pickup/stores',
  '/api/v1/public/pickup/store/',
];

function isCacheableReadPath(path: string): boolean {
  return CACHEABLE_READ_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}?`),
  );
}

export function clearApiCache(): void {
  getResponseCache.clear();
  inFlightGetRequests.clear();
}

export async function apiFetch(path: string, options: ApiFetchOptions = {}) {
  const { suppress401Log, bypassCache, ...fetchOptions } = options;
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const method = String(fetchOptions.method || 'GET').toUpperCase();

  if (bypassCache && method === 'GET') {
    getResponseCache.delete(url);
  }

  // Deduplicate simultaneous identical GET requests (e.g., React StrictMode double-mounts)
  const cacheEligible =
    method === 'GET' &&
    !fetchOptions.signal &&
    !bypassCache &&
    isCacheableReadPath(path);
  if (cacheEligible) {
    const cached = getResponseCache.get(url);
    if (cached) {
      if (cached.expiresAt > Date.now()) {
        return cached.data;
      }
      getResponseCache.delete(url);
    }
  }
  // Always deduplicate simultaneous identical GET requests (e.g., React StrictMode double-mounts),
  // even when bypassCache is true (bypassCache only skips the completed response cache).
  if (method === 'GET' && !fetchOptions.signal) {
    const existing = inFlightGetRequests.get(url);
    if (existing) {
      return existing;
    }
  }

  const execute = async () => {
    const isFormData =
      typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;

    const headers: Record<string, string> = {
      ...(fetchOptions.body && !isFormData
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...((fetchOptions.headers as Record<string, string>) || {}),
    };

    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      cache: cacheEligible ? 'default' : 'no-store',
    });

    const text = await response.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!response.ok) {
      const msg =
        (typeof data === 'object' && data?.message
          ? Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message
          : null) || `Request failed (${response.status})`;
      const err: any = new Error(msg);
      err.status = response.status;
      err.data = data;
      err.silent = Boolean(suppress401Log && response.status === 401);
      throw err;
    }

    if (cacheEligible) {
      storeGetCacheEntry(url, data);
    }
    return data;
  };

  if (method === 'GET' && !fetchOptions.signal) {
    const promise = execute().finally(() => {
      if (inFlightGetRequests.get(url) === promise) {
        inFlightGetRequests.delete(url);
      }
    });
    inFlightGetRequests.set(url, promise);
    return promise;
  }

  if (method !== 'GET') {
    clearApiCache();
    return execute().finally(() => {
      clearApiCache();
    });
  }
  return execute();
}
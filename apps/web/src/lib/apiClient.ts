export const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || 'http://localhost:4000';

export interface ApiFetchOptions extends RequestInit {
  suppress401Log?: boolean;
}

const inFlightGetRequests = new Map<string, Promise<any>>();

export async function apiFetch(path: string, options: ApiFetchOptions = {}) {
  const { suppress401Log, ...fetchOptions } = options;
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const method = String(fetchOptions.method || 'GET').toUpperCase();

  // Deduplicate simultaneous identical GET requests (e.g., React StrictMode double-mounts)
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
      cache: 'no-store',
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

    return data;
  };

  if (method === 'GET' && !fetchOptions.signal) {
    const promise = execute().finally(() => {
      inFlightGetRequests.delete(url);
    });
    inFlightGetRequests.set(url, promise);
    return promise;
  }

  return execute();
}
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function getStoredToken(): string | null {
  return localStorage.getItem('cp_token');
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem('cp_token', token);
  else localStorage.removeItem('cp_token');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Request failed');
  }
  return res.json();
}

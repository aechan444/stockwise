// Small fetch wrapper for the StockWise PHP API.
const BASE = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_KEY = 'stockwise_token';

let token = localStorage.getItem(TOKEN_KEY);
let unauthorizedHandler = null;

export const getToken = () => token;

export function setToken(value) {
  token = value;
  if (value) localStorage.setItem(TOKEN_KEY, value);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Called when the API says the session is no longer valid. */
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the StockWise server. Check that the API is running.", 0);
  }

  if (raw && res.ok) return res;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') unauthorizedHandler?.();
    throw new ApiError(data.error || `Request failed (${res.status}).`, res.status);
  }
  return data;
}

/** Downloads a file from an authenticated endpoint. */
export async function download(path, fallbackName) {
  const res = await api(path, { raw: true });
  const name = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

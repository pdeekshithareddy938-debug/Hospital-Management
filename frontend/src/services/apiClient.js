const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5050/api/v1';

export class ApiClientError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let inMemoryAccessToken = null;
let refreshPromise = null;
let sessionExpiredListener = null;

export function getStoredToken() {
  return inMemoryAccessToken;
}

export function setStoredToken(token) {
  inMemoryAccessToken = token || null;
}

export function clearStoredToken() {
  inMemoryAccessToken = null;
}

export function onSessionExpired(listener) {
  sessionExpiredListener = listener;
  return () => {
    if (sessionExpiredListener === listener) sessionExpiredListener = null;
  };
}

export function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function hasCsrfSessionCookie() {
  return Boolean(readCookie('micro360_csrf'));
}

const SKIP_REFRESH_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/register-patient',
]);

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const csrfToken = readCookie('micro360_csrf');
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
        body: JSON.stringify({}),
      });
    } catch {
      throw new ApiClientError('Unable to reach MICRO360 ERP API server.', 0);
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.data?.accessToken) {
      clearStoredToken();
      throw new ApiClientError(
        payload?.message || `Session expired (${response.status})`,
        response.status,
        payload?.details || null
      );
    }

    setStoredToken(payload.data.accessToken);
    return payload.data;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function apiRequest(endpoint, options = {}, _retry = false) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch {
    throw new ApiClientError('Unable to reach MICRO360 ERP API server.', 0);
  }

  if (response.status === 401 && !_retry && !SKIP_REFRESH_ENDPOINTS.has(endpoint) && token) {
    try {
      await refreshAccessToken();
      return apiRequest(endpoint, options, true);
    } catch (refreshError) {
      if (sessionExpiredListener) {
        sessionExpiredListener(refreshError);
      }
      throw refreshError;
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiClientError(
      payload?.message || `Request failed (${response.status})`,
      response.status,
      payload?.details || null
    );
  }
  return payload;
}

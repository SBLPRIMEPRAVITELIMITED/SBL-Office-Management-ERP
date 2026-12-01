const TOKEN_KEY = 'zippy_auth_token';
const USER_SNAPSHOT_KEY = 'zippy_auth_user_v1';
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 64;
const DEFAULT_TIMEOUT_MS = 15_000;

const apiGetCache = new Map();
const inFlightGets = new Map();
const networkListeners = new Set();
let pendingNetworkCount = 0;

function notifyNetwork(delta) {
  pendingNetworkCount = Math.max(0, pendingNetworkCount + delta);
  networkListeners.forEach((fn) => {
    try {
      fn(pendingNetworkCount);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeNetworkActivity(listener) {
  networkListeners.add(listener);
  listener(pendingNetworkCount);
  return () => networkListeners.delete(listener);
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getCachedUserSnapshot() {
  try {
    const raw = window.sessionStorage.getItem(USER_SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedUserSnapshot(user) {
  try {
    if (user) window.sessionStorage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(user));
    else window.sessionStorage.removeItem(USER_SNAPSHOT_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearApiCache() {
  apiGetCache.clear();
}

export function getCachedApi(path, maxAgeMs = CACHE_TTL_MS) {
  const entry = apiGetCache.get(path);
  if (!entry) return null;
  if (Date.now() - entry.ts > maxAgeMs) {
    apiGetCache.delete(path);
    return null;
  }
  return entry.data;
}

function writeCache(path, data) {
  if (apiGetCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = apiGetCache.keys().next().value;
    if (firstKey !== undefined) apiGetCache.delete(firstKey);
  }
  apiGetCache.set(path, { ts: Date.now(), data });
}

export async function apiFetch(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const isGet = method === 'GET' && !options.skipDedupe;

  if (isGet && inFlightGets.has(path)) {
    return inFlightGets.get(path);
  }

  const run = async () => {
    const isFormData = options.body instanceof FormData;
    const token = getStoredToken();
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };

    const controller = options.signal ? null : new AbortController();
    const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
    const timerId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    notifyNetwork(1);
    try {
      const res = await fetch(`/api/v1${path}`, {
        credentials: 'include',
        ...options,
        signal: options.signal || controller?.signal,
        headers,
        body: isFormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
      }

      if (method === 'GET') {
        if (!options.noCache) writeCache(path, data);
      } else {
        clearApiCache();
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') {
        const timeoutErr = new Error('Request timed out. Please check your connection and try again.');
        timeoutErr.status = 408;
        throw timeoutErr;
      }
      throw err;
    } finally {
      if (timerId) clearTimeout(timerId);
      notifyNetwork(-1);
    }
  };

  if (!isGet) {
    return run();
  }

  const promise = run().finally(() => {
    inFlightGets.delete(path);
  });
  inFlightGets.set(path, promise);
  return promise;
}

export function prefetchApi(path) {
  if (!path || getCachedApi(path, 15_000) || inFlightGets.has(path)) return;
  apiFetch(path).catch(() => {});
}

export function scrollToTopIfNeeded(threshold = 180) {
  if (typeof window !== 'undefined' && window.scrollY > threshold) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

export const formatInr = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

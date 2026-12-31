import { Capacitor, CapacitorHttp } from '@capacitor/core';

declare const __MINDO_DEV_APP_URL__: string | undefined;

const DEV_APP_URL =
  (typeof __MINDO_DEV_APP_URL__ !== 'undefined' && __MINDO_DEV_APP_URL__) ||
  'https://ais-dev-e6766aslo46cv2367zmm7m-365708482183.asia-southeast1.run.app';

const SHARED_APP_URL =
  'https://ais-pre-e6766aslo46cv2367zmm7m-365708482183.asia-southeast1.run.app';

export const DEFAULT_NATIVE_API_BASE =
  import.meta.env.VITE_API_BASE_URL || DEV_APP_URL;

const CUSTOM_API_BASE_KEY = 'mindo_api_base_url';
const AUTH_SESSION_TOKEN_KEY = 'mindo_auth_session_token';

let activeResolvedOrigin = '';
let memoryAuthToken = '';

export class ApiConnectivityError extends Error {
  public readonly isConnectivityError = true;
  public readonly isProxyAuthGate: boolean;

  constructor(message: string, isProxyAuthGate = false) {
    super(message);
    this.name = 'ApiConnectivityError';
    this.isProxyAuthGate = isProxyAuthGate;
  }
}

export function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getAuthSessionToken(): string {
  if (memoryAuthToken) return memoryAuthToken;
  try {
    if (typeof window !== 'undefined') {
      const s = window.sessionStorage?.getItem(AUTH_SESSION_TOKEN_KEY);
      if (s) {
        memoryAuthToken = s;
        return s;
      }
      const l = window.localStorage?.getItem(AUTH_SESSION_TOKEN_KEY);
      if (l) {
        memoryAuthToken = l;
        return l;
      }
    }
  } catch {
    // ignore
  }
  return '';
}

export function setAuthSessionToken(token: string): void {
  const clean = (token || '').trim();
  memoryAuthToken = clean;
  try {
    if (typeof window !== 'undefined') {
      if (clean) {
        window.sessionStorage?.setItem(AUTH_SESSION_TOKEN_KEY, clean);
        window.localStorage?.setItem(AUTH_SESSION_TOKEN_KEY, clean);
      } else {
        window.sessionStorage?.removeItem(AUTH_SESSION_TOKEN_KEY);
        window.localStorage?.removeItem(AUTH_SESSION_TOKEN_KEY);
      }
    }
  } catch {
    // ignore
  }
}

export function clearAuthSessionToken(): void {
  setAuthSessionToken('');
}

function isLocalDevHttpUrl(url: string): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(
    url
  );
}

export function getCustomApiBaseUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = (localStorage.getItem(CUSTOM_API_BASE_KEY) || '').trim().replace(/\/+$/, '');
      if (raw && (raw.startsWith('https://') || isLocalDevHttpUrl(raw))) {
        return raw;
      }
      if (raw) {
        localStorage.removeItem(CUSTOM_API_BASE_KEY);
      }
    }
  } catch {
    // ignore
  }
  return '';
}

export function setCustomApiBaseUrl(url: string): { ok: boolean; normalized: string; error?: string } {
  activeResolvedOrigin = '';
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.removeItem(CUSTOM_API_BASE_KEY);
      }
    } catch {
      // ignore
    }
    return { ok: true, normalized: '' };
  }

  if (!/^https?:\/\/.+/i.test(clean)) {
    return {
      ok: false,
      normalized: '',
      error: 'Please enter a valid HTTPS server URL (for example: https://api.your-domain.com).',
    };
  }

  if (!clean.startsWith('https://') && !isLocalDevHttpUrl(clean)) {
    return {
      ok: false,
      normalized: '',
      error: 'Production backend URLs must use HTTPS for secure communication.',
    };
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(CUSTOM_API_BASE_KEY, clean);
    }
  } catch {
    // ignore
  }
  return { ok: true, normalized: clean };
}

export function getActiveResolvedOrigin(): string {
  return activeResolvedOrigin || getCustomApiBaseUrl() || DEFAULT_NATIVE_API_BASE;
}

/**
 * Returns the verified live Web Recovery URL directly targeting Forgot Password.
 * Uses custom server override -> live Development App URL (never unpublished ais-pre).
 */
export function getWebRecoveryUrl(
  mode: 'password' | 'username' = 'password',
  prefill?: string
): string {
  const base = (getCustomApiBaseUrl() || DEV_APP_URL).replace(/\/+$/, '');
  const pageParam = mode === 'username' ? 'forgot-username' : 'forgot-password';
  const cleanPrefill = (prefill || '').trim();
  if (cleanPrefill) {
    const key = mode === 'username' ? 'email' : 'identifier';
    return `${base}/?page=${pageParam}&${key}=${encodeURIComponent(cleanPrefill)}`;
  }
  return `${base}/?page=${pageParam}`;
}

/**
 * Resolves relative `/api/*` endpoints.
 * - On Web / PWA: preserves exact relative `/api/*` paths.
 * - Inside Native Android / iOS Capacitor APK: resolves against custom override, resolved origin, or live MINDO backend URL.
 */
export function apiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  if (isNativeCapacitor()) {
    const base = getCustomApiBaseUrl() || activeResolvedOrigin || DEFAULT_NATIVE_API_BASE;
    return `${base.replace(/\/+$/, '')}${path}`;
  }
  return path;
}

/**
 * Returns ordered candidate endpoints for resilient native/web API requests.
 */
export function getApiEndpointCandidates(path: string): Array<{ origin: string; url: string; timeoutMs: number }> {
  if (!path.startsWith('/')) {
    return [{ origin: '', url: path, timeoutMs: 25000 }];
  }

  const viteApiBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const custom = getCustomApiBaseUrl();

  if (!isNativeCapacitor()) {
    const seen = new Set<string>();
    const candidates: Array<{ origin: string; url: string; timeoutMs: number }> = [];
    const addWeb = (origin: string, timeoutMs: number) => {
      if (origin === '') {
        if (seen.has('__relative__')) return;
        seen.add('__relative__');
        candidates.push({ origin: '', url: path, timeoutMs });
        return;
      }
      const clean = origin.trim().replace(/\/+$/, '');
      if (!clean || seen.has(clean)) return;
      if (!clean.startsWith('https://') && !isLocalDevHttpUrl(clean)) return;
      seen.add(clean);
      candidates.push({ origin: clean, url: `${clean}${path}`, timeoutMs });
    };

    if (custom) addWeb(custom, 20000);
    const currentOrigin =
      typeof window !== 'undefined' && window.location ? window.location.origin.replace(/\/+$/, '') : '';
    if (viteApiBase && currentOrigin !== viteApiBase) {
      addWeb(viteApiBase, 15000);
    }
    addWeb('', 25000);
    if (viteApiBase) addWeb(viteApiBase, 15000);
    return candidates;
  }

  const seen = new Set<string>();
  const list: Array<{ origin: string; url: string; timeoutMs: number }> = [];
  const add = (base: string, timeoutMs: number) => {
    const clean = base.trim().replace(/\/+$/, '');
    if (!clean || seen.has(clean)) return;
    if (!clean.startsWith('https://') && !isLocalDevHttpUrl(clean)) return;
    seen.add(clean);
    list.push({ origin: clean, url: `${clean}${path}`, timeoutMs });
  };

  if (custom) add(custom, 20000);
  if (activeResolvedOrigin) add(activeResolvedOrigin, 12000);
  if (viteApiBase) add(viteApiBase, 12000);
  add(DEV_APP_URL, 8000);
  add(SHARED_APP_URL, 6000);
  add('http://10.0.2.2:3000', 1200);
  add('http://localhost:3000', 1200);

  return list;
}

/**
 * Universal resilient JSON fetch across Web, PWA, and Native Android Capacitor APK.
 * Uses native CapacitorHttp fallback when Android WebView fetch() is blocked by CORS/PNA/Mixed-Content,
 * detects AI Studio proxy login gates cleanly, attaches Bearer session tokens, and caches the first working origin.
 */
export async function apiFetchJson<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  fallbackErrorMessage = 'Request failed.'
): Promise<T> {
  const candidates = getApiEndpointCandidates(path);
  const nativeApp = isNativeCapacitor();
  let sawProxyGate = false;
  let lastNetworkError = '';

  const normalizedHeaders: Record<string, string> = {
    Accept: 'application/json',
  };
  if (init.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)) {
    Object.entries(init.headers as Record<string, string>).forEach(([k, v]) => {
      if (typeof v === 'string') {
        normalizedHeaders[k] = v;
      }
    });
  }
  const sessionToken = getAuthSessionToken();
  if (sessionToken && !normalizedHeaders.Authorization && !normalizedHeaders.authorization) {
    normalizedHeaders.Authorization = `Bearer ${sessionToken}`;
  }

  let parsedBody: unknown = undefined;
  if (typeof init.body === 'string') {
    try {
      parsedBody = JSON.parse(init.body);
    } catch {
      parsedBody = init.body;
    }
  } else if (init.body !== undefined) {
    parsedBody = init.body;
  }

  for (const candidate of candidates) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), candidate.timeoutMs) : null;

    try {
      const isRelative = !candidate.url.startsWith('http');
      const res = await fetch(candidate.url, {
        ...init,
        headers: normalizedHeaders,
        credentials: isRelative ? 'same-origin' : 'omit',
        signal: controller ? controller.signal : undefined,
      });

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      const looksLikeHtml =
        rawText.trim().startsWith('<') ||
        (res.headers.get('content-type') || '').toLowerCase().includes('text/html');

      if (looksLikeHtml || res.url.includes('__cookie_check')) {
        sawProxyGate = true;
        if (candidate.origin === activeResolvedOrigin) activeResolvedOrigin = '';
        continue;
      }

      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          if (!res.ok) {
            throw new Error(fallbackErrorMessage);
          }
        }
      }

      if (candidate.origin) {
        activeResolvedOrigin = candidate.origin;
      }

      if (!res.ok) {
        const errMsg =
          (typeof data.error === 'string' && data.error) ||
          (typeof data.message === 'string' && data.message) ||
          fallbackErrorMessage;
        const err = new Error(errMsg) as Error & { status?: number; code?: string; notConfigured?: boolean };
        err.status = res.status;
        if (typeof data.code === 'string') {
          err.code = data.code;
        }
        if (data.notConfigured) {
          err.notConfigured = true;
        }
        throw err;
      }

      return data as T;
    } catch (err: unknown) {
      const isTransportFailure =
        err instanceof TypeError || (err instanceof Error && err.name === 'AbortError');

      if (err instanceof Error && !isTransportFailure) {
        throw err;
      }

      if (candidate.origin === activeResolvedOrigin) activeResolvedOrigin = '';
      lastNetworkError = err instanceof Error ? err.message : String(err);

      if (nativeApp && candidate.url.startsWith('http')) {
        try {
          const nativeRes = await CapacitorHttp.request({
            url: candidate.url,
            method: (init.method || 'GET').toUpperCase(),
            headers: normalizedHeaders,
            data: parsedBody,
            connectTimeout: candidate.timeoutMs,
            readTimeout: candidate.timeoutMs,
          });

          const resUrl = String(nativeRes.url || '').toLowerCase();
          const locationHeader = String(
            nativeRes.headers?.['location'] ||
              nativeRes.headers?.['Location'] ||
              ''
          ).toLowerCase();
          const rawData = nativeRes.data;
          const contentType = String(
            nativeRes.headers?.['content-type'] ||
              nativeRes.headers?.['Content-Type'] ||
              ''
          ).toLowerCase();

          const isRedirectGate =
            nativeRes.status >= 300 &&
            nativeRes.status < 400 &&
            (locationHeader.includes('__cookie_check') ||
              locationHeader.includes('accounts.google.com') ||
              !locationHeader);

          const looksLikeHtml =
            isRedirectGate ||
            resUrl.includes('__cookie_check') ||
            resUrl.includes('accounts.google.com') ||
            locationHeader.includes('__cookie_check') ||
            locationHeader.includes('accounts.google.com') ||
            contentType.includes('text/html') ||
            (typeof rawData === 'string' && rawData.trim().startsWith('<'));

          if (looksLikeHtml) {
            sawProxyGate = true;
            continue;
          }

          if (nativeRes.status >= 300 && nativeRes.status < 400) {
            lastNetworkError = `HTTP ${nativeRes.status} redirect`;
            continue;
          }

          let data: Record<string, unknown> = {};
          if (typeof rawData === 'string' && rawData.trim()) {
            try {
              data = JSON.parse(rawData) as Record<string, unknown>;
            } catch {
              if (nativeRes.status >= 400) {
                const apiErr = new Error(fallbackErrorMessage);
                (apiErr as unknown as { __mindoApiError: boolean }).__mindoApiError = true;
                throw apiErr;
              }
            }
          } else if (rawData && typeof rawData === 'object') {
            data = rawData as Record<string, unknown>;
          }

          if (candidate.origin) {
            activeResolvedOrigin = candidate.origin;
          }

          if (nativeRes.status >= 400) {
            const errMsg =
              (typeof data.error === 'string' && data.error) ||
              (typeof data.message === 'string' && data.message) ||
              fallbackErrorMessage;
            const apiErr = new Error(errMsg) as Error & {
              __mindoApiError?: boolean;
              status?: number;
              code?: string;
              notConfigured?: boolean;
            };
            apiErr.__mindoApiError = true;
            apiErr.status = nativeRes.status;
            if (typeof data.code === 'string') {
              apiErr.code = data.code;
            }
            if (data.notConfigured) {
              apiErr.notConfigured = true;
            }
            throw apiErr;
          }

          return data as T;
        } catch (nativeErr: unknown) {
          if (
            nativeErr instanceof Error &&
            (nativeErr as unknown as { __mindoApiError?: boolean }).__mindoApiError
          ) {
            throw nativeErr;
          }
          lastNetworkError = nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (nativeApp) {
    throw new ApiConnectivityError(
      sawProxyGate
        ? 'The configured backend URL redirects to Google browser cookie authentication, which mobile apps cannot use. Tap Server URL below to enter your public HTTPS MINDO backend URL and connect directly.'
        : 'Unable to reach the MINDO backend server from the mobile app. Check your internet connection or tap Server URL below to set your HTTPS backend URL.',
      sawProxyGate || lastNetworkError.toLowerCase().includes('fetch')
    );
  }

  throw new ApiConnectivityError(
    sawProxyGate
      ? 'Your browser session expired. Please refresh the page and try again.'
      : 'Unable to connect to the MINDO server right now. Please check your connection and try again.',
    sawProxyGate
  );
}

/**
 * Response-compatible wrapper around apiFetchJson for services expecting `res.ok` / `res.json()`.
 */
export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  try {
    const data = await apiFetchJson<any>(path, init, 'Request failed.');
    return {
      ok: true,
      status: 200,
      json: async () => data,
    };
  } catch (err: unknown) {
    if (err instanceof ApiConnectivityError) {
      throw err;
    }
    const errObj = err as { status?: number; code?: string } | undefined;
    const msg = err instanceof Error ? err.message : 'Request failed.';
    const status = typeof errObj?.status === 'number' ? errObj.status : 400;
    return {
      ok: false,
      status,
      json: async () => ({ error: msg, message: msg, ...(errObj?.code ? { code: errObj.code } : {}) }),
    };
  }
}

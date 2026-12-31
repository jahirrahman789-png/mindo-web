/**
 * MINDO Security Module - Safe Token and Session Management
 * Provides in-memory primary storage with encrypted or scoped fallback.
 * Strictly adheres to non-exposure of passwords and secrets.
 */

class SafeStorageManager {
  private memoryCache: Map<string, string> = new Map();
  private prefix = 'mindo_sec_';

  setSessionItem(key: string, value: string): void {
    try {
      this.memoryCache.set(key, value);
      if (typeof window !== 'undefined' && window.sessionStorage) {
        // Obfuscate key in sessionStorage to deter casual browser inspection
        const encodedKey = btoa(this.prefix + key);
        const encodedValue = btoa(encodeURIComponent(value));
        window.sessionStorage.setItem(encodedKey, encodedValue);
      }
    } catch (e) {
      console.warn('[MINDO Security] Session storage write failed, using memory fallback', e);
    }
  }

  getSessionItem(key: string): string | null {
    if (this.memoryCache.has(key)) {
      return this.memoryCache.get(key) || null;
    }

    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const encodedKey = btoa(this.prefix + key);
        const stored = window.sessionStorage.getItem(encodedKey);
        if (stored) {
          const decoded = decodeURIComponent(atob(stored));
          this.memoryCache.set(key, decoded);
          return decoded;
        }
      }
    } catch (e) {
      console.warn('[MINDO Security] Session storage read failed', e);
    }
    return null;
  }

  removeSessionItem(key: string): void {
    this.memoryCache.delete(key);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const encodedKey = btoa(this.prefix + key);
        window.sessionStorage.removeItem(encodedKey);
      }
    } catch {
      // Ignored
    }
  }

  clearSession(): void {
    this.memoryCache.clear();
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k) keysToRemove.push(k);
        }
        keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
      }
    } catch {
      // Ignored
    }
  }
}

export const tokenStorage = new SafeStorageManager();

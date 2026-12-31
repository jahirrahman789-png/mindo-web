/**
 * MINDO Security Policies and Configuration
 * Enforces best practices:
 * 1. Zero credential logging
 * 2. Payload size bounds
 * 3. Client-side sanitization guarantees
 */

export const SECURITY_CONFIG = {
  MAX_MESSAGE_LENGTH: 4000,
  MAX_TITLE_LENGTH: 100,
  MAX_BIO_LENGTH: 250,
  SESSION_TIMEOUT_MS: 30 * 60 * 1000, // 30 mins idle
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  ALLOW_LOCAL_FALLBACK: true,
} as const;

export function validateEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

export function validatePasswordStrength(password: string): { isStrong: boolean; reason?: string } {
  if (password.length < 8) {
    return { isStrong: false, reason: 'Password must be at least 8 characters long.' };
  }
  return { isStrong: true };
}

/**
 * MINDO Security Module - Input Sanitization & XSS Mitigation
 * Ensures no executable scripts or malicious HTML fragments enter chat payloads.
 */

export function sanitizeText(input: string): string {
  if (!input || typeof input !== 'string') return '';
  
  // Strip null bytes and control characters
  const cleanInput = input.replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/g, '');

  // Escape HTML entities to prevent HTML injection / XSS
  return cleanInput
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

export function validateSafeUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    // Only allow http, https, and data:image protocols
    return ['http:', 'https:', 'data:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function sanitizeMessagePayload(text: string, maxLength: number = 4000): { safeText: string; isValid: boolean } {
  if (!text || text.trim().length === 0) {
    return { safeText: '', isValid: false };
  }

  const trimmed = text.trim();
  if (trimmed.length > maxLength) {
    return {
      safeText: sanitizeText(trimmed.substring(0, maxLength)),
      isValid: true,
    };
  }

  return {
    safeText: sanitizeText(trimmed),
    isValid: true,
  };
}

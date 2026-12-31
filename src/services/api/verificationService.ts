/**
 * MINDO Verification Service
 * Handles Unique Username checks, Email OTP delivery/verification,
 * and Interactive Voice Phone Call Two-Factor Verification.
 */
import { apiFetch, apiFetchJson, ApiConnectivityError, setAuthSessionToken } from '../../utils/apiBase';

export { ApiConnectivityError };

export interface BackendConnectivityStatus {
  reachable: boolean;
  smtpConfigured?: boolean;
  smtpConnected?: boolean;
  smtpProvider?: string;
  usersCount?: number;
  appUrl?: string | null;
  error?: string;
  isProxyAuthGate?: boolean;
}

const RESERVED_USERNAMES = new Set([
  'ariathorne',
  'elena_r',
  'marcus_v',
  'sophia_lin',
  'devon_design',
  'jahir1223',
  'jahirrahman',
  'jahirrahman9577',
  'admin',
  'mindo',
  'support',
  'security',
]);

const USERNAME_STORAGE_KEY = 'mindo_registered_usernames';
const OTP_STORAGE_KEY = 'mindo_pending_otps';
const CALL_SESSION_STORAGE_KEY = 'mindo_phone_call_sessions';

interface StoredOtp {
  code: string;
  expiresAt: number;
}

interface StoredCallSession {
  callId: string;
  phone: string;
  code: string;
  expiresAt: number;
  answered: boolean;
  completed: boolean;
}

class VerificationService {
  private registeredUsernames: Set<string>;

  constructor() {
    this.registeredUsernames = new Set(RESERVED_USERNAMES);
    this.loadUsernames();
  }

  private loadUsernames(): void {
    try {
      const stored = localStorage.getItem(USERNAME_STORAGE_KEY);
      if (stored) {
        const parsed: string[] = JSON.parse(stored);
        parsed.forEach((u) => this.registeredUsernames.add(u.toLowerCase()));
      }
    } catch {
      // Local storage fallback
    }
  }

  private saveUsernames(): void {
    try {
      localStorage.setItem(
        USERNAME_STORAGE_KEY,
        JSON.stringify(Array.from(this.registeredUsernames))
      );
    } catch {
      // ignore
    }
  }

  /**
   * Check if a username is unique (case-insensitive).
   * Exact requirement: Must block duplicate usernames with:
   * 'Username Already Taken! Please Choose Another Username.'
   */
  async checkUsernameAvailability(username: string): Promise<{ available: boolean; error?: string }> {
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (!clean) {
      return { available: false, error: 'Please choose a username.' };
    }

    if (clean.length < 3) {
      return { available: false, error: 'Username must be at least 3 characters.' };
    }

    if (this.registeredUsernames.has(clean)) {
      return {
        available: false,
        error: 'Username Already Taken! Please Choose Another Username.',
      };
    }

    try {
      const res = await apiFetch('/api/auth/check-username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          available: false,
          error: data.error || data.message || 'Unable to verify username availability with server. Please try again.',
        };
      }
      if (!data.available) {
        return {
          available: false,
          error: data.message || 'Username Already Taken! Please Choose Another Username.',
        };
      }
      return { available: true };
    } catch (err: unknown) {
      return {
        available: false,
        error: err instanceof Error ? err.message : 'Unable to verify username availability right now.',
      };
    }
  }

  registerUsername(username: string): void {
    const clean = username.trim().toLowerCase();
    this.registeredUsernames.add(clean);
    this.saveUsernames();
  }

  /**
   * Generates and dispatches a 6-digit email OTP.
   */
  async sendEmailOtp(email: string): Promise<{ success: boolean; message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    // Generate secure 6-digit OTP
    const code = Math.floor(100000 + Math.random() * 900000).toString();

    // Cache locally
    const otps: Record<string, StoredOtp> = this.getStoredOtps();
    otps[cleanEmail] = {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    };
    try {
      sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(otps));
    } catch {
      // ignore
    }

    // Send via backend
    try {
      const data = await this.fetchApiJson<{ success?: boolean; message?: string }>(
        '/api/auth/send-email-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, code }),
        },
        'Failed to dispatch email verification code'
      );

      return {
        success: true,
        message: data.message || `A 6-digit verification code was sent to ${cleanEmail}.`,
      };
    } catch (err: unknown) {
      console.error('[MINDO Verification] sendEmailOtp failed:', err);
      throw err;
    }
  }

  /**
   * Get Email Service configuration (password masked)
   */
  async getEmailConfig(): Promise<{
    provider: string;
    host: string;
    port: number;
    user: string;
    fromEmail: string;
    hasPassword: boolean;
    isConfigured: boolean;
  }> {
    const res = await apiFetch('/api/email/config');
    if (!res.ok) throw new Error('Could not retrieve email configuration');
    return res.json();
  }

  /**
   * Update and verify Email Service configuration
   */
  async updateEmailConfig(config: Record<string, unknown>): Promise<{ success: boolean; message: string }> {
    const res = await apiFetch('/api/email/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to save email configuration');
    }
    return data;
  }

  /**
   * Send test email to verify delivery to inbox
   */
  async sendTestEmail(email: string): Promise<{ success: boolean; messageId: string }> {
    const res = await apiFetch('/api/email/test-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to send test email');
    }
    return data;
  }

  /**
   * Check connection status of email provider
   */
  async getEmailStatus(): Promise<{ connected: boolean; message: string }> {
    const res = await apiFetch('/api/email/status');
    return res.json();
  }

  /**
   * Verifies email OTP.
   * Exact requirement: Show 'Invalid OTP' if it's wrong.
   */
  async verifyEmailOtp(email: string, enteredCode: string): Promise<boolean> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = enteredCode.trim();

    // Check backend API first
    try {
      const res = await apiFetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, code: cleanCode }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.verified) return true;
      }
    } catch {
      // fallback
    }

    const otps = this.getStoredOtps();
    const record = otps[cleanEmail];

    if (!record || record.code !== cleanCode || Date.now() > record.expiresAt) {
      throw new Error('Invalid OTP');
    }

    // Cleanup verified OTP
    delete otps[cleanEmail];
    try {
      sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(otps));
    } catch {
      // ignore
    }

    return true;
  }

  private getStoredOtps(): Record<string, StoredOtp> {
    try {
      const stored = sessionStorage.getItem(OTP_STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }

  /**
   * Initiates a phone call verification session.
   * Generates a 4-digit voice security code and call ID.
   */
  async initiatePhoneCall(phone: string): Promise<{ callId: string; code: string; phone: string }> {
    const callId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const code = Math.floor(1000 + Math.random() * 9000).toString();

    const session: StoredCallSession = {
      callId,
      phone,
      code,
      expiresAt: Date.now() + 5 * 60 * 1000,
      answered: false,
      completed: false,
    };

    try {
      sessionStorage.setItem(CALL_SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }

    try {
      await apiFetch('/api/auth/initiate-phone-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(session),
      });
    } catch {
      // ignore
    }

    return { callId, code, phone };
  }

  /**
   * Completes phone call verification.
   * Exact requirement: if answered and completed -> success,
   * otherwise show 'Verification Failed.'
   */
  async completePhoneCallVerification(
    callId: string,
    enteredCode: string,
    wasAnswered: boolean
  ): Promise<boolean> {
    if (!wasAnswered) {
      throw new Error('Verification Failed.');
    }

    let storedSession: StoredCallSession | null = null;
    try {
      const raw = sessionStorage.getItem(CALL_SESSION_STORAGE_KEY);
      if (raw) storedSession = JSON.parse(raw);
    } catch {
      // ignore
    }

    if (!storedSession || storedSession.callId !== callId) {
      throw new Error('Verification Failed.');
    }

    if (Date.now() > storedSession.expiresAt) {
      throw new Error('Verification Failed.');
    }

    if (storedSession.code !== enteredCode.trim()) {
      throw new Error('Verification Failed.');
    }

    storedSession.completed = true;
    try {
      sessionStorage.setItem(CALL_SESSION_STORAGE_KEY, JSON.stringify(storedSession));
    } catch {
      // ignore
    }

    return true;
  }

  /**
   * Synthesizes realistic telephone ring audio using Web Audio API (US telephone standards: 440Hz + 480Hz).
   */
  playTelephoneRing(): () => void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return () => {};

      const ctx = new AudioCtx();
      let isStopped = false;

      const playRingBurst = () => {
        if (isStopped || ctx.state === 'closed') return;

        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(480, now);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
        gain.gain.setValueAtTime(0.12, now + 1.8);
        gain.gain.linearRampToValueAtTime(0, now + 2.0);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 2.0);
        osc2.stop(now + 2.0);
      };

      playRingBurst();
      const interval = setInterval(playRingBurst, 4000);

      return () => {
        isStopped = true;
        clearInterval(interval);
        try {
          ctx.close();
        } catch {
          // ignore
        }
      };
    } catch {
      return () => {};
    }
  }

  /**
   * Speaks the two-factor authentication voice message when the call is answered.
   */
  speakVoiceVerification(code: string, onEnd?: () => void): () => void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return () => {};
    }

    window.speechSynthesis.cancel();

    const digits = code.split('').join(', ');
    const text = `Hello. This is MINDO Mindful Security. Your two-factor verification code is: ${digits}. Repeating: ${digits}. Please enter this code into your screen to complete verification.`;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
      if (onEnd) onEnd();
    };

    utterance.onerror = () => {
      if (onEnd) onEnd();
    };

    window.speechSynthesis.speak(utterance);

    return () => {
      window.speechSynthesis.cancel();
    };
  }

  /**
   * Resilient JSON fetch across Web and Native Capacitor APK.
   * Uses native CapacitorHttp as a CORS/Mixed-Content/PNA-free fallback when
   * Android WebView fetch() is blocked, and detects HTML proxy cookie gates cleanly.
   */
  private async fetchApiJson<T = Record<string, unknown>>(
    path: string,
    init: RequestInit,
    fallbackErrorMessage: string
  ): Promise<T> {
    return apiFetchJson<T>(path, init, fallbackErrorMessage);
  }

  /**
   * Non-destructive backend & SMTP connectivity check (sends zero emails).
   */
  async checkBackendConnectivity(): Promise<BackendConnectivityStatus> {
    try {
      const status = await this.fetchApiJson<{
        status: string;
        smtpConfigured?: boolean;
        smtpConnected?: boolean;
      }>('/api/auth/recovery-status', { method: 'GET' }, 'Unable to reach backend recovery status.');
      return {
        reachable: status.status === 'ok',
        smtpConfigured: status.smtpConfigured,
        smtpConnected: status.smtpConnected,
      };
    } catch (err: unknown) {
      return {
        reachable: false,
        error: err instanceof Error ? err.message : 'Unable to reach backend server.',
        isProxyAuthGate: err instanceof ApiConnectivityError ? err.isProxyAuthGate : false,
      };
    }
  }

  /**
   * Request a secure password reset link for username or email
   */
  async requestPasswordReset(identifier: string): Promise<{ success: boolean; message: string; email?: string }> {
    return this.fetchApiJson<{ success: boolean; message: string; email?: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      },
      'Failed to request password reset link.'
    );
  }

  /**
   * Verifies that a password reset token is valid, unused, and within 15-min expiry
   */
  async verifyResetToken(token: string): Promise<{ valid: boolean; email?: string; username?: string; error?: string }> {
    try {
      return await this.fetchApiJson<{ valid: boolean; email?: string; username?: string; error?: string }>(
        `/api/auth/verify-reset-token?token=${encodeURIComponent(token.trim())}`,
        { method: 'GET' },
        'This password reset link is invalid or has expired.'
      );
    } catch (err: unknown) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'This password reset link is invalid or has expired.',
      };
    }
  }

  /**
   * Completes the password reset with a new password
   */
  async completePasswordReset(
    token: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string; email?: string; userId?: string }> {
    return this.fetchApiJson<{ success: boolean; message: string; email?: string; userId?: string }>(
      '/api/auth/reset-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim(),
          newPassword,
        }),
      },
      'Failed to update password.'
    );
  }

  /**
   * Checks whether an email address is already registered
   */
  async checkEmailAvailability(email: string): Promise<{ available: boolean; error?: string }> {
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      return { available: false, error: 'Please enter a valid email address.' };
    }

    try {
      const res = await apiFetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          available: false,
          error: data.error || data.message || 'Unable to verify email availability with server. Please try again.',
        };
      }
      if (!data.available) {
        return {
          available: false,
          error: data.message || 'This email is already registered. Please sign in or use Forgot Password.',
        };
      }
      return { available: true };
    } catch (err: unknown) {
      return {
        available: false,
        error: err instanceof Error ? err.message : 'Unable to verify email availability right now.',
      };
    }
  }

  /**
   * Request username recovery for a registered email
   */
  async recoverUsername(email: string): Promise<{ success: boolean; message: string }> {
    return this.fetchApiJson<{ success: boolean; message: string }>(
      '/api/auth/forgot-username',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      },
      'Failed to request username recovery.'
    );
  }

  /**
   * Register user directly on authoritative backend server and store session token
   */
  async registerUserOnServer(userData: {
    name: string;
    username: string;
    email: string;
    password?: string;
    avatar?: string;
    bio?: string;
    phone?: string;
  }): Promise<{ success: boolean; user?: any; sessionToken?: string; error?: string }> {
    const data = await this.fetchApiJson<{ success: boolean; user?: any; sessionToken?: string; error?: string }>(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      },
      'Registration failed.'
    );
    if (data.sessionToken) {
      setAuthSessionToken(data.sessionToken);
    }
    return data;
  }

  /**
   * Sign in on authoritative backend server and persist Bearer sessionToken
   */
  async loginOnServer(
    identifier: string,
    password: string
  ): Promise<{ success: boolean; user?: any; sessionToken?: string; error?: string }> {
    const data = await this.fetchApiJson<{ success: boolean; user?: any; sessionToken?: string; error?: string }>(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      },
      'Incorrect password. Please verify your credentials and try again.'
    );
    if (data.sessionToken) {
      setAuthSessionToken(data.sessionToken);
    }
    return data;
  }

  /**
   * Change or initialize authenticated user's password securely on the server
   */
  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    return this.fetchApiJson<{ success: boolean; message: string }>(
      '/api/auth/change-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      'Failed to update password.'
    );
  }

  /**
   * Verify credentials directly against the authoritative backend server
   * Eliminates outdated in-memory checks that block login after password reset.
   */
  async verifyCredentialsOnServer(
    identifier: string,
    password: string
  ): Promise<{ valid: boolean; user?: any; error?: string }> {
    try {
      const data = await this.fetchApiJson<{ valid: boolean; user?: any; error?: string }>(
        '/api/auth/verify-credentials',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        },
        'Incorrect password. Please verify your credentials and try again.'
      );
      if (!data.valid) {
        return {
          valid: false,
          error: data.error || 'Incorrect password. Please verify your credentials and try again.',
        };
      }
      return data;
    } catch (err: unknown) {
      if (err instanceof ApiConnectivityError) {
        throw err;
      }
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Authentication verification failed.',
      };
    }
  }

  /**
   * Fetch all registered users from backend to synchronize across Desktop, Mobile, and Tablet
   */
  async getServerUsers(): Promise<any[]> {
    try {
      const res = await apiFetch('/api/auth/users');
      if (res.ok) {
        const data = await res.json();
        return data.users || [];
      }
    } catch {
      // ignore
    }
    return [];
  }
}

export const verificationService = new VerificationService();

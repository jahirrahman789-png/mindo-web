import React, { useState, useEffect } from 'react';
import { Lock, Eye, EyeOff, Check, AlertCircle, ShieldCheck, ArrowRight, RefreshCw, KeyRound } from 'lucide-react';
import { MindoLogo, MindoWordmarkSVG } from '../components/common/MindoLogo';
import { Button } from '../components/common/Button';
import { verificationService, authService } from '../services';
import { isFirebaseConfigured, firebaseAuth } from '../services/firebase/firebaseConfig';

interface ResetPasswordProps {
  token: string;
  onSuccess: () => void;
  onRequestNewLink: () => void;
  onBackToLogin: () => void;
}

export const ResetPassword: React.FC<ResetPasswordProps> = ({
  token,
  onSuccess,
  onRequestNewLink,
  onBackToLogin,
}) => {
  const [isVerifyingToken, setIsVerifyingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountUsername, setAccountUsername] = useState<string | null>(null);
  const [firebaseOob, setFirebaseOob] = useState<string | null>(null);

  // Form states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [manualTokenInput, setManualTokenInput] = useState('');
  const [activeMindoToken, setActiveMindoToken] = useState<string | null>(token || null);
  const [needsManualEntry, setNeedsManualEntry] = useState(false);

  const extractToken = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      if (trimmed.includes('://') || trimmed.includes('reset_token=') || trimmed.includes('token=')) {
        const queryPart = trimmed.includes('?') ? trimmed.split('?')[1].split('#')[0] : trimmed;
        const params = new URLSearchParams(queryPart);
        return (params.get('reset_token') || params.get('token') || trimmed).trim();
      }
    } catch {
      // fallback to trimmed raw value
    }
    return trimmed;
  };

  const verifyMindoToken = async (rawToken: string, isMounted = true) => {
    const cleanTok = extractToken(rawToken);
    if (!cleanTok) {
      if (isMounted) {
        setTokenError('Please paste the password reset token or link from your email.');
      }
      return;
    }
    setIsVerifyingToken(true);
    setTokenError(null);
    try {
      const res = await verificationService.verifyResetToken(cleanTok);
      if (!isMounted) return;
      if (res.valid) {
        setNeedsManualEntry(false);
        setActiveMindoToken(cleanTok);
        setTokenValid(true);
        setAccountEmail(res.email || null);
        setAccountUsername(res.username || null);
      } else {
        setTokenValid(false);
        setTokenError(res.error || 'This password reset link is invalid or has expired.');
      }
    } catch (err: unknown) {
      if (isMounted) {
        setTokenValid(false);
        setTokenError(err instanceof Error ? err.message : 'Could not verify reset token.');
      }
    } finally {
      if (isMounted) {
        setIsVerifyingToken(false);
      }
    }
  };

  // 1. Verify token on mount (supports Firebase oobCode & MINDO token)
  useEffect(() => {
    let isMounted = true;

    const verify = async () => {
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const oobCode = urlParams?.get('oobCode');
      const effectiveToken = token || urlParams?.get('token') || urlParams?.get('reset_token');

      // A. If Firebase Auth oobCode is present in URL
      if (oobCode && isFirebaseConfigured() && firebaseAuth) {
        try {
          const { verifyPasswordResetCode } = await import('firebase/auth');
          const email = await verifyPasswordResetCode(firebaseAuth, oobCode);
          if (isMounted) {
            setTokenValid(true);
            setAccountEmail(email);
            setFirebaseOob(oobCode);
          }
        } catch (fbErr: unknown) {
          if (isMounted) {
            setTokenValid(false);
            setTokenError(fbErr instanceof Error ? fbErr.message : 'Invalid or expired Firebase reset link.');
          }
        } finally {
          if (isMounted) {
            setIsVerifyingToken(false);
          }
        }
        return;
      }

      // B. If no token passed, offer in-app manual reset token/link entry
      if (!effectiveToken) {
        if (isMounted) {
          setIsVerifyingToken(false);
          setTokenValid(false);
          setNeedsManualEntry(true);
          setTokenError(null);
        }
        return;
      }

      await verifyMindoToken(effectiveToken, isMounted);
    };

    verify();

    return () => {
      isMounted = false;
    };
  }, [token]);

  // Password validation helper
  const isPasswordValid = newPassword.length >= 8;
  const passwordsMatch = newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (newPassword.length < 8) {
      setSubmitError('Password reset failed. Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setSubmitError('Password reset failed. Passwords do not match. Please ensure both passwords match.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. If Firebase oobCode is active, update Firebase Authentication directly
      if (firebaseOob && isFirebaseConfigured() && firebaseAuth) {
        const { confirmPasswordReset } = await import('firebase/auth');
        await confirmPasswordReset(firebaseAuth, firebaseOob, newPassword);
      }

      // 2. Complete MINDO token verification and synchronize
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const effectiveToken =
        activeMindoToken || token || urlParams?.get('token') || urlParams?.get('reset_token');

      if (effectiveToken) {
        const res = await verificationService.completePasswordReset(effectiveToken, newPassword);

        // Update in Firebase Authentication directly
        if (res.email) {
          authService.setAccountPassword(res.email, newPassword);
          try {
            await authService.updateFirebasePassword(res.email, newPassword);
          } catch (fbErr) {
            console.warn('[MINDO] Firebase auth password update notice:', fbErr);
          }
        }
        if (accountUsername) {
          authService.setAccountPassword(accountUsername, newPassword);
        }
      }

      setIsCompleted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid or expired reset link.';
      setSubmitError(`Password reset failed. ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-slate-950 dark:bg-black relative overflow-hidden select-none">
      {/* Background Mindful Ambient Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10 flex flex-col gap-6 animate-in fade-in duration-200">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3">
          <MindoLogo size="xl" glow={true} />
          <div className="space-y-1 flex flex-col items-center">
            <MindoWordmarkSVG className="h-7 sm:h-8 w-auto" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Create New Password
            </h1>
            <p className="text-sm font-semibold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-teal-300">
              "Understand Minds, Connect Hearts."
            </p>
          </div>
        </div>

        {/* Content Card */}
        <div className="bg-slate-900/70 dark:bg-zinc-950/70 border border-slate-800/80 backdrop-blur-md rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          {/* STATE 1: VERIFYING TOKEN SPINNER */}
          {isVerifyingToken && (
            <div className="p-8 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-semibold text-white">Verifying security link...</p>
              <p className="text-xs text-slate-400">Validating single-use cryptographic token.</p>
            </div>
          )}

          {/* STATE 2A: IN-APP TOKEN/LINK ENTRY (Android & Browser without query param) */}
          {!isVerifyingToken && !tokenValid && !isCompleted && needsManualEntry && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verifyMindoToken(manualTokenInput, true);
              }}
              className="flex flex-col gap-4 animate-in fade-in duration-150"
            >
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Complete Reset Inside MINDO</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Paste the password reset link or token sent to your email to verify and update your password right inside the app.
                </p>
              </div>

              {tokenError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{tokenError}</span>
                </div>
              )}

              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-xs font-medium text-slate-300">
                  Reset Link or Token <span className="text-cyan-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Paste reset link or token from your inbox"
                  value={manualTokenInput}
                  onChange={(e) => {
                    setManualTokenInput(e.target.value);
                    setTokenError(null);
                  }}
                  required
                  className="w-full h-11 px-3.5 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all"
                />
              </div>

              <div className="w-full flex flex-col gap-2 pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  leftIcon={<KeyRound className="w-4 h-4" />}
                  className="w-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
                >
                  Verify Reset Token
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={onRequestNewLink}
                  className="w-full"
                >
                  Request a New Reset Link
                </Button>

                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="text-xs text-slate-400 hover:text-cyan-300 underline underline-offset-2 py-1"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* STATE 2B: TOKEN INVALID OR EXPIRED */}
          {!isVerifyingToken && !tokenValid && !isCompleted && !needsManualEntry && (
            <div className="flex flex-col items-center text-center gap-4 animate-in fade-in duration-150">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shadow-lg shadow-rose-500/10">
                <AlertCircle className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-white">Password reset failed.</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {tokenError ||
                    'Password reset failed. This link is invalid or has expired. Password reset links expire after 15 minutes and can only be used once for your security.'}
                </p>
              </div>

              <div className="w-full flex flex-col gap-2 pt-3">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setNeedsManualEntry(true)}
                  leftIcon={<KeyRound className="w-4 h-4" />}
                  className="w-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
                >
                  Enter Another Token In-App
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  onClick={onRequestNewLink}
                  className="w-full"
                >
                  Request a New Reset Link
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  onClick={onBackToLogin}
                  className="w-full"
                >
                  Back to Sign In
                </Button>
              </div>
            </div>
          )}

          {/* STATE 3: TOKEN VALID - NEW PASSWORD FORM */}
          {!isVerifyingToken && tokenValid && !isCompleted && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4 animate-in fade-in duration-150">
              {accountEmail && (
                <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-slate-300 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider">Account</span>
                    <span className="font-semibold text-white">{accountEmail}</span>
                  </div>
                  {accountUsername && (
                    <span className="font-mono text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded text-[11px]">
                      @{accountUsername}
                    </span>
                  )}
                </div>
              )}

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center font-medium flex items-center justify-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* New Password */}
              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-xs font-medium text-slate-300">
                  New Password <span className="text-cyan-400">*</span>
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 absolute left-3.5 text-cyan-400 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="w-full h-11 pl-10 pr-10 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 text-slate-500 hover:text-slate-300"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Password */}
              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-xs font-medium text-slate-300">
                  Confirm New Password <span className="text-cyan-400">*</span>
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 absolute left-3.5 text-cyan-400 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full h-11 pl-10 pr-10 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 text-slate-500 hover:text-slate-300"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Password Requirements Guide */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] space-y-1">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <span className={`w-1.5 h-1.5 rounded-full ${isPasswordValid ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                  <span className={isPasswordValid ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                    Minimum 8 characters
                  </span>
                </div>
                {confirmPassword && (
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <span className={`w-1.5 h-1.5 rounded-full ${passwordsMatch ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                    <span className={passwordsMatch ? 'text-emerald-300 font-medium' : 'text-rose-300'}>
                      {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                    </span>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isSubmitting}
                rightIcon={<Check className="w-4 h-4" />}
                className="w-full mt-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30 font-bold"
              >
                Change Password
              </Button>
            </form>
          )}

          {/* STATE 4: PASSWORD RESET SUCCESS CONFIRMATION */}
          {isCompleted && (
            <div className="flex flex-col items-center text-center gap-4 animate-in fade-in duration-200">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-xl shadow-emerald-500/10">
                <ShieldCheck className="w-10 h-10" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  <span>Success</span>
                </div>
                <h3 className="text-lg font-bold text-white">Your MINDO password has been successfully updated.</h3>
                <p className="text-xs text-slate-300 leading-relaxed max-w-sm">
                  Your credentials have been securely updated and synchronized with Firebase Authentication. You can now sign in with your new credentials.
                </p>
              </div>

              <div className="w-full pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={onSuccess}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  className="w-full bg-gradient-to-r from-cyan-600 via-teal-600 to-sky-600 hover:from-cyan-500 hover:to-teal-500 font-bold shadow-lg shadow-cyan-900/30"
                >
                  Sign In with New Password
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <span>MINDO Mindful Security</span>
          <span aria-hidden="true">·</span>
          <span>End-to-End Cryptographic Token</span>
        </div>
      </div>
    </div>
  );
};

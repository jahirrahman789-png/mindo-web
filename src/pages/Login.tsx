import React, { useState, useEffect, useRef } from 'react';
import {
  Heart,
  Sparkles,
  Shield,
  ArrowRight,
  UserCheck,
  Lock,
  PhoneCall,
  PhoneOff,
  Volume2,
  KeyRound,
  AlertCircle,
  RefreshCw,
  Phone,
  ArrowLeft,
  Settings as SettingsIcon,
  Mail,
  Eye,
  EyeOff,
  Server,
  Wifi,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../hooks';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { MindoLogo, MindoWordmarkSVG } from '../components/common/MindoLogo';
import { EmailConfigModal } from '../components/common/EmailConfigModal';
import {
  authService,
  verificationService,
  ApiConnectivityError,
  BackendConnectivityStatus,
} from '../services';
import {
  getCustomApiBaseUrl,
  isNativeCapacitor,
  setCustomApiBaseUrl,
} from '../utils/apiBase';

interface LoginProps {
  onBack?: () => void;
  onForgotPassword?: () => void;
  onForgotUsername?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onBack, onForgotPassword, onForgotUsername }) => {
  const { login, loginWithGoogle, setCurrentPage, isLoading, error } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // OTP Verification State during Login
  const [is2FAChallengeOpen, setIs2FAChallengeOpen] = useState(false);
  const [twoFactorMethod, setTwoFactorMethod] = useState<'email' | 'phone'>('email');
  const [challengeTargetEmail, setChallengeTargetEmail] = useState('');
  const [challengeTargetPhone, setChallengeTargetPhone] = useState('');
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isEmailConfigModalOpen, setIsEmailConfigModalOpen] = useState(false);
  const [connectivityIssue, setConnectivityIssue] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(() => getCustomApiBaseUrl());
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<BackendConnectivityStatus | null>(null);

  // Phone Call 2FA State
  const [callSessionId, setCallSessionId] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<'idle' | 'ringing' | 'connected' | 'completed' | 'failed'>('idle');
  const [phoneSecurityCode, setPhoneSecurityCode] = useState('');
  const [enteredPhoneCode, setEnteredPhoneCode] = useState('');
  const ringCleanupRef = useRef<(() => void) | null>(null);
  const speechCleanupRef = useRef<(() => void) | null>(null);
  const cooldownTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (ringCleanupRef.current) ringCleanupRef.current();
      if (speechCleanupRef.current) speechCleanupRef.current();
      if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
    };
  }, []);

  const startCooldownTimer = (seconds = 60) => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
    }
    setResendCooldown(seconds);
    cooldownTimerRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const attemptLoginSubmit = async () => {
    setLocalError(null);
    setConnectivityIssue(false);

    const cleanIdentifier = identifier.trim().replace(/^@/, '');
    if (!cleanIdentifier) {
      setLocalError('Please enter your email or username.');
      return;
    }

    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    try {
      // 1. Verify credentials first
      const account = await authService.verifyCredentials(cleanIdentifier, password);

      // 2. Check if account uses phone call verification
      if (account.twoFactorEnabled && account.twoFactorMethod === 'phone') {
        setTwoFactorMethod('phone');
        setChallengeTargetPhone(account.phone || '+1 (555) 234-5678');
        setIs2FAChallengeOpen(true);
        startPhoneCallSimulation(account.phone || '+1 (555) 234-5678');
        return;
      }

      // 3. Email OTP verification for existing users logging in
      setTwoFactorMethod('email');
      setChallengeTargetEmail(account.email);
      setIs2FAChallengeOpen(true);
      setEmailOtpCode('');
      startCooldownTimer(60);

      // Send 6-digit OTP to user's real email inbox
      await verificationService.sendEmailOtp(account.email);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Invalid credentials. Please verify your details.';
      const isConnErr =
        err instanceof ApiConnectivityError ||
        errMsg.toLowerCase().includes('unable to reach the mindo backend') ||
        errMsg.toLowerCase().includes('cookie authentication') ||
        errMsg.toLowerCase().includes('failed to fetch');

      if (isConnErr) {
        setConnectivityIssue(true);
      }
      setLocalError(errMsg);
      if (
        !isConnErr &&
        ((err as unknown as { notConfigured?: boolean })?.notConfigured ||
          errMsg.includes('not configured') ||
          errMsg.includes('SMTP'))
      ) {
        setIsEmailConfigModalOpen(true);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await attemptLoginSubmit();
  };

  const handleTestBackendConnection = async () => {
    const saved = setCustomApiBaseUrl(customServerUrl);
    if (!saved.ok) {
      setConnectionStatus({
        reachable: false,
        error: saved.error || 'Production backend URLs must use HTTPS.',
      });
      return;
    }
    setIsTestingConnection(true);
    setConnectionStatus(null);
    try {
      const status = await verificationService.checkBackendConnectivity();
      setConnectionStatus(status);
      if (status.reachable) {
        setConnectivityIssue(false);
        setLocalError(null);
      }
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSaveServerUrlAndRetry = async () => {
    const saved = setCustomApiBaseUrl(customServerUrl);
    if (!saved.ok) {
      setConnectionStatus({
        reachable: false,
        error: saved.error || 'Production backend URLs must use HTTPS.',
      });
      return;
    }
    await attemptLoginSubmit();
  };

  const startPhoneCallSimulation = async (phone: string) => {
    setCallStatus('ringing');
    setEnteredPhoneCode('');
    try {
      const call = await verificationService.initiatePhoneCall(phone);
      setCallSessionId(call.callId);
      setPhoneSecurityCode(call.code);

      // Play real synthesized dual-tone phone ring
      if (ringCleanupRef.current) ringCleanupRef.current();
      ringCleanupRef.current = verificationService.playTelephoneRing();
    } catch {
      setCallStatus('failed');
      setLocalError('Verification Failed.');
    }
  };

  const handleAnswerCall = () => {
    if (ringCleanupRef.current) {
      ringCleanupRef.current();
      ringCleanupRef.current = null;
    }
    setCallStatus('connected');

    // Voice synthesis speaks the code
    if (speechCleanupRef.current) speechCleanupRef.current();
    speechCleanupRef.current = verificationService.speakVoiceVerification(phoneSecurityCode);
  };

  const handleDeclineCall = () => {
    if (ringCleanupRef.current) {
      ringCleanupRef.current();
      ringCleanupRef.current = null;
    }
    if (speechCleanupRef.current) {
      speechCleanupRef.current();
      speechCleanupRef.current = null;
    }
    setCallStatus('failed');
    // Exact requirement: show 'Verification Failed.'
    setLocalError('Verification Failed.');
  };

  const handleVerifyPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!callSessionId) return;

    try {
      // Must have answered and entered the exact code
      await verificationService.completePhoneCallVerification(
        callSessionId,
        enteredPhoneCode,
        callStatus === 'connected'
      );
      setCallStatus('completed');
      if (speechCleanupRef.current) speechCleanupRef.current();

      // Finalize login
      await login({ identifier: identifier.trim(), password });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification Failed.';
      setLocalError(msg === 'Verification Failed.' ? 'Verification Failed.' : msg);
    }
  };

  const handleVerifyEmail2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!emailOtpCode.trim()) {
      setLocalError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      // Exact requirement: show 'Invalid OTP' if code is incorrect
      await verificationService.verifyEmailOtp(challengeTargetEmail, emailOtpCode.trim());
      await login({ identifier: challengeTargetEmail, password });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid OTP';
      setLocalError(msg === 'Invalid OTP' ? 'Invalid OTP' : msg);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (resendCooldown > 0 || isResending || !challengeTargetEmail) return;
    setLocalError(null);
    setIsResending(true);
    try {
      await verificationService.sendEmailOtp(challengeTargetEmail);
      startCooldownTimer(60);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Could not resend OTP code. Please try again.';
      setLocalError(errMsg);
      if ((err as unknown as { notConfigured?: boolean })?.notConfigured || errMsg.includes('not configured') || errMsg.includes('SMTP')) {
        setIsEmailConfigModalOpen(true);
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setLocalError(null);
      await loginWithGoogle();
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Google authentication failed.');
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-slate-950 dark:bg-black relative overflow-hidden select-none">
      {/* Background Mindful Ambient Cyan & Deep Blue Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10 flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3">
          <MindoLogo size="xl" glow={true} />

          <div className="space-y-1.5 mt-1 flex flex-col items-center">
            <MindoWordmarkSVG className="h-8 sm:h-9 w-auto" />
            <p className="text-sm font-semibold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-sky-400">
              "Understand Minds, Connect Hearts."
            </p>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              A mindful, cross-platform space designed to understand minds and connect hearts.
            </p>
          </div>
        </div>

        {/* Login Form Card */}
        <div className="bg-slate-900/80 dark:bg-zinc-950/80 backdrop-blur-xl border border-slate-800/80 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-black/80 flex flex-col gap-5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="self-start -mt-2 -ml-1 py-1 px-2.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/60 flex items-center gap-1.5 text-xs transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Welcome</span>
            </button>
          )}

          <div className="border-b border-slate-800/60 pb-3">
            <h2 className="text-base font-bold text-white">Log In to Existing Account</h2>
            <p className="text-xs text-slate-400 mt-0.5">Enter your unique @username or email and password.</p>
          </div>

          {(error || localError) && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex flex-col gap-2.5">
              <div className="flex items-start justify-center gap-2 text-center">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error || localError}</span>
              </div>

              {connectivityIssue && isNativeCapacitor() && (
                <div className="pt-2 border-t border-rose-500/20 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={attemptLoginSubmit}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 text-cyan-400 ${isLoading ? 'animate-spin' : ''}`} />
                      <span>Retry</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowServerConfig((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold transition-colors"
                    >
                      <Server className="w-3 h-3 text-cyan-400" />
                      <span>{showServerConfig ? 'Hide Server URL' : 'Server URL'}</span>
                    </button>
                  </div>

                  {showServerConfig && (
                    <div className="flex flex-col gap-2 pt-1">
                      <input
                        type="url"
                        value={customServerUrl}
                        onChange={(e) => {
                          setCustomServerUrl(e.target.value);
                          setConnectionStatus(null);
                        }}
                        placeholder="https://your-mindo-server.example.com"
                        className="w-full h-9 px-3 rounded-lg bg-slate-950/90 border border-slate-700 text-[11px] text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleTestBackendConnection}
                          disabled={isTestingConnection || isLoading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-semibold transition-colors"
                        >
                          <Wifi className={`w-3 h-3 text-cyan-400 ${isTestingConnection ? 'animate-pulse' : ''}`} />
                          <span>{isTestingConnection ? 'Testing...' : 'Test Connection'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveServerUrlAndRetry}
                          disabled={isLoading || isTestingConnection}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold transition-colors"
                        >
                          Save & Retry
                        </button>
                      </div>
                      {connectionStatus && !connectionStatus.reachable && (
                        <p className="text-[11px] text-amber-300 leading-relaxed text-left">
                          {connectionStatus.error}
                        </p>
                      )}
                      {connectionStatus?.reachable && (
                        <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Backend connected · Tap Save & Retry to sign in.</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!is2FAChallengeOpen ? (
            /* STANDARD LOGIN FORM (Supports Email OR Username) */
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Input
                label="Email or Username"
                type="text"
                placeholder="e.g. username or user@mindo.app"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setLocalError(null);
                }}
                leftIcon={<UserCheck className="w-4 h-4 text-cyan-400" />}
                required
              />

              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your confidential password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setLocalError(null);
                }}
                leftIcon={<Lock className="w-4 h-4 text-cyan-400" />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1 text-slate-400 hover:text-cyan-400 focus:outline-none transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
                required
              />

              <div className="flex items-center justify-between -mt-1.5 mb-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (onForgotUsername) {
                      onForgotUsername();
                    } else {
                      setCurrentPage('forgot-username');
                    }
                  }}
                  className="font-medium text-slate-400 hover:text-cyan-300 hover:underline transition-colors flex items-center gap-1 py-1"
                >
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Forgot Username?</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onForgotPassword) {
                      onForgotPassword();
                    } else {
                      setCurrentPage('forgot-password');
                    }
                  }}
                  className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline transition-colors flex items-center gap-1.5 py-1 px-1"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Forgot Password?</span>
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full mt-1 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30"
              >
                Sign In to MINDO
              </Button>
            </form>
          ) : twoFactorMethod === 'email' ? (
            /* EMAIL OTP VERIFICATION CHALLENGE */
            <form onSubmit={handleVerifyEmail2FA} className="flex flex-col gap-4">
              <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs text-slate-300 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <Shield className="w-4 h-4" />
                  <span>Email Verification Required</span>
                </div>
                <p>
                  A 6-digit verification code was sent to <strong className="text-white">{challengeTargetEmail}</strong>. Please check your inbox and enter the code below.
                </p>
                <p className="text-[11px] text-slate-400">
                  For your privacy and security, this one-time code is dispatched directly to your inbox and is never displayed inside MINDO.
                </p>
              </div>

              <Input
                label="6-Digit Verification Code"
                type="text"
                maxLength={6}
                placeholder="Enter 6-digit code"
                value={emailOtpCode}
                onChange={(e) => {
                  setEmailOtpCode(e.target.value.replace(/\D/g, ''));
                  setLocalError(null);
                }}
                leftIcon={<KeyRound className="w-4 h-4 text-cyan-400" />}
                required
              />

              <div className="flex flex-col gap-2 text-xs text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Didn't receive the email?</span>
                  <button
                    type="button"
                    onClick={handleResendEmailOtp}
                    disabled={resendCooldown > 0 || isResending}
                    className="text-cyan-400 hover:text-cyan-300 disabled:text-slate-600 font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                    <span>{resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : isResending ? 'Dispatching...' : 'Resend Code'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 text-[11px]">
                  <span className="text-slate-500">Not in inbox or spam?</span>
                  <button
                    type="button"
                    onClick={() => setIsEmailConfigModalOpen(true)}
                    className="text-slate-400 hover:text-cyan-300 flex items-center gap-1 underline underline-offset-2 transition-colors"
                  >
                    <SettingsIcon className="w-3 h-3 text-cyan-400" />
                    <span>Email Delivery Settings</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setIs2FAChallengeOpen(false);
                    setLocalError(null);
                  }}
                  className="flex-1"
                >
                  Back to Sign In
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isVerifyingOtp || isLoading}
                  className="flex-1 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
                >
                  Verify & Log In
                </Button>
              </div>
            </form>
          ) : (
            /* 2FA PHONE CALL VERIFICATION DIALOG */
            <div className="flex flex-col gap-4">
              <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs text-slate-300 space-y-2">
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <Phone className="w-4 h-4" />
                  <span>Two-Factor Phone Call Verification</span>
                </div>
                <p>
                  The MINDO voice hotline is calling <strong className="text-white">{challengeTargetPhone}</strong>. Answer the call to hear your security code.
                </p>
              </div>

              {/* Call Simulation Widget */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col items-center text-center gap-3">
                <div className="relative">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                      callStatus === 'ringing'
                        ? 'bg-amber-500/20 text-amber-400 animate-bounce ring-4 ring-amber-500/30'
                        : callStatus === 'connected'
                        ? 'bg-emerald-500/20 text-emerald-400 ring-4 ring-emerald-500/30'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <PhoneCall className="w-7 h-7" />
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white">MINDO Security Hotline</h4>
                  <p className="text-[11px] text-slate-400">+1 (800) 646-3627 · Calling you now</p>
                  <p className="text-[11px] font-semibold text-cyan-400 mt-1">
                    {callStatus === 'ringing' && 'Incoming Call... (Ringtone active)'}
                    {callStatus === 'connected' && 'Call Connected · Listening to voice code...'}
                    {callStatus === 'failed' && 'Call Disconnected'}
                  </p>
                </div>

                {callStatus === 'ringing' && (
                  <div className="flex items-center gap-3 w-full pt-1">
                    <button
                      type="button"
                      onClick={handleDeclineCall}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PhoneOff className="w-4 h-4" />
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={handleAnswerCall}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all animate-pulse"
                    >
                      <PhoneCall className="w-4 h-4" />
                      Answer Call
                    </button>
                  </div>
                )}

                {callStatus === 'connected' && (
                  <form onSubmit={handleVerifyPhoneCode} className="w-full flex flex-col gap-3 pt-2">
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                        Voice reading code...
                      </span>
                      <span className="font-mono text-emerald-300 text-xs animate-pulse">Listening to voice...</span>
                    </div>

                    <Input
                      label="Enter Code Heard On Call"
                      type="text"
                      maxLength={4}
                      placeholder="e.g. 4829"
                      value={enteredPhoneCode}
                      onChange={(e) => {
                        setEnteredPhoneCode(e.target.value.replace(/\D/g, ''));
                        setLocalError(null);
                      }}
                      required
                    />

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeclineCall}
                        className="py-2 px-3 rounded-xl bg-slate-800 text-slate-300 text-xs"
                      >
                        Hang Up
                      </button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600"
                      >
                        Verify & Complete
                      </Button>
                    </div>
                  </form>
                )}

                {callStatus === 'failed' && (
                  <button
                    type="button"
                    onClick={() => startPhoneCallSimulation(challengeTargetPhone)}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold underline"
                  >
                    Try Call Again
                  </button>
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  handleDeclineCall();
                  setIs2FAChallengeOpen(false);
                }}
                className="w-full"
              >
                Back to Sign In
              </Button>
            </div>
          )}

          {/* Dual Multi-Device Demo Switchers */}
          {!is2FAChallengeOpen && (
            <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2.5 text-center">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-950/60 hover:bg-slate-900 text-xs font-semibold text-slate-200 transition-all flex items-center justify-center gap-2.5"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <p className="text-xs text-slate-400 mt-2">
                Don't have a MINDO account yet?{' '}
                <button
                  type="button"
                  onClick={() => setCurrentPage('signup')}
                  className="text-cyan-400 hover:text-cyan-300 font-semibold underline underline-offset-4"
                >
                  Create New Account
                </button>
              </p>
            </div>
          )}
        </div>

        {/* Trust Indicators */}
        <div className="flex items-center justify-center gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span>Dual Identifier Multi-Device</span>
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span className="flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-rose-400" />
            <span>Connect Hearts</span>
          </span>
        </div>
      </div>

      {/* Real Email Delivery & SMTP Configuration Modal */}
      <EmailConfigModal
        isOpen={isEmailConfigModalOpen}
        onClose={() => setIsEmailConfigModalOpen(false)}
        defaultRecipientEmail={challengeTargetEmail || 'jahirrahman789@gmail.com'}
        onConfigSaved={() => {
          setLocalError(null);
        }}
      />
    </div>
  );
};

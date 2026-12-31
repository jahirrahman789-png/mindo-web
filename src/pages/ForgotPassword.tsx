import React, { useState } from 'react';
import {
  ArrowLeft,
  Mail,
  Send,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  KeyRound,
  UserCheck,
  RefreshCw,
  Server,
  Wifi,
  CheckCircle2
} from 'lucide-react';
import { MindoLogo, MindoWordmarkSVG } from '../components/common/MindoLogo';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authService, verificationService, ApiConnectivityError, BackendConnectivityStatus } from '../services';
import { firebaseAuth, isFirebaseConfigured } from '../services/firebase/firebaseConfig';
import {
  getCustomApiBaseUrl,
  isNativeCapacitor,
  setCustomApiBaseUrl,
} from '../utils/apiBase';

interface ForgotPasswordProps {
  onBackToLogin: () => void;
  initialMode?: 'password' | 'username';
  onEnterResetToken?: () => void;
}

export const ForgotPassword: React.FC<ForgotPasswordProps> = ({
  onBackToLogin,
  initialMode = 'password',
  onEnterResetToken,
}) => {
  const [mode, setMode] = useState<'password' | 'username'>(initialMode);
  const [identifier, setIdentifier] = useState(() => {
    try {
      return typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('identifier') || ''
        : '';
    } catch {
      return '';
    }
  });
  const [emailForUsername, setEmailForUsername] = useState(() => {
    try {
      return typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('email') || ''
        : '';
    } catch {
      return '';
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connectivityIssue, setConnectivityIssue] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(() => getCustomApiBaseUrl());
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<BackendConnectivityStatus | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const runPasswordReset = async () => {
    setErrorMsg(null);
    setConnectivityIssue(false);

    const clean = identifier.trim().replace(/^@/, '');
    if (!clean) {
      setErrorMsg('Please enter your username or registered email address.');
      return;
    }

    setIsLoading(true);
    const localAccount = authService.findAccountByIdentifier(clean);
    const resolvedEmail = localAccount?.email || (clean.includes('@') ? clean.toLowerCase() : null);

    try {
      const res = await verificationService.requestPasswordReset(clean);
      const targetEmail = res?.email || resolvedEmail;
      if (targetEmail && isFirebaseConfigured() && firebaseAuth) {
        try {
          const { sendPasswordResetEmail } = await import('firebase/auth');
          await sendPasswordResetEmail(firebaseAuth, targetEmail);
          console.info('[MINDO Firebase Auth] Password reset email triggered for:', targetEmail);
        } catch (fbErr) {
          console.warn('[MINDO Firebase Auth] Notice on sendPasswordResetEmail:', fbErr);
        }
      }
      setIsSuccess(true);
      setSuccessMsg(res.message);
    } catch (err: unknown) {
      const isConnErr =
        err instanceof ApiConnectivityError ||
        (err instanceof Error && err.message.toLowerCase().includes('failed to fetch'));

      // Fallback directly to Firebase Auth if configured and we resolved a valid email
      if (isConnErr && resolvedEmail && isFirebaseConfigured() && firebaseAuth) {
        try {
          const { sendPasswordResetEmail } = await import('firebase/auth');
          await sendPasswordResetEmail(firebaseAuth, resolvedEmail);
          setIsSuccess(true);
          setSuccessMsg(
            `A password reset link has been dispatched to ${resolvedEmail}. Please check your inbox and spam folder.`
          );
          return;
        } catch (fbErr) {
          console.warn('[MINDO Firebase Auth] Fallback sendPasswordResetEmail failed:', fbErr);
        }
      }

      if (isConnErr) {
        setConnectivityIssue(true);
        setErrorMsg(
          err instanceof ApiConnectivityError
            ? err.message
            : 'Unable to reach the MINDO email server right now. Please check your connection or configure your HTTPS Server URL below.'
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Could not process password reset request.';
        setErrorMsg(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPasswordReset();
  };

  const runUsernameRecovery = async () => {
    setErrorMsg(null);
    setConnectivityIssue(false);

    const clean = emailForUsername.trim();
    if (!clean || !clean.includes('@')) {
      setErrorMsg('Please enter a valid registered email address.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await verificationService.recoverUsername(clean);
      setIsSuccess(true);
      setSuccessMsg(res.message);
    } catch (err: unknown) {
      const isConnErr =
        err instanceof ApiConnectivityError ||
        (err instanceof Error && err.message.toLowerCase().includes('failed to fetch'));

      if (isConnErr) {
        setConnectivityIssue(true);
        setErrorMsg(
          err instanceof ApiConnectivityError
            ? err.message
            : 'Unable to reach the MINDO email server right now. Please check your connection or configure your HTTPS Server URL below.'
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Could not recover username.';
        setErrorMsg(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleUsernameRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runUsernameRecovery();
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
        setErrorMsg(null);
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
    if (mode === 'password') {
      await runPasswordReset();
    } else {
      await runUsernameRecovery();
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
              {mode === 'password' ? 'Forgot Your Password?' : 'Recover Your Username'}
            </h1>
            <p className="text-sm font-semibold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-teal-300">
              "Understand Minds, Connect Hearts."
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {mode === 'password'
                ? "Enter your username or email address and we'll dispatch a secure, time-sensitive reset link directly to your inbox."
                : "Enter your registered email address and we'll dispatch your MINDO username directly to your verified inbox."}
            </p>
          </div>
        </div>

        {/* Content Card */}
        <div className="bg-slate-900/70 dark:bg-zinc-950/70 border border-slate-800/80 backdrop-blur-md rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800/60 pb-3">
            <button
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Login</span>
            </button>

            {/* Mode Switcher Tabs */}
            <div className="flex items-center bg-slate-950/80 border border-slate-800 rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setIsSuccess(false);
                  setErrorMsg(null);
                  setConnectivityIssue(false);
                }}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1 ${
                  mode === 'password'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <KeyRound className="w-3 h-3" />
                <span>Password</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('username');
                  setIsSuccess(false);
                  setErrorMsg(null);
                  setConnectivityIssue(false);
                }}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1 ${
                  mode === 'username'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserCheck className="w-3 h-3" />
                <span>Username</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex flex-col gap-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>

              {connectivityIssue && (
                <div className="pt-2 border-t border-rose-500/20 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (mode === 'password' ? runPasswordReset() : runUsernameRecovery())}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 text-cyan-400 ${isLoading ? 'animate-spin' : ''}`} />
                      <span>Retry</span>
                    </button>

                    {isNativeCapacitor() && (
                      <button
                        type="button"
                        onClick={() => setShowServerConfig((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold transition-colors"
                      >
                        <Server className="w-3 h-3 text-cyan-400" />
                        <span>{showServerConfig ? 'Hide Server URL' : 'Server URL'}</span>
                      </button>
                    )}
                  </div>

                  {showServerConfig && isNativeCapacitor() && (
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
                        <p className="text-[11px] text-amber-300 leading-relaxed">
                          {connectionStatus.error}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {connectionStatus?.reachable && !errorMsg && !isSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Backend connected
                {connectionStatus.smtpConnected ? ' · Gmail SMTP ready' : ''}
              </span>
            </div>
          )}

          {!isSuccess ? (
            mode === 'password' ? (
              /* 1. FORGOT PASSWORD REQUEST FORM */
              <form onSubmit={handlePasswordResetSubmit} className="flex flex-col gap-4">
                <div className="space-y-1">
                  <Input
                    label="MINDO Username or Registered Email"
                    type="text"
                    placeholder="e.g. @jahir1223 or user@mindo.app"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setErrorMsg(null);
                    }}
                    leftIcon={<UserCheck className="w-4 h-4 text-cyan-400" />}
                    required
                  />
                  <p className="text-[11px] text-slate-400 px-1">
                    You can enter either your unique @username or the email address used during registration.
                  </p>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  rightIcon={<Send className="w-4 h-4" />}
                  className="w-full mt-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30 font-bold"
                >
                  Send Password Reset Link
                </Button>

                {onEnterResetToken && (
                  <button
                    type="button"
                    onClick={onEnterResetToken}
                    className="text-xs text-slate-400 hover:text-cyan-300 underline underline-offset-2 transition-colors py-1"
                  >
                    Already have a reset link or token? Enter it here
                  </button>
                )}
              </form>
            ) : (
              /* 2. FORGOT USERNAME REQUEST FORM */
              <form onSubmit={handleUsernameRecoverySubmit} className="flex flex-col gap-4">
                <div className="space-y-1">
                  <Input
                    label="Your Registered Email Address"
                    type="email"
                    placeholder="e.g. jahirrahman789@gmail.com"
                    value={emailForUsername}
                    onChange={(e) => {
                      setEmailForUsername(e.target.value);
                      setErrorMsg(null);
                    }}
                    leftIcon={<Mail className="w-4 h-4 text-cyan-400" />}
                    required
                  />
                  <p className="text-[11px] text-slate-400 px-1">
                    We will search the MINDO registry and email your registered @username directly to this inbox.
                  </p>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  rightIcon={<Send className="w-4 h-4" />}
                  className="w-full mt-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30 font-bold"
                >
                  Recover My Username
                </Button>
              </form>
            )
          ) : (
            /* SUCCESS FEEDBACK CARD */
            <div className="flex flex-col items-center text-center gap-4 animate-in fade-in duration-150">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-500/10">
                <ShieldCheck className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-white">
                  {mode === 'password' ? 'Reset Link Dispatched' : 'Username Sent to Email'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {successMsg ||
                    (mode === 'password'
                      ? 'A secure password reset link has been dispatched to your registered email address.'
                      : 'Your registered MINDO username has been sent to your verified email address.')}
                </p>
              </div>

              <div className="w-full p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 text-left space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-cyan-400 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Security Guidance</span>
                </div>
                <ul className="text-[11px] text-slate-400 list-disc list-inside space-y-1 pt-1">
                  {mode === 'password' ? (
                    <>
                      <li>Link expires in <strong>15 minutes</strong> for your safety.</li>
                      <li>Link works strictly <strong>once</strong>.</li>
                      <li>Check both your <strong>Inbox</strong> and <strong>Spam/Promotions</strong> folder.</li>
                    </>
                  ) : (
                    <>
                      <li>Your username reminder has been sent via verified Gmail SMTP.</li>
                      <li>You can sign in using either your @username or your email address.</li>
                      <li>Check both your <strong>Inbox</strong> and <strong>Spam/Promotions</strong> folder.</li>
                    </>
                  )}
                </ul>
              </div>

              <div className="w-full flex flex-col gap-2 pt-2">
                {mode === 'password' && onEnterResetToken && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={onEnterResetToken}
                    leftIcon={<KeyRound className="w-4 h-4 text-cyan-400" />}
                    className="w-full"
                  >
                    Enter Reset Link / Token In-App
                  </Button>
                )}

                <Button
                  variant="primary"
                  size="md"
                  onClick={onBackToLogin}
                  className="w-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
                >
                  Return to Sign In
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setIsSuccess(false);
                    setIdentifier('');
                    setEmailForUsername('');
                  }}
                  className="text-xs text-slate-400 hover:text-cyan-300 underline underline-offset-2 transition-colors py-1"
                >
                  {mode === 'password' ? 'Request link for another account' : 'Recover for another email address'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Native Mobile Server Configuration & Safe Connectivity Check */}
        {isNativeCapacitor() && !connectivityIssue && !isSuccess && (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setShowServerConfig((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-cyan-300 transition-colors"
            >
              <Server className="w-3 h-3" />
              <span>{showServerConfig ? 'Hide Server Connection Settings' : 'Server Connection & Test'}</span>
            </button>

            {showServerConfig && (
              <div className="w-full p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800/80 flex flex-col gap-2">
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
                  <p className="text-[11px] text-amber-300 leading-relaxed">
                    {connectionStatus.error}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer info */}
        <div className="text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <span>MINDO Mindful Security</span>
          <span aria-hidden="true">·</span>
          <span>Zero Secrets Exposed</span>
        </div>
      </div>
    </div>
  );
};

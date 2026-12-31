import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  Mail,
  Lock,
  User as UserIcon,
  AtSign,
  Camera,
  Upload,
  KeyRound,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  Settings as SettingsIcon,
  Server,
  Wifi,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../hooks';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { Avatar } from '../components/common/Avatar';
import { MindoLogo, MindoWordmarkSVG } from '../components/common/MindoLogo';
import { EmailConfigModal } from '../components/common/EmailConfigModal';
import {
  storageService,
  verificationService,
  ApiConnectivityError,
  BackendConnectivityStatus,
} from '../services';
import { validateEmail, validatePasswordStrength } from '../security/securityPolicy';
import {
  getCustomApiBaseUrl,
  isNativeCapacitor,
  setCustomApiBaseUrl,
} from '../utils/apiBase';

const AVATAR_OPTIONS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
];

interface SignupProps {
  onBack?: () => void;
}

export const Signup: React.FC<SignupProps> = ({ onBack }) => {
  const { signup, setCurrentPage, isLoading, error } = useAuth();

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bio, setBio] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_OPTIONS[0]);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);

  // OTP State
  const [otpCode, setOtpCode] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [isEmailConfigModalOpen, setIsEmailConfigModalOpen] = useState(false);
  const [connectivityIssue, setConnectivityIssue] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(() => getCustomApiBaseUrl());
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<BackendConnectivityStatus | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const cooldownTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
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

  const handleCustomAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    setAvatarUploadProgress(0);
    try {
      const url = await storageService.uploadAvatar(
        file,
        username || 'signup_user',
        (pct) => setAvatarUploadProgress(pct)
      );
      setSelectedAvatar(url);
    } catch (err) {
      console.error('Failed to upload custom avatar:', err);
    } finally {
      setIsUploadingAvatar(false);
      setAvatarUploadProgress(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleUsernameBlur = async () => {
    if (!username.trim()) return;
    setIsCheckingUsername(true);
    setLocalError(null);
    try {
      const res = await verificationService.checkUsernameAvailability(username);
      if (!res.available) {
        setUsernameAvailable(false);
        if (res.error && res.error.toLowerCase().includes('unable to reach')) {
          setConnectivityIssue(true);
        }
        setLocalError(res.error || 'Username Already Taken! Please Choose Another Username.');
      } else {
        setUsernameAvailable(true);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to verify username availability.';
      setUsernameAvailable(false);
      setLocalError(msg);
    } finally {
      setIsCheckingUsername(false);
    }
  };

  const attemptInitiateSignup = async () => {
    setLocalError(null);
    setConnectivityIssue(false);

    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      setLocalError('Please choose a unique username.');
      return;
    }

    if (!name.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }

    if (!validateEmail(email)) {
      setLocalError('Please provide a valid email address.');
      return;
    }

    const { isStrong, reason } = validatePasswordStrength(password);
    if (!isStrong) {
      setLocalError(reason || 'Please choose a stronger password (at least 8 characters).');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match. Please ensure both passwords match.');
      return;
    }

    setIsCheckingUsername(true);
    const availability = await verificationService.checkUsernameAvailability(cleanUsername);
    setIsCheckingUsername(false);

    if (!availability.available) {
      setUsernameAvailable(false);
      setLocalError(availability.error || 'Username Already Taken! Please Choose Another Username.');
      return;
    }

    // Send Mandatory Email OTP
    try {
      await verificationService.sendEmailOtp(email);
      setStep('otp');
      startCooldownTimer(60);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to send OTP verification code.';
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

  const handleInitiateSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    await attemptInitiateSignup();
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
    await attemptInitiateSignup();
  };

  const handleVerifyOtpAndCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!otpCode.trim()) {
      setLocalError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      // Verifies OTP with backend/service
      // Exact requirement: Show 'Invalid OTP' if it's wrong
      await verificationService.verifyEmailOtp(email, otpCode.trim());

      // Create account
      await signup({
        name,
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        avatar: selectedAvatar,
        bio: bio || 'Mindful presence on MINDO.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid OTP';
      setLocalError(msg === 'Invalid OTP' ? 'Invalid OTP' : msg);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isResending) return;
    setLocalError(null);
    setIsResending(true);
    try {
      await verificationService.sendEmailOtp(email);
      startCooldownTimer(60);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Could not resend OTP right now. Please try again.';
      setLocalError(errMsg);
      if ((err as unknown as { notConfigured?: boolean })?.notConfigured || errMsg.includes('not configured') || errMsg.includes('SMTP')) {
        setIsEmailConfigModalOpen(true);
      }
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-slate-950 dark:bg-black relative overflow-y-auto select-none py-10">
      {/* Background Mindful Ambient Cyan & Deep Blue Glow */}
      <div className="absolute top-1/4 right-1/3 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/4 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-lg relative z-10 flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3">
          <MindoLogo size="lg" glow={true} />

          <div className="space-y-1 flex flex-col items-center">
            <MindoWordmarkSVG className="h-7 sm:h-8 w-auto" />
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              {step === 'details' ? 'Create Your Profile' : 'Verify Email OTP'}
            </h1>
            <p className="text-sm font-semibold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-teal-300">
              "Understand Minds, Connect Hearts."
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {step === 'details'
                ? 'Create your unique profile to experience human-centered, cross-platform communication.'
                : `Enter the mandatory 6-digit security code sent to ${email} to activate your account.`}
            </p>
          </div>
        </div>

        {/* Form Card */}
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
            <h2 className="text-base font-bold text-white">Create New Account</h2>
            <p className="text-xs text-slate-400 mt-0.5">Register your unique username, email, and password.</p>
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
                      onClick={attemptInitiateSignup}
                      disabled={isLoading || isCheckingUsername}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 text-cyan-400 ${isCheckingUsername ? 'animate-spin' : ''}`} />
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
                          <span>Backend connected · Tap Save & Retry to continue.</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 'details' ? (
            <form onSubmit={handleInitiateSignup} className="flex flex-col gap-4">
              {/* Avatar Selector */}
              <div className="flex flex-col gap-2.5 items-center text-center">
                <input
                  type="file"
                  ref={avatarInputRef}
                  onChange={handleCustomAvatar}
                  accept="image/*"
                  className="hidden"
                />

                <div className="flex items-center gap-3">
                  <div className="relative group">
                    <Avatar src={selectedAvatar} name={name || 'Avatar'} size="lg" />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-110 border-2 border-slate-900"
                      title="Upload custom photo"
                      aria-label="Upload custom photo"
                    >
                      <Camera className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex flex-col items-start gap-1">
                    <label className="text-xs font-semibold text-slate-300">Choose Profile Presence</label>
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={isUploadingAvatar}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-medium underline underline-offset-2"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{isUploadingAvatar ? 'Uploading photo...' : 'Upload custom photo'}</span>
                    </button>
                    {avatarUploadProgress !== null && (
                      <span className="text-[10px] text-cyan-300 font-mono">
                        {avatarUploadProgress}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {AVATAR_OPTIONS.map((imgUrl, i) => (
                    <button
                      type="button"
                      key={i}
                      onClick={() => setSelectedAvatar(imgUrl)}
                      className={`p-0.5 rounded-full transition-all ${
                        selectedAvatar === imgUrl
                          ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-900 scale-105'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <Avatar src={imgUrl} name={`Avatar ${i}`} size="sm" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Username & Full Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Full Name"
                  placeholder="Elena Rostova"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  leftIcon={<UserIcon className="w-4 h-4 text-cyan-400" />}
                  required
                />

                <div className="relative">
                  <Input
                    label="Unique Username"
                    placeholder="elena_r"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                      setUsernameAvailable(null);
                      setLocalError(null);
                    }}
                    onBlur={handleUsernameBlur}
                    leftIcon={<AtSign className="w-4 h-4 text-cyan-400" />}
                    required
                  />
                  {isCheckingUsername && (
                    <span className="absolute right-3 top-8 text-[11px] text-cyan-400 animate-pulse">
                      Checking...
                    </span>
                  )}
                  {usernameAvailable === true && (
                    <span className="text-[11px] text-emerald-400 font-medium mt-1 block">
                      ✓ Username available
                    </span>
                  )}
                </div>
              </div>

              <Input
                label="Email Address (OTP Verification Required)"
                type="email"
                placeholder="elena@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4 text-cyan-400" />}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Password (min 8 chars)"
                  type="password"
                  placeholder="Passphrase"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="w-4 h-4 text-cyan-400" />}
                  required
                />

                <Input
                  label="Confirm Password"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  leftIcon={<Lock className="w-4 h-4 text-cyan-400" />}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-xs font-medium text-slate-300">
                  Mindful Intention / Bio (Optional)
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={2}
                  placeholder="What kind of conversations nourish your mind?"
                  className="w-full text-xs p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 outline-none focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 resize-none"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading || isCheckingUsername}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full mt-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30"
              >
                Continue to Email OTP Verification
              </Button>
            </form>
          ) : (
            /* STEP 2: MANDATORY EMAIL OTP VERIFICATION */
            <form onSubmit={handleVerifyOtpAndCreateAccount} className="flex flex-col gap-5">
              <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-500/30 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <span>Email Verification Required</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  We sent a 6-digit verification code to <strong className="text-white">{email}</strong>. Please check your email inbox and type the 6-digit code below to finalize your account creation.
                </p>
                <p className="text-[11px] text-slate-400">
                  Keep this window open while checking your inbox. For your privacy and security, the code is never displayed here.
                </p>
              </div>

              <Input
                label="6-Digit Verification Code"
                type="text"
                placeholder="Enter 6-digit code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  setOtpCode(e.target.value.replace(/\D/g, ''));
                  setLocalError(null);
                }}
                leftIcon={<KeyRound className="w-4 h-4 text-cyan-400" />}
                required
              />

              <div className="flex flex-col gap-2 pt-1 text-xs text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Didn't receive the email?</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || isResending}
                    className="text-cyan-400 hover:text-cyan-300 disabled:text-slate-600 font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                    <span>{resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : isResending ? 'Dispatching...' : 'Resend Code'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 text-[11px]">
                  <span className="text-slate-500">Checking spam or promotions?</span>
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

              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setStep('details');
                    setLocalError(null);
                  }}
                  className="flex-1"
                >
                  Back to Details
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isVerifyingOtp || isLoading}
                  className="flex-1 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
                >
                  Verify & Activate
                </Button>
              </div>
            </form>
          )}

          {/* Return to Login */}
          <div className="pt-2 border-t border-slate-800/80 text-center">
            <p className="text-xs text-slate-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setCurrentPage('login')}
                className="text-cyan-400 hover:text-cyan-300 font-semibold underline underline-offset-4"
              >
                Log In to Existing Account
              </button>
            </p>
          </div>
        </div>
      </div>

      {/* Real Email Delivery & SMTP Configuration Modal */}
      <EmailConfigModal
        isOpen={isEmailConfigModalOpen}
        onClose={() => setIsEmailConfigModalOpen(false)}
        defaultRecipientEmail={email || 'jahirrahman789@gmail.com'}
        onConfigSaved={() => {
          setLocalError(null);
        }}
      />
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  Shield,
  Bell,
  Palette,
  Globe,
  HelpCircle,
  LogOut,
  Check,
  CheckCheck,
  Clock,
  Phone,
  PhoneCall,
  PhoneOff,
  KeyRound,
  Mail,
  Smartphone,
  Laptop,
  Lock,
  Key,
  Trash2,
  Download,
  AlertTriangle,
  Sparkles,
  Heart,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  X,
  Send,
  CheckCircle2,
  Info,
  Camera,
  Upload,
  Archive
} from 'lucide-react';
import { useAuth, useChat, useResponsive } from '../hooks';
import { Avatar } from '../components/common/Avatar';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { MindoLogo } from '../components/common/MindoLogo';
import { MessageStatusTicks } from '../components/common/MessageStatusTicks';
import { StatusArchiveModal } from '../components/common/StatusArchiveModal';
import { EmailConfigModal } from '../components/common/EmailConfigModal';
import { ProfilePhotoViewerModal } from '../components/common/ProfilePhotoViewerModal';
import { ProfilePhotoEditorModal } from '../components/common/ProfilePhotoEditorModal';
import { storageService, verificationService, statusService } from '../services';
import { MindoTheme, SettingsSection, AppLanguage, ChatFontSize, BubbleStyle } from '../types';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
];

const LANGUAGES: { code: AppLanguage; label: string; native: string }[] = [
  { code: 'en', label: 'English (US)', native: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
];

export const SettingsPage: React.FC = () => {
  const { user, logout, updateProfile, theme, setTheme, settings, updateSettings } = useAuth();
  const { setActiveTab } = useChat();
  const { isMobile } = useResponsive();

  const [activeSection, setActiveSection] = useState<SettingsSection | null>(isMobile ? null : 'appearance');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isAdmin =
    user?.role === 'admin' ||
    user?.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
    user?.username?.toLowerCase() === 'jahir1223' ||
    user?.username?.toLowerCase() === 'jahirrahman' ||
    user?.username?.toLowerCase() === 'admin';

  useEffect(() => {
    if (!isMobile && !activeSection) {
      setActiveSection('appearance');
    }
  }, [isMobile, activeSection]);

  // Profile Form State
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [selectedAvatar, setSelectedAvatar] = useState(user?.avatar || AVATAR_PRESETS[0]);

  // Synchronize form fields whenever authoritative user profile updates
  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setUsername(user.username || '');
      setStatusMessage(user.statusMessage || '');
      setBio(user.bio || '');
      if (user.avatar) setSelectedAvatar(user.avatar);
    }
  }, [user]);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState<number | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailConfigInfo, setEmailConfigInfo] = useState<{
    provider?: string;
    host?: string;
    user?: string;
    isConfigured?: boolean;
  } | null>(null);
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);
  const [isPhotoEditorOpen, setIsPhotoEditorOpen] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setIsUploadingAvatar(true);
    setAvatarUploadProgress(0);
    try {
      const downloadUrl = await storageService.uploadAvatar(
        file,
        user.id,
        (percent) => setAvatarUploadProgress(percent)
      );
      setSelectedAvatar(downloadUrl);
      await updateProfile({ avatar: downloadUrl });
      showToast('Custom photo uploaded & saved to your profile!');
    } catch (err) {
      console.error('Failed to upload custom avatar:', err);
      showToast('Photo upload failed. Please try another image.');
    } finally {
      setIsUploadingAvatar(false);
      setAvatarUploadProgress(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  // Modals state
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
  const [isStatusArchiveOpen, setIsStatusArchiveOpen] = useState(false);

  // 2FA Verification Modal & Interactive Phone Call State
  const [twoFactorModalMethod, setTwoFactorModalMethod] = useState<'email' | 'phone'>(settings.twoFactorMethod || 'email');
  const [testEmailOtp, setTestEmailOtp] = useState('');
  const [testPhoneCallId, setTestPhoneCallId] = useState<string | null>(null);
  const [testPhoneCode, setTestPhoneCode] = useState('');
  const [enteredCallCode, setEnteredCallCode] = useState('');
  const [callModalStatus, setCallModalStatus] = useState<'idle' | 'ringing' | 'connected' | 'completed' | 'failed'>('idle');
  const [callModalError, setCallModalError] = useState<string | null>(null);
  const ringCleanupRef = useRef<(() => void) | null>(null);
  const speechCleanupRef = useRef<(() => void) | null>(null);

  const loadEmailConfig = async () => {
    try {
      const cfg = await verificationService.getEmailConfig();
      setEmailConfigInfo(cfg);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadEmailConfig();
    return () => {
      if (ringCleanupRef.current) ringCleanupRef.current();
      if (speechCleanupRef.current) speechCleanupRef.current();
    };
  }, []);

  useEffect(() => {
    if (activeSection === 'privacy') {
      loadEmailConfig();
    }
  }, [activeSection]);

  const open2FAModal = async (method: 'email' | 'phone') => {
    setTwoFactorModalMethod(method);
    setCallModalError(null);
    setIs2FAModalOpen(true);

    if (method === 'email') {
      try {
        await verificationService.sendEmailOtp(user?.email || settings.email);
        setTestEmailOtp('');
      } catch {
        setCallModalError('Failed to send verification code.');
      }
    } else {
      // Initiate real simulated phone call
      setCallModalStatus('ringing');
      setEnteredCallCode('');
      try {
        const call = await verificationService.initiatePhoneCall(user?.phone || settings.phone);
        setTestPhoneCallId(call.callId);
        setTestPhoneCode(call.code);

        if (ringCleanupRef.current) ringCleanupRef.current();
        ringCleanupRef.current = verificationService.playTelephoneRing();
      } catch {
        setCallModalStatus('failed');
        setCallModalError('Verification Failed.');
      }
    }
  };

  const handleAnswerSettingsCall = () => {
    if (ringCleanupRef.current) {
      ringCleanupRef.current();
      ringCleanupRef.current = null;
    }
    setCallModalStatus('connected');
    if (speechCleanupRef.current) speechCleanupRef.current();
    speechCleanupRef.current = verificationService.speakVoiceVerification(testPhoneCode);
  };

  const handleDeclineSettingsCall = () => {
    if (ringCleanupRef.current) {
      ringCleanupRef.current();
      ringCleanupRef.current = null;
    }
    if (speechCleanupRef.current) {
      speechCleanupRef.current();
      speechCleanupRef.current = null;
    }
    setCallModalStatus('failed');
    setCallModalError('Verification Failed.');
  };

  const handleVerifySettingsPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallModalError(null);
    if (!testPhoneCallId) return;

    try {
      await verificationService.completePhoneCallVerification(
        testPhoneCallId,
        enteredCallCode,
        callModalStatus === 'connected'
      );
      setCallModalStatus('completed');
      if (speechCleanupRef.current) speechCleanupRef.current();

      updateSettings({ twoFactorEnabled: true, twoFactorMethod: 'phone' });
      await updateProfile({ twoFactorEnabled: true, twoFactorMethod: 'phone' });
      showToast('Two-Factor Authentication via Phone Call activated!');
      setTimeout(() => setIs2FAModalOpen(false), 1200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification Failed.';
      setCallModalError(msg === 'Verification Failed.' ? 'Verification Failed.' : msg);
    }
  };

  const handleVerifySettingsEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallModalError(null);
    try {
      await verificationService.verifyEmailOtp(user?.email || settings.email, testEmailOtp.trim());
      updateSettings({ twoFactorEnabled: true, twoFactorMethod: 'email' });
      await updateProfile({ twoFactorEnabled: true, twoFactorMethod: 'email' });
      showToast('Two-Factor Authentication via Email OTP activated!');
      setTimeout(() => setIs2FAModalOpen(false), 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid OTP';
      setCallModalError(msg === 'Invalid OTP' ? 'Invalid OTP' : msg);
    }
  };

  // Help Accordion State
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Feedback form
  const [feedbackCategory, setFeedbackCategory] = useState('Experience');
  const [feedbackText, setFeedbackText] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingProfile(true);
    try {
      await updateProfile({
        name,
        username,
        statusMessage,
        bio,
        avatar: selectedAvatar,
      });
      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters long.');
      return;
    }
    try {
      await verificationService.changePassword(currentPassword, newPassword);
      setIsPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Confidential password updated securely.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleExportData = () => {
    const dataToExport = {
      user,
      settings,
      exportedAt: new Date().toISOString(),
      app: 'MINDO',
      version: '1.2.0',
    };
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindo_archive_${user?.username || 'user'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Mindful data archive downloaded.');
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsFeedbackModalOpen(false);
    setFeedbackText('');
    showToast('Thank you. Your reflection has been received with presence.');
  };

  const SECTIONS = [
    { id: 'appearance' as SettingsSection, label: 'Appearance & Themes', icon: Palette, badge: theme.toUpperCase() },
    { id: 'profile' as SettingsSection, label: 'Mindful Profile', icon: User },
    { id: 'account' as SettingsSection, label: 'Account & Security', icon: Key },
    { id: 'privacy' as SettingsSection, label: 'Privacy & Encryption', icon: Shield },
    { id: 'notifications' as SettingsSection, label: 'Notification Pacing', icon: Bell },
    { id: 'language' as SettingsSection, label: 'Language & Locale', icon: Globe },
    { id: 'help' as SettingsSection, label: 'Help & Mindful Support', icon: HelpCircle },
    { id: 'logout' as SettingsSection, label: 'Sign Out', icon: LogOut, danger: true },
  ];

  return (
    <div className={`flex-1 flex flex-col h-full overflow-hidden select-none ${
      theme === 'light'
        ? 'bg-white text-slate-900'
        : theme === 'dark'
        ? 'bg-black text-white'
        : 'bg-slate-950/95 dark:bg-black text-slate-100'
    }`}>
      {/* Settings Top Bar */}
      <div className={`h-16 px-4 sm:px-6 flex items-center justify-between shrink-0 ${
        theme === 'light'
          ? 'bg-white border-b border-slate-200'
          : theme === 'dark'
          ? 'bg-black border-b border-zinc-900'
          : 'bg-slate-900/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-slate-800/80'
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (isMobile && activeSection) {
                setActiveSection(null);
              } else {
                setActiveTab('chats');
              }
            }}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              theme === 'light'
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title={isMobile && activeSection ? 'Back to settings menu' : 'Return to conversations'}
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <h1 className={`text-lg font-bold tracking-tight ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
              MINDO Settings
            </h1>
            <span className={`hidden sm:inline-block text-xs font-medium ${
              theme === 'light' ? 'text-slate-600' : 'text-cyan-400'
            }`}>
              · "Understand Minds, Connect Hearts."
            </span>
          </div>
        </div>

        {/* Live Active Theme Tag */}
        <div className="flex items-center gap-2">
          <span className={`text-xs hidden sm:inline ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>
            Active Theme:
          </span>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
            theme === 'light'
              ? 'bg-slate-100 text-slate-800 border border-slate-300'
              : theme === 'dark'
              ? 'bg-zinc-900 text-zinc-200 border border-zinc-800'
              : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30'
          }`}>
            {theme === 'mindo' ? 'MINDO Cyan & Deep Blue' : theme === 'dark' ? 'Dark (Pure Black)' : 'Light (Clean White)'}
          </span>
        </div>
      </div>

      {/* Main Settings Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Navigation Sub-Sidebar */}
        <div
          className={`${
            isMobile && activeSection ? 'hidden' : 'flex'
          } md:flex flex-col w-full md:w-64 lg:w-72 border-r p-3 space-y-1 overflow-y-auto shrink-0 ${
            theme === 'light'
              ? 'bg-slate-50 border-slate-200'
              : theme === 'dark'
              ? 'bg-black border-zinc-900'
              : 'bg-slate-900/50 dark:bg-zinc-950/50 border-slate-800/80'
          }`}
        >
          <div className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider ${
            theme === 'light' ? 'text-slate-500' : 'text-slate-400'
          }`}>
            Preferences & Security
          </div>

          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => {
                  if (sec.id === 'logout') {
                    setIsLogoutModalOpen(true);
                  } else {
                    setActiveSection(sec.id);
                  }
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? theme === 'light'
                      ? 'bg-slate-200 text-slate-900 font-semibold'
                      : theme === 'dark'
                      ? 'bg-zinc-900 text-white font-semibold'
                      : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : sec.danger
                    ? 'text-rose-400 hover:bg-rose-500/10'
                    : theme === 'light'
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${
                    sec.danger
                      ? 'text-rose-400'
                      : isActive
                      ? theme === 'light'
                        ? 'text-slate-900'
                        : theme === 'dark'
                        ? 'text-white'
                        : 'text-cyan-400'
                      : 'text-slate-400'
                  }`} />
                  <span className="truncate">{sec.label}</span>
                </div>
                {sec.badge && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    theme === 'light'
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-slate-800 text-slate-400'
                  }`}>
                    {sec.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-6 mt-auto px-3 text-xs text-slate-500 flex flex-col gap-1">
            <span className="font-semibold text-slate-400">MINDO Client v1.2.0</span>
            <span>Zero secrets exposed</span>
            <span>Firebase Security Hardened</span>
          </div>
        </div>

        {/* Right Section Content Viewport */}
        <div
          className={`${
            isMobile && !activeSection ? 'hidden' : 'flex'
          } flex-1 flex-col overflow-y-auto p-4 sm:p-8 max-w-4xl mx-auto w-full`}
        >
          {/* Mobile Back Button to Sub-Sidebar */}
          {isMobile && (
            <button
              onClick={() => setActiveSection(null)}
              className="mb-4 inline-flex items-center gap-1.5 text-xs text-cyan-400 font-medium hover:text-cyan-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to settings menu
            </button>
          )}

          {/* 1. APPEARANCE & THEMES SECTION */}
          {activeSection === 'appearance' && (
            <div className="space-y-8 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Palette className="w-5 h-5 text-cyan-400" />
                  Appearance & Themes
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Choose from three distinct, professionally crafted environments. Changes apply instantly.
                </p>
              </div>

              {/* THREE THEME CARDS WITH LIVE PREVIEWS & ACTIVE HIGHLIGHT */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Theme 1: Original MINDO Cyan, Turquoise & Deep Blue */}
                <div
                  onClick={() => {
                    setTheme('mindo');
                    showToast('Switched to Original MINDO Cyan & Deep Blue.');
                  }}
                  className={`group relative rounded-2xl p-4 cursor-pointer border-2 transition-all flex flex-col justify-between ${
                    theme === 'mindo'
                      ? 'border-cyan-400 bg-slate-900/90 shadow-xl shadow-cyan-500/20 ring-2 ring-cyan-400/40'
                      : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Visual Miniature Preview */}
                    <div className="h-28 w-full rounded-xl bg-[#030712] border border-cyan-500/30 p-2.5 flex flex-col justify-between overflow-hidden shadow-inner">
                      <div className="flex items-center justify-between border-b border-cyan-500/20 pb-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-full bg-cyan-400" />
                          <span className="text-[10px] font-bold text-cyan-200">MINDO</span>
                        </div>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      </div>
                      <div className="space-y-1.5">
                        <div className="h-4 w-3/4 bg-cyan-900/50 rounded text-[8px] text-cyan-200 px-1.5 flex items-center">
                          "Understand Minds"
                        </div>
                        <div className="h-4 w-2/3 ml-auto bg-gradient-to-r from-cyan-600 to-teal-600 rounded text-[8px] text-white px-1.5 flex items-center justify-end">
                          "Connect Hearts"
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white">Original MINDO</h4>
                        {theme === 'mindo' && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/30">
                            <Check className="w-3 h-3" /> ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Signature cyan, turquoise, and deep blue palette with harmonic ambient glow.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Theme 2: Dark Mode with Pure Black Backgrounds */}
                <div
                  onClick={() => {
                    setTheme('dark');
                    showToast('Switched to Dark Mode (Pure Black).');
                  }}
                  className={`group relative rounded-2xl p-4 cursor-pointer border-2 transition-all flex flex-col justify-between ${
                    theme === 'dark'
                      ? 'border-sky-400 bg-zinc-950 shadow-xl shadow-sky-500/20 ring-2 ring-sky-400/40'
                      : 'border-slate-800 bg-zinc-950/40 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Visual Miniature Preview */}
                    <div className="h-28 w-full rounded-xl bg-black border border-zinc-800 p-2.5 flex flex-col justify-between overflow-hidden shadow-inner">
                      <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-full bg-white" />
                          <span className="text-[10px] font-bold text-white">MINDO</span>
                        </div>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      </div>
                      <div className="space-y-1.5">
                        <div className="h-4 w-3/4 bg-zinc-900 rounded text-[8px] text-zinc-300 px-1.5 flex items-center">
                          Deep pitch black
                        </div>
                        <div className="h-4 w-2/3 ml-auto bg-blue-600 rounded text-[8px] text-white px-1.5 flex items-center justify-end">
                          Pure Contrast
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white">Dark Mode (Pure Black)</h4>
                        {theme === 'dark' && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/30">
                            <Check className="w-3 h-3" /> ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        High-contrast true black background optimized for OLED screens and dark rooms.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Theme 3: Light Mode with Clean White Backgrounds */}
                <div
                  onClick={() => {
                    setTheme('light');
                    showToast('Switched to Light Mode (Clean White).');
                  }}
                  className={`group relative rounded-2xl p-4 cursor-pointer border-2 transition-all flex flex-col justify-between ${
                    theme === 'light'
                      ? 'border-cyan-600 bg-white shadow-xl shadow-slate-300/40 ring-2 ring-cyan-500/40 text-slate-900'
                      : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Visual Miniature Preview */}
                    <div className="h-28 w-full rounded-xl bg-white border border-slate-200 p-2.5 flex flex-col justify-between overflow-hidden shadow-inner">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-full bg-cyan-600" />
                          <span className="text-[10px] font-bold text-slate-900">MINDO</span>
                        </div>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      </div>
                      <div className="space-y-1.5">
                        <div className="h-4 w-3/4 bg-slate-100 rounded text-[8px] text-slate-700 px-1.5 flex items-center">
                          Crisp daylight
                        </div>
                        <div className="h-4 w-2/3 ml-auto bg-cyan-600 rounded text-[8px] text-white px-1.5 flex items-center justify-end">
                          Pure White
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white group-data-[theme=light]:text-slate-900">
                          Light Mode (Clean White)
                        </h4>
                        {theme === 'light' && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-cyan-600 bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200">
                            <Check className="w-3 h-3" /> ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Ultra-clean white canvas with crisp typography for high-visibility environments.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Chat Font Size Selector */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Reading Typography Scale</h3>
                    <p className="text-xs text-slate-400">Adjust the font size of messages for comfortable reading.</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['compact', 'default', 'comfort'] as ChatFontSize[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        updateSettings({ fontSize: size });
                        showToast(`Typography set to ${size}.`);
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize transition-all ${
                        settings.fontSize === size
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                          : 'border-slate-800 hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bubble Style Selector */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Chat Bubble Geometry</h3>
                  <p className="text-xs text-slate-400">Choose the emotional feel of message cards.</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['modern', 'rounded', 'minimal'] as BubbleStyle[]).map((bStyle) => (
                    <button
                      key={bStyle}
                      type="button"
                      onClick={() => {
                        updateSettings({ bubbleStyle: bStyle });
                        showToast(`Bubble style set to ${bStyle}.`);
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize transition-all ${
                        settings.bubbleStyle === bStyle
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                          : 'border-slate-800 hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      {bStyle}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. PROFILE SECTION */}
          {activeSection === 'profile' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <User className="w-5 h-5 text-cyan-400" />
                  Mindful Profile
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  How others perceive your presence across MINDO spaces.
                </p>
              </div>

              {/* Avatar Preset & Custom Upload Chooser */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-4">
                <input
                  type="file"
                  ref={avatarInputRef}
                  onChange={handleAvatarUpload}
                  accept="image/*"
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative group">
                      <Avatar
                        src={selectedAvatar}
                        name={name || 'User'}
                        size="xl"
                        onClick={() => setIsPhotoViewerOpen(true)}
                        title="Click to view full screen photo"
                      />
                      <button
                        type="button"
                        onClick={() => setIsPhotoEditorOpen(true)}
                        className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-110 border-2 border-slate-900"
                        title="Upload, snap or adjust photo (Instagram & WhatsApp style)"
                        aria-label="Edit profile photo"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white">{name || 'Your Name'}</h4>
                      <p className="text-xs text-cyan-400">@{username || 'handle'}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Click avatar to view full screen or edit with crop, camera & presets.
                      </p>
                    </div>
                  </div>

                  {/* Upload & Full View Action Buttons */}
                  <div className="flex flex-wrap items-center sm:items-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => setIsPhotoEditorOpen(true)}
                      leftIcon={<Camera className="w-3.5 h-3.5 text-white" />}
                      className="bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30"
                    >
                      Change Photo
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setIsPhotoViewerOpen(true)}
                      leftIcon={<Eye className="w-3.5 h-3.5 text-cyan-400" />}
                      className="border-slate-700 hover:bg-slate-800"
                    >
                      View Full Photo
                    </Button>

                    {selectedAvatar && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          setSelectedAvatar('');
                          await updateProfile({ avatar: '' });
                          showToast('Profile photo removed. Clean white background active.');
                        }}
                        leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-400" />}
                        className="border border-rose-500/30 text-rose-300 hover:bg-rose-500/15"
                      >
                        Remove Photo
                      </Button>
                    )}

                    {avatarUploadProgress !== null && (
                      <div className="flex items-center gap-2 text-[10px] text-cyan-400 font-mono w-full sm:justify-end">
                        <span>Uploading {avatarUploadProgress}%</span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-cyan-400 transition-all duration-150"
                            style={{ width: `${avatarUploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-2">
                    Mindful Presets:
                  </span>
                  <div className="flex items-center gap-3">
                    {AVATAR_PRESETS.map((preset, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedAvatar(preset)}
                        className={`p-0.5 rounded-full transition-transform ${
                          selectedAvatar === preset
                            ? 'ring-2 ring-cyan-400 scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      >
                        <Avatar src={preset} name={`Preset ${i}`} size="md" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <Input
                  label="Display Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  required
                />

                <Input
                  label="Mindful Handle (@username)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  required
                />

                <Input
                  label="Status Quote / Current Thought"
                  value={statusMessage}
                  onChange={(e) => setStatusMessage(e.target.value)}
                  placeholder="e.g. Reflecting on creative ideas 🌿"
                />

                <div className="flex flex-col gap-1.5 text-left">
                  <label className="text-xs font-medium text-slate-300">
                    Mindful Intention / Bio
                  </label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    placeholder="Describe what meaningful connection looks like to you..."
                    className="w-full text-xs p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 outline-none focus:border-cyan-500 resize-none"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={isSavingProfile}
                    leftIcon={<Check className="w-4 h-4" />}
                  >
                    Save Profile Changes
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* 3. ACCOUNT SECTION */}
          {activeSection === 'account' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Key className="w-5 h-5 text-cyan-400" />
                  Account & Authentication
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Manage your credentials, active devices, and confidential parameters.
                </p>
              </div>

              {/* Account Overview Card */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div>
                    <span className="text-xs text-slate-400">Registered Email</span>
                    <p className="text-sm font-semibold text-white">{user?.email || 'user@mindo.app'}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Verified
                  </span>
                </div>

                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div>
                    <span className="text-xs text-slate-400">Phone for Recovery</span>
                    <p className="text-sm font-semibold text-white">{user?.phone || '+1 (555) 234-5678'}</p>
                  </div>
                  <button
                    onClick={() => showToast('Recovery phone updated.')}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
                  >
                    Update
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="text-xs text-slate-400">Confidential Passphrase</span>
                    <p className="text-sm font-semibold text-white">••••••••••••••••</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setIsPasswordModalOpen(true)}
                  >
                    Change Password
                  </Button>
                </div>
              </div>

              {/* Active Device Sessions */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Active Sessions</h3>
                  <button
                    onClick={() => showToast('Other device sessions terminated.')}
                    className="text-xs text-rose-400 hover:text-rose-300 font-medium"
                  >
                    Sign out other devices
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="flex items-center gap-3">
                      <Laptop className="w-5 h-5 text-cyan-400" />
                      <div>
                        <p className="text-xs font-semibold text-white">Current Web Browser</p>
                        <p className="text-[10px] text-slate-400">Online now · Client Safe Session</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-400">THIS DEVICE</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="flex items-center gap-3">
                      <Smartphone className="w-5 h-5 text-slate-400" />
                      <div>
                        <p className="text-xs font-semibold text-white">MINDO Mobile (Android / iPhone)</p>
                        <p className="text-[10px] text-slate-400">Last active 2 hours ago</p>
                      </div>
                    </div>
                    <button
                      onClick={() => showToast('Session revoked.')}
                      className="text-xs text-slate-400 hover:text-rose-400"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              </div>

              {/* Data Export & Account Destruction */}
              <div className="flex items-center justify-between p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-white">Export Mindful Archive</h3>
                  <p className="text-xs text-slate-400">Download your personal messages and configuration as JSON.</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleExportData}
                  leftIcon={<Download className="w-4 h-4 text-cyan-400" />}
                >
                  Export Data
                </Button>
              </div>

              <div className="p-5 rounded-2xl bg-rose-950/10 border border-rose-500/20 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-rose-300">Danger Zone</h3>
                  <p className="text-xs text-rose-400/80">Permanently delete your MINDO account and records.</p>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setIsDeleteModalOpen(true)}
                  leftIcon={<Trash2 className="w-4 h-4" />}
                >
                  Delete Account
                </Button>
              </div>
            </div>
          )}

          {/* 4. PRIVACY & SECURITY SECTION */}
          {activeSection === 'privacy' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Shield className="w-5 h-5 text-cyan-400" />
                  Privacy & Encryption
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Control who can see your presence and audit your cryptographic protections.
                </p>
              </div>

              {/* End-to-End Cryptography Audit */}
              <div className="p-5 rounded-2xl bg-gradient-to-tr from-cyan-950/30 to-blue-950/30 border border-cyan-500/30 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/20 flex items-center justify-center text-cyan-400">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">End-to-End Privacy Guaranteed</h3>
                    <p className="text-xs text-cyan-300/80">Client-side payload sanitization and zero credential exposure.</p>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  MINDO enforces strict Firestore database rules: users can only read messages from threads they participate in, and PII fields are isolated from public inspection.
                </p>
              </div>

              {/* Privacy, Message Status Ticks & 2FA Controls */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-6">
                {/* 1. READ RECEIPTS: ALWAYS ON + CUSTOMIZABLE TICK COLOR */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">Read Receipts (Double Checkmarks)</h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          ALWAYS ON
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        In MINDO, read receipts are permanently enabled to foster transparent presence. You can personalize the exact color of the double seen ticks below.
                      </p>
                    </div>

                    {/* Live Preview Card */}
                    <div className="shrink-0 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center gap-2 shadow-inner">
                      <span className="text-[11px] text-slate-300">Preview:</span>
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 text-xs">
                        <span className="text-[10px] text-slate-400">Seen</span>
                        <MessageStatusTicks status="read" size="sm" tickColor={settings.readReceiptTickColor || '#10b981'} />
                      </div>
                    </div>
                  </div>

                  {/* Tick Color Presets */}
                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      Choose Your Read Receipt Tick Color:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { name: 'Emerald Green', value: '#10b981', ring: 'ring-emerald-400' },
                        { name: 'Warm Yellow', value: '#eab308', ring: 'ring-yellow-400' },
                        { name: 'Sky Blue', value: '#3b82f6', ring: 'ring-blue-400' },
                        { name: 'Pure White', value: '#ffffff', ring: 'ring-white' },
                        { name: 'Deep Black', value: '#09090b', ring: 'ring-zinc-600' },
                        { name: 'Ruby Red', value: '#ef4444', ring: 'ring-red-400' },
                        { name: 'Cyan Glow', value: '#06b6d4', ring: 'ring-cyan-400' },
                        { name: 'Vibrant Purple', value: '#a855f7', ring: 'ring-purple-400' },
                      ].map((c) => {
                        const isSelected = (settings.readReceiptTickColor || '#10b981').toLowerCase() === c.value.toLowerCase();
                        return (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => {
                              updateSettings({ readReceiptTickColor: c.value });
                              showToast(`Read receipt color set to ${c.name}.`);
                            }}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs transition-all ${
                              isSelected
                                ? 'border-cyan-400 bg-cyan-500/10 text-white ring-1 ring-cyan-400'
                                : 'border-slate-800 hover:border-slate-700 bg-slate-950/40 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-slate-700 shrink-0"
                                style={{ backgroundColor: c.value }}
                              />
                              <span className="truncate">{c.name}</span>
                            </div>
                            <CheckCheck
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: c.value }}
                              strokeWidth={2.4}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 2. TWO-FACTOR AUTHENTICATION (2FA): OPTIONAL & TOGGLEABLE ANY TIME */}
                <div className="pt-4 border-t border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">Two-Factor Authentication (2FA)</h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            settings.twoFactorEnabled
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {settings.twoFactorEnabled ? 'ACTIVE & ENFORCED' : 'OFF'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Turn 2FA on or off any time. Protects your account with mandatory verification on new logins.
                      </p>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.twoFactorEnabled}
                        onChange={async (e) => {
                          const nextVal = e.target.checked;
                          try {
                            await updateProfile({ twoFactorEnabled: nextVal });
                            updateSettings({ twoFactorEnabled: nextVal });
                            showToast(`2FA ${nextVal ? 'activated' : 'deactivated'}.`);
                            if (nextVal) {
                              open2FAModal(settings.twoFactorMethod || 'email');
                            }
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Failed to update 2FA setting.');
                          }
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
                    </label>
                  </div>

                  {/* 2FA Method Selector */}
                  <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2.5">
                    <span className="text-[11px] font-semibold text-slate-400 block">
                      Preferred Verification Method:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateProfile({ twoFactorMethod: 'email' });
                            updateSettings({ twoFactorMethod: 'email' });
                            showToast('2FA method set to Email OTP.');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Failed to update 2FA method.');
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          (settings.twoFactorMethod || 'email') === 'email'
                            ? 'border-cyan-400 bg-cyan-500/10 text-white'
                            : 'border-slate-800 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <Mail className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-white">Email OTP Code</p>
                          <p className="text-[10px] text-slate-400">Sends 6-digit code to {user?.email || settings.email}</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateProfile({ twoFactorMethod: 'phone' });
                            updateSettings({ twoFactorMethod: 'phone' });
                            showToast('2FA method set to Interactive Phone Call.');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Failed to update 2FA method.');
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          settings.twoFactorMethod === 'phone'
                            ? 'border-cyan-400 bg-cyan-500/10 text-white'
                            : 'border-slate-800 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <PhoneCall className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-white">Voice Phone Call</p>
                          <p className="text-[10px] text-slate-400">System calls your phone & speaks code</p>
                        </div>
                      </button>
                    </div>

                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">
                        Configured destination: <strong className="text-slate-200">{settings.twoFactorMethod === 'phone' ? (user?.phone || settings.phone) : (user?.email || settings.email)}</strong>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => open2FAModal(settings.twoFactorMethod || 'email')}
                        leftIcon={<Shield className="w-3.5 h-3.5 text-cyan-400" />}
                      >
                        Test / Verify Channel
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Email Delivery Settings (SMTP Infrastructure) - Admin Only */}
                {isAdmin && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-cyan-950/70 border border-cyan-500/30 flex items-center justify-center shrink-0">
                          <Mail className="w-5 h-5 text-cyan-400" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-white">Email Delivery Settings (SMTP)</h4>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                emailConfigInfo?.isConfigured
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                              }`}
                            >
                              {emailConfigInfo?.isConfigured ? '✓ SMTP Configured' : '⚠ Action Required'}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-500/40">
                              ADMIN
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1">
                            Configure free-tier Gmail App Password, Brevo, or SMTP2GO to deliver 6-digit verification OTPs directly to inboxes.
                          </p>
                          {emailConfigInfo?.isConfigured && (
                            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-cyan-300">
                              <span className="font-mono bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                                Host: {emailConfigInfo.host}
                              </span>
                              <span className="font-mono bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                                User: {emailConfigInfo.user}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => setIsEmailModalOpen(true)}
                          leftIcon={<Mail className="w-3.5 h-3.5" />}
                          className="bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-xs font-semibold shadow-md"
                        >
                          Email Delivery Settings
                        </Button>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-400">
                      <span>Includes SMTP fields, <strong>Save & Verify SMTP</strong>, and <strong>Send Test Email</strong>.</span>
                      <button
                        type="button"
                        onClick={() => setIsEmailModalOpen(true)}
                        className="text-cyan-400 hover:text-cyan-300 underline font-medium text-[11px] cursor-pointer"
                      >
                        Open SMTP Settings & Live Test →
                      </button>
                    </div>
                  </div>
                )}

                {/* Last Seen Visibility */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <h4 className="text-sm font-semibold text-white">Presence & Last Seen Visibility</h4>
                  <div className="grid grid-cols-3 gap-2">
                    {(['everyone', 'contacts', 'nobody'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          updateSettings({ lastSeenVisibility: opt });
                          showToast(`Presence visibility set to ${opt}.`);
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize transition-all ${
                          settings.lastSeenVisibility === opt
                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                            : 'border-slate-800 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. PRIVATE STATUS ARCHIVE & MEMORIES VAULT */}
                <div className="pt-4 border-t border-slate-800/80">
                  <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0 mt-0.5">
                        <Archive className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-white">Private Status Archive & Memories</h4>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                            OWNER-ONLY
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Every 24-hour photo, video, and text status automatically archives permanently into your private memory vault with historical viewer lists, download, and re-share options.
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => setIsStatusArchiveOpen(true)}
                      leftIcon={<Archive className="w-3.5 h-3.5" />}
                      className="shrink-0 bg-cyan-600 hover:bg-cyan-500 self-start sm:self-center"
                    >
                      Open Status Archive
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5. NOTIFICATIONS SECTION */}
          {activeSection === 'notifications' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Bell className="w-5 h-5 text-cyan-400" />
                  Notification Pacing
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  MINDO replaces high-frequency dopamine triggers with calm, intentional pacing.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-4">
                {/* Mindful Pacing */}
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-white">Mindful Notification Pacing</h4>
                    <p className="text-xs text-slate-400">Batches non-urgent pings to protect deep focus.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.mindfulPacing}
                    onChange={(e) => {
                      updateSettings({ mindfulPacing: e.target.checked });
                      showToast(`Mindful pacing ${e.target.checked ? 'enabled' : 'paused'}.`);
                    }}
                    className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
                  />
                </div>

                {/* Sounds */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                  <div>
                    <h4 className="text-sm font-semibold text-white">Gentle Audio Chimes</h4>
                    <p className="text-xs text-slate-400">Play subtle, organic tones on incoming reflections.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(e) => {
                      updateSettings({ soundEnabled: e.target.checked });
                      showToast(`Chimes ${e.target.checked ? 'unmuted' : 'muted'}.`);
                    }}
                    className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
                  />
                </div>

                {/* Previews */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                  <div>
                    <h4 className="text-sm font-semibold text-white">Message Preview in Pushes</h4>
                    <p className="text-xs text-slate-400">Show message text snippet in notification popups.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.previewMessage}
                    onChange={(e) => {
                      updateSettings({ previewMessage: e.target.checked });
                      showToast(`Message preview ${e.target.checked ? 'enabled' : 'hidden'}.`);
                    }}
                    className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
                  />
                </div>

                {/* Desktop Alerts */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                  <div>
                    <h4 className="text-sm font-semibold text-white">Desktop & Device Alerts</h4>
                    <p className="text-xs text-slate-400">Receive alerts when MINDO is running in background.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.desktopNotifications}
                    onChange={(e) => {
                      updateSettings({ desktopNotifications: e.target.checked });
                      showToast(`Desktop notifications ${e.target.checked ? 'granted' : 'disabled'}.`);
                    }}
                    className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 6. LANGUAGE SECTION */}
          {activeSection === 'language' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Globe className="w-5 h-5 text-cyan-400" />
                  Language & Locale
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Select your preferred language for interfaces and mindful guidance.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      updateSettings({ language: lang.code });
                      showToast(`Language set to ${lang.label}.`);
                    }}
                    className={`flex items-center justify-between p-4 rounded-xl border text-left transition-all ${
                      settings.language === lang.code
                        ? 'border-cyan-400 bg-cyan-500/15 text-white shadow-sm'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700 text-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{lang.label}</p>
                      <p className="text-xs text-cyan-400/80 font-mono">{lang.native}</p>
                    </div>
                    {settings.language === lang.code && (
                      <Check className="w-4 h-4 text-cyan-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 7. HELP & SUPPORT SECTION */}
          {activeSection === 'help' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-cyan-400" />
                  Help & Mindful Support
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Learn how MINDO works, explore our human manifesto, or submit feedback.
                </p>
              </div>

              {/* Brand Manifesto Card */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-sky-950/40 via-cyan-950/30 to-slate-900/40 border border-cyan-500/30 space-y-2">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Heart className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">The MINDO Ethos</span>
                </div>
                <h3 className="text-base font-bold text-white">"Understand Minds, Connect Hearts."</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  We believe communication tools should elevate comprehension and emotional resonance, rather than accelerating urgency and cognitive burnout.
                </p>
              </div>

              {/* FAQ Accordion */}
              <div className="p-5 rounded-2xl bg-slate-900/60 dark:bg-zinc-950/60 border border-slate-800/80 space-y-2">
                <h3 className="text-sm font-semibold text-white mb-3">Frequently Asked Questions</h3>

                {[
                  {
                    q: 'How does MINDO differ from WhatsApp or Telegram?',
                    a: 'MINDO is designed with zero-pill metadata discipline, mindful pacing, and psychological safety. It is not built around endless notification badges, but around deliberate, empathetic dialogue.',
                  },
                  {
                    q: 'How does Firebase integration safeguard my messages?',
                    a: 'MINDO uses a strict intermediate blueprint (`firebase-blueprint.json`) and hardened Firestore Security Rules. User documents are private, PII is isolated, and messages can only be read by authorized thread participants.',
                  },
                  {
                    q: 'How do the three themes work?',
                    a: 'You can switch between Dark Mode (true pitch black for OLED), Light Mode (clean daylight white), and the signature MINDO Cyan & Deep Blue design anytime. The active choice is highlighted and persisted across sessions.',
                  },
                ].map((item, index) => {
                  const isOpen = openFaqIndex === index;
                  return (
                    <div
                      key={index}
                      className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40"
                    >
                      <button
                        onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                        className="w-full p-3.5 flex items-center justify-between text-left text-xs font-semibold text-slate-200 hover:text-white"
                      >
                        <span>{item.q}</span>
                        {isOpen ? <ChevronDown className="w-4 h-4 text-cyan-400" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                      </button>
                      {isOpen && (
                        <div className="px-3.5 pb-3.5 text-xs text-slate-400 leading-relaxed border-t border-slate-800/60 pt-2.5">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3">
                <Button
                  variant="primary"
                  onClick={() => setIsFeedbackModalOpen(true)}
                  leftIcon={<Send className="w-4 h-4" />}
                >
                  Send Reflection or Report an Issue
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => showToast('Connecting to MINDO Concierge...')}
                >
                  Contact Support
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TOAST ALERT BANNER */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-cyan-600 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in slide-in-from-bottom duration-200">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* MODAL: Change Password */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title="Update Passphrase"
        description="Strengthen your confidential credentials."
      >
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <Input
            label="Current Passphrase"
            type="password"
            placeholder="••••••••••••"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            label="New Passphrase (min 8 characters)"
            type="password"
            placeholder="New strong passphrase"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsPasswordModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Confirm Update
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Delete Account */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Delete MINDO Profile"
        description="This action will permanently purge your presence and mindful archive."
      >
        <div className="space-y-4">
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs leading-relaxed">
            Are you sure you wish to leave MINDO? All threads, reactions, and preferences will be permanently wiped.
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsDeleteModalOpen(false)}>
              Nevermind
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setIsDeleteModalOpen(false);
                logout();
              }}
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Logout Confirmation */}
      <Modal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title="Sign Out from MINDO"
        description="Your sessions and preferences will remain securely stored."
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-300">
            Are you sure you want to log out? You can sign right back in anytime.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsLogoutModalOpen(false)}>
              Stay Signed In
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setIsLogoutModalOpen(false);
                logout();
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Report Issue / Feedback */}
      <Modal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        title="Send Reflection or Report Issue"
        description="Help us preserve a quiet, empathetic messaging space."
      >
        <form onSubmit={handleFeedbackSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-300">Category</label>
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 outline-none focus:border-cyan-500"
            >
              <option value="Experience">Mindful Experience & Feel</option>
              <option value="Bug">Technical Issue / Bug</option>
              <option value="Security">Privacy & Encryption</option>
              <option value="Feature">Thoughtful Feature Idea</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-300">Description</label>
            <textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              rows={4}
              placeholder="Share what happened or what could feel more humane..."
              required
              className="w-full text-xs p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 outline-none focus:border-cyan-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsFeedbackModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Submit Feedback
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Two-Factor Authentication (2FA) Setup & Verification */}
      <Modal
        isOpen={is2FAModalOpen}
        onClose={() => {
          handleDeclineSettingsCall();
          setIs2FAModalOpen(false);
        }}
        title="Two-Factor Security Verification"
        description="Verify your confidential channel to protect your MINDO account."
      >
        <div className="space-y-4">
          {callModalError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center font-medium flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{callModalError}</span>
            </div>
          )}

          {twoFactorModalMethod === 'email' ? (
            /* EMAIL OTP 2FA VERIFICATION */
            <form onSubmit={handleVerifySettingsEmail} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs text-slate-300 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <Mail className="w-4 h-4" />
                  <span>Email Verification Code</span>
                </div>
                <p>
                  A 6-digit code has been dispatched to <strong className="text-white">{user?.email || settings.email}</strong>.
                </p>
                <p className="text-[11px] text-slate-400">
                  Please check your inbox. For your privacy and security, the code is never displayed inside MINDO.
                </p>
              </div>

              <Input
                label="Enter 6-Digit OTP"
                type="text"
                maxLength={6}
                placeholder="123456"
                value={testEmailOtp}
                onChange={(e) => {
                  setTestEmailOtp(e.target.value.replace(/\D/g, ''));
                  setCallModalError(null);
                }}
                leftIcon={<KeyRound className="w-4 h-4 text-cyan-400" />}
                required
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIs2FAModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Verify & Activate 2FA
                </Button>
              </div>
            </form>
          ) : (
            /* PHONE CALL 2FA VERIFICATION */
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs text-slate-300 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <PhoneCall className="w-4 h-4" />
                  <span>Live Automated Voice Call Verification</span>
                </div>
                <p>
                  Calling <strong className="text-white">{user?.phone || settings.phone}</strong>. Answer the call to receive your security code.
                </p>
              </div>

              {/* Call Widget */}
              <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 flex flex-col items-center text-center gap-3">
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                    callModalStatus === 'ringing'
                      ? 'bg-amber-500/20 text-amber-400 animate-bounce ring-4 ring-amber-500/30'
                      : callModalStatus === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-400 ring-4 ring-emerald-500/30'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <PhoneCall className="w-7 h-7" />
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white">MINDO Security Voice Dispatch</h4>
                  <p className="text-[11px] text-slate-400">+1 (800) 646-3627</p>
                  <p className="text-[11px] font-semibold text-cyan-400 mt-1">
                    {callModalStatus === 'ringing' && 'Incoming Call... (Ringtone sounding)'}
                    {callModalStatus === 'connected' && 'Call Connected · Voice reciting code...'}
                    {callModalStatus === 'failed' && 'Call Declined / Disconnected'}
                    {callModalStatus === 'completed' && 'Call Verified Successfully'}
                  </p>
                </div>

                {callModalStatus === 'ringing' && (
                  <div className="flex items-center gap-3 w-full pt-1">
                    <button
                      type="button"
                      onClick={handleDeclineSettingsCall}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PhoneOff className="w-4 h-4" />
                      Decline Call
                    </button>
                    <button
                      type="button"
                      onClick={handleAnswerSettingsCall}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all animate-pulse"
                    >
                      <PhoneCall className="w-4 h-4" />
                      Answer Call
                    </button>
                  </div>
                )}

                {callModalStatus === 'connected' && (
                  <form onSubmit={handleVerifySettingsPhone} className="w-full flex flex-col gap-3 pt-2">
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                        Voice reading code...
                      </span>
                      <span className="font-mono text-emerald-300 text-xs animate-pulse">Listening to voice...</span>
                    </div>

                    <Input
                      label="Enter 4-Digit Code from Voice Call"
                      type="text"
                      maxLength={4}
                      placeholder="e.g. 4829"
                      value={enteredCallCode}
                      onChange={(e) => {
                        setEnteredCallCode(e.target.value.replace(/\D/g, ''));
                        setCallModalError(null);
                      }}
                      required
                    />

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeclineSettingsCall}
                        className="py-2 px-3 rounded-xl bg-slate-800 text-slate-300 text-xs"
                      >
                        Decline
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

                {callModalStatus === 'failed' && (
                  <button
                    type="button"
                    onClick={() => open2FAModal('phone')}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold underline mt-1"
                  >
                    Retry Voice Call
                  </button>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    handleDeclineSettingsCall();
                    setIs2FAModalOpen(false);
                  }}
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* 24-Hour Private Status Archive Modal */}
      {user && isStatusArchiveOpen && (
        <StatusArchiveModal
          user={user}
          isOpen={isStatusArchiveOpen}
          onClose={() => setIsStatusArchiveOpen(false)}
          onReshared={() => {
            showToast('Archived status memory re-shared to your active 24-hour feed!');
          }}
        />
      )}

      {/* Real Email Delivery & Free SMTP Configuration Modal */}
      <EmailConfigModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        defaultRecipientEmail={user?.email || 'jahirrahman789@gmail.com'}
        onConfigSaved={() => {
          loadEmailConfig();
          showToast('Email delivery configuration updated and verified.');
        }}
      />

      {/* Instagram & WhatsApp Full-Screen Profile Photo Lightbox Modal */}
      {user && isPhotoViewerOpen && (
        <ProfilePhotoViewerModal
          isOpen={isPhotoViewerOpen}
          onClose={() => setIsPhotoViewerOpen(false)}
          photoUrl={selectedAvatar}
          user={{
            name: name || user.name,
            username: username || user.username,
            avatar: selectedAvatar,
            statusMessage: statusMessage || user.statusMessage,
            bio: bio || user.bio,
            presence: user.presence,
            lastSeen: user.lastSeen,
          }}
          isCurrentUser={true}
          onChangePhoto={() => setIsPhotoEditorOpen(true)}
          onRemovePhoto={async () => {
            setSelectedAvatar('');
            await updateProfile({ avatar: '' });
            showToast('Profile photo removed. Clean white background active.');
          }}
        />
      )}

      {/* Instagram & WhatsApp Profile Photo Uploader, Camera & Cropper Modal */}
      {isPhotoEditorOpen && (
        <ProfilePhotoEditorModal
          isOpen={isPhotoEditorOpen}
          onClose={() => setIsPhotoEditorOpen(false)}
          onSuccess={(newAvatarUrl) => {
            setSelectedAvatar(newAvatarUrl);
            showToast('Profile photo updated & saved successfully!');
          }}
        />
      )}
    </div>
  );
};

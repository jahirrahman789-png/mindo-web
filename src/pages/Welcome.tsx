import React from 'react';
import {
  ArrowRight,
  UserPlus,
  LogIn,
  Shield,
  Heart,
  Sparkles,
  MessageCircle,
  Video,
  Palette,
  CheckCircle2
} from 'lucide-react';
import { MindoLogo, MindoWordmarkSVG } from '../components/common/MindoLogo';
import { Button } from '../components/common/Button';

interface WelcomeProps {
  onCreateAccount: () => void;
  onLogin: () => void;
  onGoogleSignIn: () => void;
  isLoading?: boolean;
}

export const Welcome: React.FC<WelcomeProps> = ({
  onCreateAccount,
  onLogin,
  onGoogleSignIn,
  isLoading = false,
}) => {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between p-4 sm:p-6 md:p-8 bg-slate-950 dark:bg-black text-slate-100 relative overflow-x-hidden overflow-y-auto select-none">
      {/* Mindful Ambient Glowing Background Orbs */}
      <div className="absolute top-[-8%] left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-gradient-to-b from-cyan-500/15 via-teal-500/10 to-transparent rounded-full blur-3xl pointer-events-none animate-pulse duration-1000" />
      <div className="absolute bottom-[-5%] right-[-5%] w-[380px] h-[380px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 left-[-8%] w-[320px] h-[320px] bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar Branding */}
      <header className="relative z-10 w-full max-w-4xl mx-auto flex items-center justify-between py-1 sm:py-2">
        <div className="flex items-center gap-2.5">
          <MindoLogo size="sm" glow={true} />
          <MindoWordmarkSVG className="h-6 sm:h-7 w-auto" />
        </div>
        <div className="flex items-center gap-2 text-[11px] sm:text-xs font-medium text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-3 py-1.5 rounded-full shadow-sm backdrop-blur-md">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          <span>Sanctuary v2.4</span>
        </div>
      </header>

      {/* Main Core Container: Kept compact so buttons are immediately visible without scrolling */}
      <main className="relative z-10 w-full max-w-md mx-auto my-auto flex flex-col items-center text-center gap-4 sm:gap-5 py-4">
        {/* Core Hero Logo with Ambient Aura */}
        <div className="relative group">
          <div className="absolute -inset-3 bg-gradient-to-r from-cyan-500/25 via-teal-500/25 to-sky-500/25 rounded-3xl blur-xl opacity-80 group-hover:opacity-100 transition duration-500 pointer-events-none" />
          <MindoLogo size="lg" glow={true} className="relative transition-transform duration-300 group-hover:scale-105" />
        </div>

        {/* Wordmark and Taglines */}
        <div className="space-y-1.5">
          <MindoWordmarkSVG className="h-8 sm:h-9 w-auto mx-auto" />
          
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-teal-200 to-sky-300">
            "Understand Minds, Connect Hearts."
          </h1>

          <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
            A private messaging sanctuary. Authentic human connection, unique @usernames, and live co-creation.
          </p>
        </div>

        {/* PRIMARY ACTION BUTTONS: Placed prominently above the fold for immediate visibility */}
        <div className="w-full flex flex-col gap-3 pt-2">
          {/* BUTTON 1: CREATE NEW ACCOUNT */}
          <button
            type="button"
            id="btn-create-account"
            onClick={onCreateAccount}
            disabled={isLoading}
            className="w-full h-13 sm:h-14 px-5 rounded-2xl text-sm sm:text-base font-bold text-white bg-gradient-to-r from-cyan-500 via-teal-500 to-cyan-600 hover:from-cyan-400 hover:to-teal-400 shadow-xl shadow-cyan-950/60 border border-cyan-300/40 transition-all duration-200 flex items-center justify-between group active:scale-[0.99] cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                <UserPlus className="w-4 h-4 text-white" />
              </span>
              <span className="tracking-wide">CREATE NEW ACCOUNT</span>
            </span>
            <ArrowRight className="w-5 h-5 text-cyan-100 transition-transform group-hover:translate-x-1" />
          </button>

          {/* BUTTON 2: LOG IN TO EXISTING ACCOUNT */}
          <button
            type="button"
            id="btn-login-account"
            onClick={onLogin}
            disabled={isLoading}
            className="w-full h-13 sm:h-14 px-5 rounded-2xl text-sm sm:text-base font-bold text-slate-100 hover:text-white bg-slate-900/90 hover:bg-slate-850 border-2 border-slate-700/80 hover:border-cyan-400/60 shadow-lg shadow-black/50 transition-all duration-200 flex items-center justify-between group active:scale-[0.99] cursor-pointer backdrop-blur-md"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-cyan-950/80 border border-cyan-500/30 flex items-center justify-center">
                <LogIn className="w-4 h-4 text-cyan-400" />
              </span>
              <span className="tracking-wide">LOG IN TO EXISTING ACCOUNT</span>
            </span>
            <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-cyan-400 transition-transform group-hover:translate-x-1" />
          </button>

          {/* Subtle Divider */}
          <div className="relative flex items-center justify-center my-1">
            <div className="border-t border-slate-800/80 w-full" />
            <span className="bg-slate-950 px-3 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
              or continue with
            </span>
            <div className="border-t border-slate-800/80 w-full" />
          </div>

          {/* Google Sign In */}
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={isLoading}
            className="w-full h-11 px-4 rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-900/60 hover:bg-slate-900 text-xs font-semibold text-slate-200 transition-all flex items-center justify-center gap-2.5 active:scale-[0.99] cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
            <span>Google Account</span>
          </button>
        </div>

        {/* Feature Highlights: Compact Badges (Never displace buttons) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full pt-2">
          <div className="px-2.5 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-sm flex items-center gap-2 text-left">
            <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <div className="truncate">
              <span className="block text-[11px] font-semibold text-slate-200">Private</span>
              <span className="block text-[9px] text-slate-400 truncate">@username system</span>
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-sm flex items-center gap-2 text-left">
            <MessageCircle className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <div className="truncate">
              <span className="block text-[11px] font-semibold text-slate-200">Mindful</span>
              <span className="block text-[9px] text-slate-400 truncate">Full Emoji keyboard</span>
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-sm flex items-center gap-2 text-left">
            <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <div className="truncate">
              <span className="block text-[11px] font-semibold text-slate-200">Calling</span>
              <span className="block text-[9px] text-slate-400 truncate">Voice & HD Video</span>
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-sm flex items-center gap-2 text-left">
            <Palette className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <div className="truncate">
              <span className="block text-[11px] font-semibold text-slate-200">Co-Create</span>
              <span className="block text-[9px] text-slate-400 truncate">Live Canvas</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Indicators */}
      <footer className="relative z-10 w-full max-w-md mx-auto flex items-center justify-center gap-3 text-[11px] text-slate-500 py-2">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>Real Authentication</span>
        </span>
        <span aria-hidden="true" className="text-slate-800">·</span>
        <span className="flex items-center gap-1.5">
          <Heart className="w-3.5 h-3.5 text-rose-400" />
          <span>MINDO Sanctuary</span>
        </span>
        <span aria-hidden="true" className="text-slate-800">·</span>
        <span className="text-slate-400">Mobile, Tablet & Desktop</span>
      </footer>
    </div>
  );
};

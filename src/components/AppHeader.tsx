import React from 'react';
import { Menu, Plus, Settings, Sun, Moon, Sparkles, Users, PhoneCall } from 'lucide-react';
import { useAuth, useChat, useResponsive } from '../hooks';
import { Avatar } from './common/Avatar';
import { MindoLogo, MindoWordmarkSVG } from './common/MindoLogo';
import { PWAInstallButton } from './common/PWAInstallButton';

interface AppHeaderProps {
  onOpenNewChat?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({ onOpenNewChat }) => {
  const { user, theme, cycleTheme } = useAuth();
  const { 
    isProfilePanelOpen, 
    toggleProfilePanel, 
    isMobileSidebarOpen, 
    setIsMobileSidebarOpen,
    activeConversation,
    activeTab,
    setActiveTab
  } = useChat();
  const { isMobile, isDesktop } = useResponsive();

  const getThemeTitle = () => {
    if (theme === 'mindo') return 'Theme: Original MINDO (Cyan & Deep Blue) - Click to switch';
    if (theme === 'dark') return 'Theme: Dark Mode (Pure Black) - Click to switch';
    return 'Theme: Light Mode (Clean White) - Click to switch';
  };

  const getHeaderClass = () => {
    if (theme === 'light') return 'bg-white border-b border-slate-200 text-slate-900 shadow-xs';
    if (theme === 'dark') return 'bg-black border-b border-zinc-900 text-white';
    return 'bg-slate-900/90 dark:bg-zinc-950/90 border-b border-slate-800/80 text-white'; // Original MINDO mode untouched
  };

  const getNewMsgBtnClass = () => {
    if (theme === 'light') return 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 shadow-xs';
    if (theme === 'dark') return 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800';
    return 'border-cyan-500/40 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/50 shadow-sm'; // Original MINDO mode untouched
  };

  const getProfileBtnClass = () => {
    if (theme === 'light') {
      return isProfilePanelOpen
        ? 'border-slate-400 bg-slate-100 ring-2 ring-slate-300'
        : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800';
    }
    if (theme === 'dark') {
      return isProfilePanelOpen
        ? 'border-zinc-600 bg-zinc-900 ring-2 ring-zinc-700'
        : 'border-zinc-800 hover:border-zinc-700 bg-zinc-950 hover:bg-zinc-900 text-white';
    }
    // Original MINDO mode untouched
    return isProfilePanelOpen
      ? 'border-cyan-400 bg-cyan-950/60 ring-2 ring-cyan-500/40 shadow-sm shadow-cyan-500/20'
      : 'border-slate-800 hover:border-cyan-500/50 bg-slate-900/70 hover:bg-slate-800/80';
  };

  const getThemeCycleBtnClass = () => {
    if (theme === 'light') return 'border-slate-200 hover:border-slate-300 bg-slate-50 text-slate-800';
    if (theme === 'dark') return 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 text-white';
    return 'border-slate-800 hover:border-cyan-500/50 bg-slate-900/60 text-slate-300';
  };

  return (
    <header className={`h-[calc(3.5rem+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] sm:h-16 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0 z-30 select-none transition-colors ${getHeaderClass()}`}>
      {/* Zone 1: Brand & Mobile Nav Toggle */}
      <div className="min-w-0 flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Mobile Sidebar Toggle Button */}
        {isMobile && activeTab !== 'settings' && (
          <button
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            className="w-9 h-9 sm:w-10 sm:h-10 -ml-1 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors active:scale-95 touch-manipulation cursor-pointer shrink-0"
            aria-label="Toggle conversation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* MINDO Logo: Cyan, Turquoise & Deep Blue */}
        <div 
          onClick={() => setActiveTab('chats')} 
          className="cursor-pointer flex items-center gap-2 sm:gap-2.5 group shrink-0"
        >
          <MindoLogo size="sm" showText={false} />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <MindoWordmarkSVG className="h-5 sm:h-5.5 w-auto shrink-0" />
              <span className="hidden sm:inline-flex items-center text-[10px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                Connect Hearts
              </span>
            </div>
            <span className="hidden md:block text-[11px] text-cyan-300/80 font-normal leading-none mt-0.5">
              "Understand Minds, Connect Hearts."
            </span>
          </div>
        </div>
      </div>

      {/* Zone 2: Contextual Central Area */}
      <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 max-w-md truncate">
        {activeTab === 'settings' ? (
          <div className="flex items-center gap-2 text-cyan-400">
            <Settings className="w-4 h-4" />
            <span>Preferences, Themes & Firebase Security Hardening</span>
          </div>
        ) : activeTab === 'community' ? (
          <div className="flex items-center gap-2 text-cyan-400">
            <Users className="w-4 h-4" />
            <span>Discover Minds · Instagram-Style Username Following</span>
          </div>
        ) : activeTab === 'status' ? (
          <div className="flex items-center gap-2 text-cyan-400">
            <Sparkles className="w-4 h-4" />
            <span>24-Hour Status Sanctuary & Private Archive</span>
          </div>
        ) : activeTab === 'calls' ? (
          <div className="flex items-center gap-2 text-cyan-400">
            <PhoneCall className="w-4 h-4" />
            <span>Voice & Video Calls · Recent Logs</span>
          </div>
        ) : activeConversation ? (
          <div className="flex items-center gap-2">
            <span className="text-slate-200 font-medium truncate">{activeConversation.title}</span>
            {activeConversation.topic && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-400 truncate">{activeConversation.topic}</span>
              </>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-400">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>Mindful Communication Architecture</span>
          </div>
        )}
      </div>

      {/* Zone 3: Actions, New Message, Profile Avatar Right of New Message, Theme Switcher & Settings */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 z-10">
        {/* PWA In-App Install Prompt (Desktop / Tablet only to leave mobile header uncrowded) */}
        <div className="hidden sm:inline-flex">
          <PWAInstallButton compact={true} />
        </div>

        {/* New Message Trigger (Single Responsive Button — 100% Zero Duplication on Mobile and Desktop) */}
        {onOpenNewChat && activeTab !== 'settings' && (
          <button
            type="button"
            onClick={onOpenNewChat}
            className={`min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0 shadow-xs ${getNewMsgBtnClass()}`}
            title="Start a new message"
            aria-label="New Message"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">New Message</span>
            <span className="sm:hidden whitespace-nowrap">New</span>
          </button>
        )}

        {/* Profile Avatar Button (Always Visible Immediately Right of New Message) */}
        <button
          type="button"
          onClick={toggleProfilePanel}
          className={`min-h-[38px] min-w-[38px] flex items-center justify-center p-1 rounded-xl border transition-all active:scale-95 shrink-0 touch-manipulation cursor-pointer shadow-xs ${getProfileBtnClass()}`}
          title={user ? `${user.name} (@${user.username}) — Profile & Status Sanctuary` : 'Profile & Status Sanctuary'}
          aria-label="Open profile avatar drawer"
        >
          <Avatar
            src={user?.avatar}
            name={user?.name || 'You'}
            size="sm"
            presence={user?.presence}
          />
          {isDesktop && user && (
            <span className="text-xs font-semibold pr-1 max-w-[90px] truncate hidden md:inline">
              {user.name}
            </span>
          )}
        </button>

        {/* 3-Theme Cycle Toggle (Desktop only in header, mobile has it in drawer/nav) */}
        <button
          onClick={cycleTheme}
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all text-xs font-medium shrink-0 ${getThemeCycleBtnClass()}`}
          title={getThemeTitle()}
          aria-label={getThemeTitle()}
        >
          {theme === 'mindo' ? (
            <>
              <div className="w-3.5 h-3.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
              <span className="hidden md:inline text-[11px] text-cyan-300">MINDO Cyan</span>
            </>
          ) : theme === 'dark' ? (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline text-[11px] text-slate-300">Pure Dark</span>
            </>
          ) : (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden md:inline text-[11px] text-slate-700">Light</span>
            </>
          )}
        </button>

        {/* Quick Settings Icon (Desktop only in header) */}
        <button
          onClick={() => setActiveTab('settings')}
          className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center transition-colors shrink-0 ${
            activeTab === 'settings'
              ? 'text-cyan-400 bg-cyan-500/15 border border-cyan-500/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
          title="Open Settings"
          aria-label="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

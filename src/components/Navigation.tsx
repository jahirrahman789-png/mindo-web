import React from 'react';
import { MessageSquare, Users, Settings, Sparkles, PhoneCall } from 'lucide-react';
import { useChat, useResponsive, useAuth } from '../hooks';
import { NavTab } from '../types';

export const Navigation: React.FC = () => {
  const { activeTab, setActiveTab, conversations, activeConversationId } = useChat();
  const { isMobile } = useResponsive();
  const { theme } = useAuth();

  const totalUnread = conversations.reduce((acc, curr) => acc + (curr.unreadCount || 0), 0);

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: totalUnread },
    { id: 'status', label: 'Updates', icon: Sparkles },
    { id: 'community', label: 'Communities', icon: Users },
    { id: 'calls', label: 'Calls', icon: PhoneCall },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // Mobile Bottom Tab Bar
  if (isMobile) {
    if (activeConversationId && activeTab === 'chats') {
      return null;
    }

    const getMobileNavBg = () => {
      if (theme === 'light') return 'bg-white/95 border-t border-slate-200 text-slate-800 shadow-xs';
      if (theme === 'dark') return 'bg-black/95 border-t border-zinc-900 text-white';
      return 'bg-slate-900/95 dark:bg-zinc-950/95 border-t border-slate-800/80'; // Original MINDO mode untouched
    };

    const getMobileItemClass = (isActive: boolean) => {
      if (theme === 'light') {
        return isActive ? 'text-slate-900 font-bold' : 'text-slate-400 hover:text-slate-700';
      }
      if (theme === 'dark') {
        return isActive ? 'text-white font-bold' : 'text-zinc-500 hover:text-zinc-300';
      }
      // Original MINDO mode untouched
      return isActive ? 'text-cyan-400 font-semibold' : 'text-slate-400 hover:text-slate-200';
    };

    const getMobileIndicator = () => {
      if (theme === 'light') return 'bg-slate-900';
      if (theme === 'dark') return 'bg-white';
      return 'bg-cyan-400';
    };

    return (
      <nav
        className={`fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md safe-bottom select-none transition-colors ${getMobileNavBg()}`}
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center relative transition-colors ${getMobileItemClass(isActive)}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110' : ''}`} />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-cyan-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] tracking-tight mt-1 whitespace-nowrap">
                  {item.label}
                </span>
                {isActive && (
                  <span className={`absolute bottom-1 w-1.5 h-1.5 rounded-full ${getMobileIndicator()}`} />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  // Desktop Vertical Side Rail
  const getDesktopRailBg = () => {
    if (theme === 'light') return 'bg-white border-r border-slate-200 text-slate-800 shadow-xs';
    if (theme === 'dark') return 'bg-black border-r border-zinc-900 text-white';
    return 'bg-slate-950/80 dark:bg-zinc-950/90 border-r border-slate-800/80'; // Original MINDO mode untouched
  };

  const getDesktopItemClass = (isActive: boolean) => {
    if (theme === 'light') {
      return isActive
        ? 'bg-slate-900 text-white shadow-sm'
        : 'text-slate-400 hover:text-slate-800 hover:bg-slate-100';
    }
    if (theme === 'dark') {
      return isActive
        ? 'bg-zinc-800 text-white shadow-sm'
        : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900';
    }
    // Original MINDO mode untouched
    return isActive
      ? 'bg-gradient-to-tr from-cyan-600 to-teal-500 text-white shadow-lg shadow-cyan-600/30'
      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/80';
  };

  return (
    <nav
      className={`w-18 flex flex-col items-center justify-between py-5 shrink-0 z-20 select-none transition-colors ${getDesktopRailBg()}`}
      aria-label="Desktop Navigation Rail"
    >
      <div className="flex flex-col items-center gap-3 w-full px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center relative transition-all duration-150 group ${getDesktopItemClass(isActive)}`}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="w-5 h-5 transition-transform group-hover:scale-105" />
              {item.badge && item.badge > 0 && !isActive ? (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-cyan-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                  {item.badge}
                </span>
              ) : null}
              {isActive && (
                <span className="absolute left-0 top-3 bottom-3 w-1 bg-white rounded-r-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Preferences Indicator */}
      <div className="flex flex-col items-center gap-2">
        <div
          onClick={() => setActiveTab('settings')}
          className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
            theme === 'light'
              ? 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              : theme === 'dark'
              ? 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800'
              : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40'
          }`}
          title="MINDO Preferences & Privacy"
        >
          <Sparkles className="w-4 h-4" />
        </div>
      </div>
    </nav>
  );
};

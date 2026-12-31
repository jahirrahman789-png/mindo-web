import React, { useState, useEffect } from 'react';
import { Search, Plus, Pin, VolumeX, MessageSquare, Users, Sparkles, X, UserCheck } from 'lucide-react';
import { useChat, useResponsive, useAuth } from '../hooks';
import { Avatar } from './common/Avatar';
import { Badge } from './common/Badge';
import { MessageStatusTicks } from './common/MessageStatusTicks';
import { formatLastSeen } from '../utils/presence';
import { Conversation, User } from '../types';
import { verificationService } from '../services';

interface SidebarProps {
  onOpenNewChat: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenNewChat }) => {
  const {
    filteredConversations,
    activeConversationId,
    setActiveConversationId,
    searchQuery,
    setSearchQuery,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    togglePin,
    toggleMute,
    activeTab,
    startDirectChat,
  } = useChat();
  const { isMobile } = useResponsive();
  const { user, theme } = useAuth();

  const [filterMode, setFilterMode] = useState<'all' | 'direct' | 'spaces' | 'unread'>('all');
  const [registeredUsers, setRegisteredUsers] = useState<User[]>([]);

  // Load all registered users from server for instantaneous @handle search & messaging
  useEffect(() => {
    let isMounted = true;
    verificationService.getServerUsers().then((users) => {
      if (isMounted && Array.isArray(users) && users.length > 0) {
        setRegisteredUsers(users);
      }
    }).catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const cleanQuery = searchQuery.toLowerCase().trim().replace(/^@/, '');
  const matchedUsers = cleanQuery
    ? registeredUsers.filter((u) => {
        if (user && (u.id === user.id || u.email?.toLowerCase() === user.email?.toLowerCase())) {
          return false;
        }
        return (
          u.name.toLowerCase().includes(cleanQuery) ||
          u.username?.toLowerCase().includes(cleanQuery) ||
          u.email?.toLowerCase().includes(cleanQuery)
        );
      })
    : [];

  // Filter based on the segmented control
  const displayConversations = filteredConversations.filter((c) => {
    if (filterMode === 'direct') return c.type === 'direct';
    if (filterMode === 'spaces') return c.type === 'space';
    if (filterMode === 'unread') return (c.unreadCount || 0) > 0;
    return true;
  });

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    if (isMobile) {
      setIsMobileSidebarOpen(false);
    }
  };

  const formatTimestamp = (isoDate: string) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24) return `${diffHours}h`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  if (isMobile && activeConversationId) {
    return null;
  }

  const getSidebarBgClass = () => {
    const mobilePos = isMobile ? 'relative w-full h-full pb-16' : 'relative';

    if (theme === 'light') {
      return `${mobilePos} bg-white text-slate-900 border-r border-slate-200 shadow-xs`;
    }
    if (theme === 'dark') {
      return `${mobilePos} bg-black text-white border-r border-zinc-900`;
    }
    // Original MINDO mode untouched
    return `${mobilePos} bg-slate-950 md:bg-slate-900/70 dark:bg-zinc-950/70 md:backdrop-blur-md border-r border-slate-800/80 text-slate-100`;
  };

  const getSearchInputClass = () => {
    if (theme === 'light') return 'bg-slate-100 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-0';
    if (theme === 'dark') return 'bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-zinc-700 focus:ring-0';
    return 'bg-slate-950/80 dark:bg-zinc-900/80 border-slate-800/80 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500';
  };

  const getFilterContainerClass = () => {
    if (theme === 'light') return 'bg-slate-100 border-slate-200';
    if (theme === 'dark') return 'bg-zinc-900 border-zinc-800';
    return 'bg-slate-950/60 dark:bg-zinc-900/60 border-slate-800/60';
  };

  const getFilterBtnClass = (isActive: boolean) => {
    if (theme === 'light') {
      return isActive ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-500 hover:text-slate-800';
    }
    if (theme === 'dark') {
      return isActive ? 'bg-zinc-800 text-white shadow-xs font-semibold' : 'text-zinc-500 hover:text-zinc-300';
    }
    return isActive ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200';
  };

  const getConvItemClass = (isActive: boolean) => {
    if (theme === 'light') {
      return isActive
        ? 'bg-slate-100 border border-slate-300 text-slate-900 shadow-xs'
        : 'hover:bg-slate-50 border border-transparent text-slate-700';
    }
    if (theme === 'dark') {
      return isActive
        ? 'bg-zinc-900 border border-zinc-800 text-white shadow-xs'
        : 'hover:bg-zinc-950 border border-transparent text-zinc-300';
    }
    // Original MINDO mode untouched
    return isActive
      ? 'bg-cyan-500/15 border border-cyan-500/30 text-white shadow-sm'
      : 'hover:bg-slate-800/50 border border-transparent text-slate-300';
  };

  return (
    <aside
      className={`w-full md:w-80 lg:w-96 flex flex-col h-full shrink-0 z-20 select-none transition-colors ${getSidebarBgClass()}`}
    >
      {/* Sidebar Header & Quick Filter */}
      <div className="p-4 border-b border-slate-800/80 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white tracking-tight">
              {activeTab === 'spaces'
                ? 'Spaces & Circles'
                : 'Conversations'}
            </h2>
            <span className="text-xs text-slate-400 font-medium tabular-nums">
              {displayConversations.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onOpenNewChat}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-cyan-400 hover:text-white hover:bg-cyan-600/20 transition-colors"
              title="Start a new mindful conversation"
              aria-label="New conversation"
            >
              <Plus className="w-4 h-4" />
            </button>
            {isMobile && isMobileSidebarOpen && (
              <button
                onClick={() => setIsMobileSidebarOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'spaces'
                ? 'Search spaces & circles...'
                : 'Search minds, topics, or messages...'
            }
            className={`w-full h-9 pl-9 pr-8 rounded-xl text-xs outline-none transition-all ${getSearchInputClass()}`}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 text-slate-500 hover:text-slate-300"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Segmented Filter Buttons */}
        <div className={`flex items-center p-1 rounded-xl border gap-1 text-xs transition-colors ${getFilterContainerClass()}`}>
          <button
            onClick={() => setFilterMode('all')}
            className={`flex-1 py-1 px-2 rounded-lg transition-colors whitespace-nowrap ${getFilterBtnClass(filterMode === 'all')}`}
          >
            All
          </button>
          <button
            onClick={() => setFilterMode('direct')}
            className={`flex-1 py-1 px-2 rounded-lg transition-colors whitespace-nowrap ${getFilterBtnClass(filterMode === 'direct')}`}
          >
            Direct
          </button>
          <button
            onClick={() => setFilterMode('spaces')}
            className={`flex-1 py-1 px-2 rounded-lg transition-colors whitespace-nowrap ${getFilterBtnClass(filterMode === 'spaces')}`}
          >
            Spaces
          </button>
          <button
            onClick={() => setFilterMode('unread')}
            className={`flex-1 py-1 px-2 font-medium rounded-lg transition-colors whitespace-nowrap ${
              filterMode === 'unread'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Unread
          </button>
        </div>
      </div>

      {/* List Body: Conversations & User Search Results */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {/* MATCHED USERS / PEOPLE SEARCH RESULTS (With Direct Message Button) */}
        {matchedUsers.length > 0 && (
          <div className="mb-3 p-2 rounded-2xl bg-slate-950/80 border border-cyan-500/30 shadow-md">
            <div className="flex items-center justify-between px-2 py-1 mb-1">
              <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Minds & People ({matchedUsers.length})</span>
              </span>
            </div>
            <div className="space-y-1.5">
              {matchedUsers.map((targetUser) => (
                <div
                  key={targetUser.id}
                  className="flex items-center justify-between p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={targetUser.avatar}
                      name={targetUser.name}
                      size="sm"
                      presence={targetUser.presence}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-100 truncate">
                        {targetUser.name}
                      </p>
                      <p className="text-[11px] text-cyan-400 font-mono truncate">
                        @{targetUser.username}
                      </p>
                    </div>
                  </div>

                  {/* RESTORED DIRECT MESSAGE BUTTON */}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await startDirectChat(targetUser);
                        setSearchQuery('');
                      } catch (err) {
                        console.error('Failed to start direct chat:', err);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-cyan-600/30 transition-transform active:scale-95 shrink-0"
                    title={`Send message to @${targetUser.username}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {displayConversations.length === 0 && matchedUsers.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center text-slate-500">
              <Sparkles className="w-5 h-5 text-cyan-400" />
            </div>
            <p className="text-xs text-slate-400">No conversations found</p>
            <span className="text-[11px] text-slate-500">
              Try searching by @username or begin a new mindful thread.
            </span>
          </div>
        ) : (
          displayConversations.map((conv: Conversation) => {
            const isActive = conv.id === activeConversationId;
            const counterparty = conv.participants.find(
              (p) =>
                p.id !== user?.id &&
                (!user?.email || p.email?.toLowerCase() !== user.email.toLowerCase())
            ) || conv.participants.find((p) => p.id !== user?.id) || conv.participants[0];
            const presence = conv.isGroup ? undefined : counterparty?.presence;
            const displayTitle = conv.isGroup ? conv.title : (counterparty?.name || conv.title);
            const displayAvatar = conv.isGroup ? conv.avatar : (counterparty?.avatar || conv.avatar);

            return (
              <div
                key={conv.id}
                onClick={() => handleSelectConversation(conv.id)}
                className={`group relative flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-all ${getConvItemClass(isActive)}`}
              >
                <Avatar
                  src={displayAvatar}
                  name={displayTitle}
                  size="md"
                  presence={presence}
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="flex items-center gap-1.5 truncate">
                      {conv.isGroup ? (
                        <Users className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="text-sm font-semibold truncate text-slate-100 group-hover:text-white">
                        {displayTitle}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
                      {conv.pinned && <Pin className="w-3 h-3 text-cyan-400 fill-cyan-400/20" />}
                      {conv.muted && <VolumeX className="w-3 h-3 text-slate-500" />}
                      <span className="text-[11px] font-normal tabular-nums">
                        {formatTimestamp(conv.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-slate-400 truncate leading-relaxed flex items-center gap-1.5 min-w-0">
                      {/* WhatsApp-style ticks: single grey for sent, double grey for delivered, double red for read directly in chat list preview */}
                      {conv.lastMessage && conv.lastMessage.senderId === user?.id && (
                        <span className="shrink-0">
                          <MessageStatusTicks
                            status={conv.lastMessage.status}
                            size="xs"
                            showSendingClock={true}
                          />
                        </span>
                      )}
                      <span className="truncate">
                        {conv.lastMessage?.text || conv.topic || 'No messages yet'}
                      </span>
                    </div>
                    <Badge count={conv.unreadCount} />
                  </div>
                </div>

                {/* Quick actions on hover */}
                <div className="absolute right-2 top-2 hidden group-hover:flex items-center gap-1 bg-slate-900/90 rounded-lg p-0.5 border border-slate-700/60 shadow-lg">
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        await togglePin(conv.id);
                      } catch (err) {
                        console.error('Failed to toggle pin:', err);
                      }
                    }}
                    className="p-1 rounded text-slate-400 hover:text-cyan-400 transition-colors"
                    title={conv.pinned ? 'Unpin thread' : 'Pin thread'}
                    aria-label="Pin conversation"
                  >
                    <Pin className={`w-3 h-3 ${conv.pinned ? 'text-cyan-400 fill-cyan-400' : ''}`} />
                  </button>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        await toggleMute(conv.id);
                      } catch (err) {
                        console.error('Failed to toggle mute:', err);
                      }
                    }}
                    className="p-1 rounded text-slate-400 hover:text-amber-400 transition-colors"
                    title={conv.muted ? 'Unmute' : 'Mute'}
                    aria-label="Mute conversation"
                  >
                    <VolumeX className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Mindful Pace Footer Tip */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40 dark:bg-zinc-950/40 text-[11px] text-slate-400 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>Mindful Connection</span>
        </span>
        <span className="text-slate-400">Zero urgency pressure</span>
      </div>
    </aside>
  );
};

import React, { useState, useEffect } from 'react';
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Video,
  VideoOff,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Search,
  Sparkles,
  X,
  UserCheck
} from 'lucide-react';
import { User, Message } from '../types';
import { Avatar } from './common/Avatar';
import { chatService, verificationService } from '../services';
import { useAuth, useChat } from '../hooks';
import { webrtcService } from '../services/firebase/webrtcService';

interface CallsViewProps {
  currentUser: User;
}

export const CallsView: React.FC<CallsViewProps> = ({ currentUser }) => {
  const { theme } = useAuth();
  const { startDirectChat } = useChat();
  const [callRecords, setCallRecords] = useState<Message[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'missed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isNewCallModalOpen, setIsNewCallModalOpen] = useState(false);
  const [registeredContacts, setRegisteredContacts] = useState<User[]>([]);

  // Subscribe to real-time call records
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    const unsubscribe = chatService.subscribeToCallRecords(currentUser.id, (calls) => {
      if (isMounted) {
        setCallRecords(calls);
        setIsLoading(false);
      }
    });

    // Also load contacts for "New Call" dialer/picker
    verificationService.getServerUsers().then((users) => {
      if (isMounted && Array.isArray(users)) {
        setRegisteredContacts(users.filter((u) => u.id !== currentUser.id && u.email !== currentUser.email));
      }
    }).catch(() => {});

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [currentUser.id, currentUser.email]);

  const formatDuration = (seconds?: number): string => {
    if (!seconds || seconds <= 0) return '';
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;
  };

  const formatCallTimestamp = (isoDate: string): string => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (isToday) {
      return `Today, ${timeStr}`;
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return `Yesterday, ${timeStr}`;
    }

    return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${timeStr}`;
  };

  const handleStartCallWithUser = async (targetUser: User, type: 'voice' | 'video', existingConvId?: string) => {
    setIsNewCallModalOpen(false);
    try {
      let convId = existingConvId;
      if (!convId) {
        const convs = await chatService.getConversations(currentUser.id);
        const existing = convs.find(
          (c) => !c.isGroup && c.participants.some((p) => p.id === targetUser.id)
        );
        if (existing) {
          convId = existing.id;
        } else {
          const newConv = await chatService.createConversation(
            {
              type: 'direct',
              title: targetUser.name,
              participants: [currentUser, targetUser],
              isGroup: false,
            },
            currentUser.id
          );
          convId = newConv.id;
        }
      }
      if (convId) {
        await webrtcService.startCall(
          convId,
          currentUser,
          {
            id: targetUser.id,
            name: targetUser.name,
            avatar: targetUser.avatar || '',
            email: targetUser.email,
            username: targetUser.username,
          },
          type
        );
      }
    } catch (err) {
      console.error('[MINDO Calls] Failed to initiate call:', err);
    }
  };

  // Filter call logs
  const filteredCalls = callRecords.filter((msg) => {
    if (!msg.callInfo) return false;
    const isMissed = msg.callInfo.status === 'missed' || msg.callInfo.status === 'declined' || msg.callInfo.status === 'cancelled';
    if (filterMode === 'missed' && !isMissed) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const isMyCall = msg.callInfo.callerId === currentUser.id;
      const otherName = isMyCall ? msg.callInfo.calleeName : msg.callInfo.callerName;
      return (
        otherName.toLowerCase().includes(q) ||
        msg.callInfo.type.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Modal contact filter
  const filteredContacts = registeredContacts.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      c.name.toLowerCase().includes(q) ||
      c.username?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q)
    );
  });

  const getContainerClass = () => {
    if (theme === 'light') return 'bg-white text-slate-900';
    if (theme === 'dark') return 'bg-black text-white';
    return 'bg-slate-950/60 dark:bg-black/60 text-slate-100';
  };

  const getHeaderClass = () => {
    if (theme === 'light') return 'bg-white border-b border-slate-200';
    if (theme === 'dark') return 'bg-black border-b border-zinc-900';
    return 'bg-slate-900/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-slate-800/80';
  };

  const getCardClass = () => {
    if (theme === 'light') return 'bg-white hover:bg-slate-50 border-b border-slate-100';
    if (theme === 'dark') return 'bg-black hover:bg-zinc-900/50 border-b border-zinc-900';
    return 'bg-slate-900/40 hover:bg-slate-800/50 border-b border-slate-800/60';
  };

  const getFilterBtnClass = (active: boolean) => {
    if (theme === 'light') {
      return active
        ? 'bg-slate-900 text-white font-semibold shadow-xs'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100';
    }
    if (theme === 'dark') {
      return active
        ? 'bg-zinc-800 text-white font-semibold shadow-xs'
        : 'text-zinc-400 hover:text-white hover:bg-zinc-900';
    }
    return active
      ? 'bg-cyan-600/30 text-cyan-300 font-semibold border border-cyan-500/40 shadow-xs'
      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60';
  };

  return (
    <div className={`flex-1 flex flex-col h-full overflow-hidden select-none ${getContainerClass()}`}>
      {/* Calls Top Header (WhatsApp Android Style) */}
      <div className={`px-4 sm:px-6 py-3.5 shrink-0 flex flex-col gap-3 ${getHeaderClass()}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              theme === 'light'
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
            }`}>
              <PhoneCall className="w-4 h-4" />
            </div>
            <div>
              <h2 className={`text-base font-bold tracking-tight ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
                Calls
              </h2>
              <p className="text-[11px] text-slate-400">
                Recent audio and video calls
              </p>
            </div>
          </div>

          {/* Quick Start Call Button */}
          <button
            type="button"
            onClick={() => setIsNewCallModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 shadow-sm cursor-pointer ${
              theme === 'light'
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : theme === 'dark'
                ? 'bg-blue-600 hover:bg-blue-500 text-white'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/30'
            }`}
            title="Start new voice or video call"
            aria-label="Start new call"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Call</span>
          </button>
        </div>

        {/* Filter Bar: All vs Missed & Search Input */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className={`flex items-center p-1 rounded-xl text-xs ${
            theme === 'light'
              ? 'bg-slate-100 border border-slate-200'
              : theme === 'dark'
              ? 'bg-zinc-900 border border-zinc-800'
              : 'bg-slate-950/80 border border-slate-800/80'
          }`}>
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1 rounded-lg transition-all ${getFilterBtnClass(filterMode === 'all')}`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('missed')}
              className={`px-3 py-1 rounded-lg transition-all ${getFilterBtnClass(filterMode === 'missed')}`}
            >
              Missed
            </button>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search call logs..."
              className={`w-full text-xs pl-8 pr-3 py-1.5 rounded-xl border outline-none transition-all ${
                theme === 'light'
                  ? 'bg-slate-100 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400'
                  : theme === 'dark'
                  ? 'bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-zinc-700'
                  : 'bg-slate-950/80 border-slate-800/80 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Call Logs Feed */}
      <div className="flex-1 overflow-y-auto divide-y divide-transparent">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-slate-400">
            <Sparkles className="w-6 h-6 animate-pulse text-cyan-400" />
            <span className="text-xs font-medium">Syncing call records from Firebase...</span>
          </div>
        ) : filteredCalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-72 text-center p-6 gap-3 select-none">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
              theme === 'light'
                ? 'bg-slate-100 text-slate-400 border border-slate-200'
                : 'bg-slate-900/80 text-cyan-400 border border-cyan-500/20 shadow-lg shadow-cyan-950/30'
            }`}>
              <PhoneOff className="w-7 h-7" />
            </div>
            <h3 className={`text-sm font-bold ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
              {filterMode === 'missed' ? 'No missed calls' : 'No call history yet'}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              {filterMode === 'missed'
                ? 'You have answered all incoming calls or have no missed call logs.'
                : 'When you make or receive voice or video calls in MINDO, your recent call records will appear here.'}
            </p>
            {filterMode === 'all' && (
              <button
                type="button"
                onClick={() => setIsNewCallModalOpen(true)}
                className={`mt-2 px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm ${
                  theme === 'light'
                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                    : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/30'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Start a Call</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-800/30">
            {filteredCalls.map((msg) => {
              const call = msg.callInfo!;
              const isMyCall = call.callerId === currentUser.id;
              const isMissed = call.status === 'missed' || call.status === 'declined' || call.status === 'cancelled';
              const isVideo = call.type === 'video';

              // Counterparty user info
              const counterpartyName = isMyCall ? call.calleeName : call.callerName;
              const counterpartyAvatar = isMyCall ? call.calleeAvatar : call.callerAvatar;
              const counterpartyId = isMyCall ? call.calleeId : call.callerId;

              const targetContact = registeredContacts.find((c) => c.id === counterpartyId) || {
                id: counterpartyId,
                name: counterpartyName,
                avatar: counterpartyAvatar || '',
                username: '',
                email: '',
                presence: 'offline' as const,
                joinedAt: '',
              };

              return (
                <div
                  key={msg.id}
                  className={`flex items-center justify-between px-4 sm:px-6 py-3.5 transition-colors ${getCardClass()}`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Counterparty Avatar */}
                    <Avatar
                      src={counterpartyAvatar}
                      name={counterpartyName}
                      size="md"
                      presence={targetContact.presence}
                    />

                    {/* Contact Name & Direction/Duration */}
                    <div className="flex flex-col min-w-0">
                      <span className={`text-sm font-semibold truncate ${
                        isMissed
                          ? 'text-rose-500 font-bold'
                          : theme === 'light'
                          ? 'text-slate-900'
                          : 'text-white'
                      }`}>
                        {counterpartyName}
                      </span>

                      {/* Direction Icon, Timestamp, Duration */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                        {isMissed ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : isMyCall ? (
                          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        )}

                        <span className="truncate">
                          {formatCallTimestamp(msg.timestamp)}
                        </span>

                        {call.durationSeconds && call.durationSeconds > 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`font-semibold ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                              {formatDuration(call.durationSeconds)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-400 font-medium">
                              {isMyCall ? 'No answer' : 'Missed'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* One-Tap Callback Action Button (WhatsApp Style) */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartCallWithUser(targetContact, call.type, msg.conversationId)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-95 shadow-sm cursor-pointer ${
                        theme === 'light'
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                          : theme === 'dark'
                          ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-800'
                          : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30'
                      }`}
                      title={`Call back ${counterpartyName} with ${call.type}`}
                      aria-label={`Call back ${counterpartyName}`}
                    >
                      {isVideo ? (
                        <Video className="w-4 h-4 text-teal-400" />
                      ) : (
                        <Phone className="w-4 h-4 text-cyan-400" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* NEW CALL CONTACT PICKER MODAL */}
      {isNewCallModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setIsNewCallModalOpen(false)}
        >
          <div
            className={`w-full max-w-md rounded-2xl p-5 shadow-2xl border space-y-4 max-h-[85vh] flex flex-col ${
              theme === 'light'
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-5 h-5 text-cyan-400" />
                <h3 className="text-base font-bold text-white">Start a New Call</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewCallModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input in modal */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search registered minds..."
                className={`w-full text-xs pl-9 pr-3 py-2 rounded-xl border outline-none ${
                  theme === 'light'
                    ? 'bg-slate-100 border-slate-200 text-slate-900'
                    : 'bg-slate-950 border-slate-800 text-white'
                }`}
              />
            </div>

            {/* Contacts list */}
            <div className="flex-1 overflow-y-auto space-y-2 min-h-[200px]">
              {filteredContacts.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-center text-xs text-slate-400">
                  <UserCheck className="w-8 h-8 mb-1.5 opacity-40" />
                  <span>No contacts found.</span>
                </div>
              ) : (
                filteredContacts.map((contact) => (
                  <div
                    key={contact.id}
                    className={`flex items-center justify-between p-2.5 rounded-xl transition-all ${
                      theme === 'light'
                        ? 'hover:bg-slate-100'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={contact.avatar}
                        name={contact.name}
                        size="sm"
                        presence={contact.presence}
                      />
                      <div className="min-w-0 flex flex-col text-left">
                        <span className={`text-xs font-semibold truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {contact.name}
                        </span>
                        <span className="text-[11px] text-slate-400 truncate">
                          @{contact.username || contact.email.split('@')[0]}
                        </span>
                      </div>
                    </div>

                    {/* Voice & Video Call Action Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartCallWithUser(contact, 'voice')}
                        className="w-8 h-8 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-400 flex items-center justify-center transition-colors"
                        title={`Voice call ${contact.name}`}
                        aria-label="Voice call"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartCallWithUser(contact, 'video')}
                        className="w-8 h-8 rounded-lg bg-teal-600/20 hover:bg-teal-600/40 text-teal-400 flex items-center justify-center transition-colors"
                        title={`Video call ${contact.name}`}
                        aria-label="Video call"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

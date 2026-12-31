import React, { useState, useEffect } from 'react';
import { AppHeader } from '../components/AppHeader';
import { Navigation } from '../components/Navigation';
import { Sidebar } from '../components/Sidebar';
import { MainContent } from '../components/MainContent';
import { ProfilePanel } from '../components/ProfilePanel';
import { CommunityView } from '../components/CommunityView';
import { StatusSanctuaryView } from '../components/StatusSanctuaryView';
import { CallsView } from '../components/CallsView';
import { SettingsPage } from './Settings';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { IncomingCallModal } from '../components/IncomingCallModal';
import { ActiveCallModal } from '../components/ActiveCallModal';
import { webrtcService, CallSession } from '../services/firebase/webrtcService';
import { useChat, useResponsive, useAuth } from '../hooks';
import { verificationService } from '../services';
import { User } from '../types';
import { MessageSquare, Users, Sparkles } from 'lucide-react';

export const Home: React.FC = () => {
  const { createNewConversation, activeTab, startDirectChat, setActiveTab, activeConversationId } = useChat();
  const { isMobile } = useResponsive();
  const { user, theme } = useAuth();

  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [newChatType, setNewChatType] = useState<'direct' | 'space'>('direct');
  const [serverUsers, setServerUsers] = useState<User[]>([]);

  // Subscribe to real-time WebRTC active call state (caller and callee)
  useEffect(() => {
    const unsub = webrtcService.subscribeCallState((call) => {
      setActiveCall(call);
    });
    return () => unsub();
  }, []);

  // Start real-time WebRTC incoming call listener for logged-in user
  useEffect(() => {
    if (!user?.id) return;
    webrtcService.startIncomingCallListener(user);
    const unsub = webrtcService.subscribeIncomingCall((call) => {
      setIncomingCall(call);
    });
    return () => {
      webrtcService.stopIncomingCallListener();
      unsub();
    };
  }, [user?.id, user?.email, user?.username]);

  useEffect(() => {
    verificationService.getServerUsers().then((list) => {
      if (Array.isArray(list)) setServerUsers(list);
    }).catch(() => {});
  }, []);

  const [newChatTitle, setNewChatTitle] = useState('');
  const [newChatTopic, setNewChatTopic] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleOpenNewChat = () => {
    setNewChatTitle('');
    setNewChatTopic('');
    setNewChatType('direct');
    setIsNewChatModalOpen(true);
  };

  const handleCreateChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatTitle.trim()) return;

    setIsCreating(true);
    try {
      if (newChatType === 'direct') {
        const clean = newChatTitle.trim().toLowerCase().replace(/^@/, '');
        const matched = serverUsers.find(
          (u) =>
            u.username?.toLowerCase() === clean ||
            u.name?.toLowerCase() === clean ||
            u.email?.toLowerCase() === clean
        );
        if (matched) {
          await startDirectChat(matched);
          setIsNewChatModalOpen(false);
          return;
        }
      }
      await createNewConversation(
        newChatTitle.trim(),
        newChatType === 'space'
      );
      setIsNewChatModalOpen(false);
    } catch (err) {
      console.error('Failed to create new conversation:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const getRootBgClass = () => {
    if (theme === 'light') return 'bg-white text-slate-900';
    if (theme === 'dark') return 'bg-black text-white';
    return 'bg-slate-950 dark:bg-black text-slate-100'; // Original MINDO mode untouched
  };

  return (
    <div className={`flex flex-col h-full w-full max-w-full overflow-hidden ${getRootBgClass()}`}>
      {/* 1. AppHeader (Top Bar Contract: Brand with Cyan/Turquoise Logo, Status, Theme Cycle, Actions) */}
      {/* On mobile when inside an active chat, hide AppHeader so the chat conversation header gets the full viewport without duplicate stacked headers */}
      {(!isMobile || !activeConversationId || activeTab !== 'chats') && (
        <AppHeader onOpenNewChat={handleOpenNewChat} />
      )}

      {/* 2. Main Application Body */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Navigation Rail (Desktop) */}
        {!isMobile && <Navigation />}

        {/* View Routing: Settings vs Community Follow vs Status Sanctuary vs Messaging Workspace */}
        {activeTab === 'settings' ? (
          <SettingsPage />
        ) : activeTab === 'community' && user ? (
          <CommunityView
            currentUser={user}
            onStartDirectChat={(targetUser) => {
              startDirectChat(targetUser);
              setActiveTab('chats');
            }}
          />
        ) : activeTab === 'status' && user ? (
          <StatusSanctuaryView currentUser={user} />
        ) : activeTab === 'calls' && user ? (
          <CallsView currentUser={user} />
        ) : isMobile ? (
          /* Mobile Single-Screen Routing: Never mount Sidebar and Conversation screen simultaneously */
          activeConversationId ? (
            <MainContent onOpenNewChat={handleOpenNewChat} />
          ) : (
            <Sidebar onOpenNewChat={handleOpenNewChat} />
          )
        ) : (
          /* Desktop / Tablet: Dual-Pane Split View */
          <>
            <Sidebar onOpenNewChat={handleOpenNewChat} />
            <MainContent onOpenNewChat={handleOpenNewChat} />
          </>
        )}

        {/* Profile / Thread Details Drawer */}
        <ProfilePanel />
      </div>

      {/* 3. Mobile Bottom Tab Navigation */}
      {isMobile && <Navigation />}

      {/* 4. New Mindful Conversation / Space Modal */}
      <Modal
        isOpen={isNewChatModalOpen}
        onClose={() => setIsNewChatModalOpen(false)}
        title="Start a Mindful Conversation"
        description="Connect minds with intentional dialogue and empathetic space."
      >
        <form onSubmit={handleCreateChat} className="flex flex-col gap-4">
          {/* Conversation Type Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setNewChatType('direct')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                newChatType === 'direct'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Direct Connection</span>
            </button>
            <button
              type="button"
              onClick={() => setNewChatType('space')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                newChatType === 'space'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Mindful Space</span>
            </button>
          </div>

          <Input
            label={newChatType === 'direct' ? 'Contact Name or Handle' : 'Space Name'}
            placeholder={newChatType === 'direct' ? 'e.g., jahir1223 or Aria Thorne' : 'e.g., Quiet Creative Reflections'}
            value={newChatTitle}
            onChange={(e) => setNewChatTitle(e.target.value)}
            required={newChatType !== 'direct'}
            autoFocus
          />

          {newChatType === 'direct' && serverUsers.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                Or select an active mind directly:
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                {serverUsers
                  .filter((u) => u.id !== user?.id && u.email !== user?.email)
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        startDirectChat(u);
                        setIsNewChatModalOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-all hover:border-cyan-500/50"
                    >
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      <span>{u.name}</span>
                      <span className="text-[10px] text-cyan-400 font-mono">@{u.username}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          <Input
            label="Intention / Focus Topic"
            placeholder="What shared thought or question guides this thread?"
            value={newChatTopic}
            onChange={(e) => setNewChatTopic(e.target.value)}
          />

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800/80">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsNewChatModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isCreating}
              disabled={!newChatTitle.trim()}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Begin Connection
            </Button>
          </div>
        </form>
      </Modal>

      {/* 5. WebRTC Real-Time Incoming Call Modal (Reaches Callee across Phone & Desktop) */}
      {incomingCall && user && (
        <IncomingCallModal
          incomingCall={incomingCall}
          currentUser={user}
          onAnswer={() => {
            setIncomingCall(null);
            setActiveTab('chats');
          }}
          onDecline={() => {
            setIncomingCall(null);
          }}
        />
      )}

      {/* 6. WebRTC Real-Time Active Call Interface (WhatsApp/Instagram Draggable Viewport) */}
      {activeCall && user && (
        <ActiveCallModal
          activeCall={activeCall}
          currentUser={user}
          onEndCall={(dur) => webrtcService.endCall(undefined, true, dur)}
        />
      )}
    </div>
  );
};

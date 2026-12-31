import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { Conversation, Message, MessageReplyInfo, User } from '../../types';
import { sanitizeMessagePayload } from '../../security/sanitize';
import { firestoreDb, isFirebaseConfigured } from './firebaseConfig';
import { apiFetch, apiFetchJson } from '../../utils/apiBase';

export type MessageListener = (messages: Message[]) => void;
export type ConversationListener = (conversations: Conversation[]) => void;

export interface IChatService {
  getConversations(userId?: string): Promise<Conversation[]>;
  getMessages(conversationId: string, userId?: string): Promise<Message[]>;
  sendMessage(
    conversationId: string,
    text: string,
    sender: User,
    attachment?: Message['attachment'],
    replyTo?: MessageReplyInfo
  ): Promise<Message>;
  editMessage(conversationId: string, messageId: string, newText: string): Promise<Message>;
  deleteMessageForMe(conversationId: string, messageId: string, userId: string): Promise<void>;
  deleteMessageForEveryone(conversationId: string, messageId: string, userId: string): Promise<void>;
  toggleStarMessage(conversationId: string, messageId: string): Promise<boolean>;
  forwardMessage(message: Message, targetConversationIds: string[], sender: User): Promise<void>;
  createConversation(data: Partial<Conversation>, currentUserId?: string): Promise<Conversation>;
  getContacts(currentUserId?: string): Promise<User[]>;
  markAsRead(conversationId: string, currentUserId?: string): Promise<void>;
  togglePin(conversationId: string, currentUserId?: string): Promise<boolean>;
  toggleMute(conversationId: string, currentUserId?: string): Promise<boolean>;
  addReaction(conversationId: string, messageId: string, emoji: string, userId: string): Promise<void>;
  saveCallRecord(record: {
    callId: string;
    conversationId: string;
    type: 'voice' | 'video';
    callerId: string;
    callerName: string;
    callerAvatar?: string;
    calleeId: string;
    calleeName: string;
    calleeAvatar?: string;
    status: 'completed' | 'missed' | 'declined' | 'cancelled';
    durationSeconds?: number;
    timestamp?: string;
  }): Promise<Message>;
  subscribeToMessages(conversationId: string, listener: MessageListener): () => void;
  subscribeToConversations(userId: string, listener: ConversationListener): () => void;
  getAllCallRecords(userId: string): Promise<Message[]>;
  subscribeToCallRecords(userId: string, listener: (calls: Message[]) => void): () => void;
}

// Existing sample users for MINDO contact discovery and community (preserved without deletion)
export const SEED_USERS: Record<string, User> = {
  aria: {
    id: 'usr_mindo_core_1',
    name: 'Aria Thorne',
    username: 'ariathorne',
    email: 'aria@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Reflecting on creative ideas 🌿',
    presence: 'online',
    bio: 'Mindful product designer. Exploring how technology can build deeper emotional resonance.',
    phone: '+1 (555) 234-5678',
    joinedAt: '2026-01-15T08:00:00Z',
    lastSeen: new Date().toISOString(),
  },
  elena: {
    id: 'usr_elena',
    name: 'Elena Rostova',
    username: 'elena_r',
    email: 'elena@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Listening with intent 🎧',
    presence: 'online',
    bio: 'Cognitive psychologist & writer. Passionate about intentional human connection.',
    joinedAt: '2026-01-10T10:00:00Z',
    lastSeen: new Date().toISOString(),
  },
  marcus: {
    id: 'usr_marcus',
    name: 'Marcus Vance',
    username: 'marcus_v',
    email: 'marcus@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Deep in focus mode 🧘',
    presence: 'focus',
    bio: 'Systems engineer & minimalist. Building calm tools for busy minds.',
    joinedAt: '2026-02-01T12:00:00Z',
    lastSeen: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
  },
  sophia: {
    id: 'usr_sophia',
    name: 'Sophia Lin',
    username: 'sophia_lin',
    email: 'sophia@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Walking in the autumn pine woods 🌲',
    presence: 'away',
    bio: 'Poet, philosopher & product researcher. Seeking clarity over noise.',
    joinedAt: '2026-02-14T09:30:00Z',
    lastSeen: new Date(Date.now() - 1000 * 60 * 115).toISOString(),
  },
  devon: {
    id: 'usr_devon',
    name: 'Devon Lee',
    username: 'devon_design',
    email: 'devon@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Designing compassionate spaces ✨',
    presence: 'offline',
    bio: 'Design Director at Studio Humane. Believer in empathetic interaction design.',
    joinedAt: '2026-03-01T15:00:00Z',
    lastSeen: new Date(Date.now() - 1000 * 60 * 60 * 3.5).toISOString(),
  },
};

const STORAGE_USER_CONVS_PREFIX = 'mindo_user_convs_';
const STORAGE_CONV_MSGS_PREFIX = 'mindo_conv_msgs_';

class ChatService implements IChatService {
  private messageListeners: Map<string, Set<MessageListener>> = new Map();
  private conversationListeners: Map<string, Set<ConversationListener>> = new Map();
  private callListeners: Map<string, Set<(calls: Message[]) => void>> = new Map();

  constructor() {
    this.cleanLegacyDemoStorage();
  }

  /**
   * Purges old hardcoded sample conversation caches from previous sessions
   * ensuring production UI is 100% clean and isolated per user.
   */
  private cleanLegacyDemoStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.removeItem('mindo_conversations_v2');
        localStorage.removeItem('mindo_messages_v2');
        localStorage.removeItem('mindo_conversations');
        localStorage.removeItem('mindo_messages');
      }
    } catch {
      // ignore
    }
  }

  // --- Local Storage Helpers (User-Scoped) ---

  private getUserConversationsKey(userId: string): string {
    return `${STORAGE_USER_CONVS_PREFIX}${userId}`;
  }

  private getConversationMessagesKey(conversationId: string): string {
    return `${STORAGE_CONV_MSGS_PREFIX}${conversationId}`;
  }

  private loadLocalConversations(userId: string): Conversation[] {
    try {
      const raw = localStorage.getItem(this.getUserConversationsKey(userId));
      if (!raw) return [];
      const parsed: Conversation[] = JSON.parse(raw);
      // Strictly verify that the user is actually a participant
      return parsed.filter(
        (c) =>
          c.participantIds?.includes(userId) ||
          c.participants?.some((p) => p.id === userId) ||
          c.creatorId === userId
      );
    } catch {
      return [];
    }
  }

  private saveLocalConversations(userId: string, convs: Conversation[]) {
    try {
      localStorage.setItem(this.getUserConversationsKey(userId), JSON.stringify(convs));
    } catch {
      // ignore
    }
  }

  private loadLocalMessages(conversationId: string): Message[] {
    try {
      const raw = localStorage.getItem(this.getConversationMessagesKey(conversationId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private saveLocalMessages(conversationId: string, msgs: Message[]) {
    try {
      localStorage.setItem(this.getConversationMessagesKey(conversationId), JSON.stringify(msgs));
    } catch {
      // ignore
    }
  }

  private notifyConversations(userId: string, convs: Conversation[]) {
    const listeners = this.conversationListeners.get(userId);
    if (listeners) {
      listeners.forEach((l) => {
        try {
          l(convs);
        } catch (err) {
          console.error('[MINDO ChatService] Listener error:', err);
        }
      });
    }
  }

  private notifyMessages(conversationId: string, msgs: Message[]) {
    const listeners = this.messageListeners.get(conversationId);
    if (listeners) {
      listeners.forEach((l) => {
        try {
          l(msgs);
        } catch (err) {
          console.error('[MINDO ChatService] Message listener error:', err);
        }
      });
    }
  }

  // --- Subscription Methods ---

  subscribeToConversations(userId: string, listener: ConversationListener): () => void {
    if (!userId) return () => {};

    // 1. Real Firestore onSnapshot if configured
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const convsRef = collection(firestoreDb, 'conversations');
        const q = query(
          convsRef,
          where('participantIds', 'array-contains', userId),
          orderBy('updatedAt', 'desc')
        );
        const unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            const list = snapshot.docs.map((docSnap) => ({
              id: docSnap.id,
              ...(docSnap.data() as Omit<Conversation, 'id'>),
            }));
            listener(list);
          },
          (err) => {
            console.warn('[MINDO Firestore] Conversation listener fallback:', err);
            // Fallback to local store on permission/index error
            listener(this.loadLocalConversations(userId));
          }
        );
        return unsubscribe;
      } catch (err) {
        console.warn('[MINDO Firestore] Subscription error:', err);
      }
    }

    // 2. In-memory / Local storage subscription
    if (!this.conversationListeners.has(userId)) {
      this.conversationListeners.set(userId, new Set());
    }
    this.conversationListeners.get(userId)!.add(listener);

    // Initial emit
    listener(this.loadLocalConversations(userId));

    // 3. Cross-Device Server Polling Synchronization (Enables Browser <-> Android Sync)
    const pollServerConvs = async () => {
      try {
        const res = await apiFetch(`/api/chat/conversations/${encodeURIComponent(userId)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.conversations)) {
            const serverList: Conversation[] = (data.conversations as Conversation[]).sort((a, b) => {
              if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
              return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
            });
            this.saveLocalConversations(userId, serverList);
            listener(serverList);
          }
        }
      } catch {
        // network poll retry on next tick
      }
    };

    pollServerConvs();
    const interval = setInterval(pollServerConvs, 1500);

    return () => {
      clearInterval(interval);
      this.conversationListeners.get(userId)?.delete(listener);
    };
  }

  subscribeToMessages(conversationId: string, listener: MessageListener): () => void {
    if (!conversationId) return () => {};

    // 1. Real Firestore onSnapshot if configured
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const msgsRef = collection(firestoreDb, 'conversations', conversationId, 'messages');
        const q = query(msgsRef, orderBy('timestamp', 'asc'));
        const unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            const list = snapshot.docs.map((docSnap) => ({
              id: docSnap.id,
              ...(docSnap.data() as Omit<Message, 'id'>),
            }));
            listener(list);
          },
          (err) => {
            console.warn('[MINDO Firestore] Message listener fallback:', err);
            listener(this.loadLocalMessages(conversationId));
          }
        );
        return unsubscribe;
      } catch (err) {
        console.warn('[MINDO Firestore] Message subscribe error:', err);
      }
    }

    // 2. In-memory / Local storage subscription
    if (!this.messageListeners.has(conversationId)) {
      this.messageListeners.set(conversationId, new Set());
    }
    this.messageListeners.get(conversationId)!.add(listener);

    // Initial emit
    listener(this.loadLocalMessages(conversationId));

    // 3. Cross-Device Server Message Stream Polling
    const pollServerMsgs = async () => {
      try {
        const res = await apiFetch(`/api/chat/messages/${encodeURIComponent(conversationId)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.messages)) {
            const serverMsgs = (data.messages as Message[]).sort(
              (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            );
            const localMsgs = this.loadLocalMessages(conversationId);
            if (serverMsgs.length !== localMsgs.length || JSON.stringify(serverMsgs) !== JSON.stringify(localMsgs)) {
              this.saveLocalMessages(conversationId, serverMsgs);
              listener(serverMsgs);
            }
          }
        }
      } catch {
        // network poll retry on next tick
      }
    };

    pollServerMsgs();
    const interval = setInterval(pollServerMsgs, 1000);

    return () => {
      clearInterval(interval);
      this.messageListeners.get(conversationId)?.delete(listener);
    };
  }

  // --- Core Chat Methods (User-Scoped & Authenticated) ---

  async getConversations(userId?: string): Promise<Conversation[]> {
    if (!userId) return [];

    // 1. Query Firestore for user's conversations
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const convsRef = collection(firestoreDb, 'conversations');
        const q = query(
          convsRef,
          where('participantIds', 'array-contains', userId),
          orderBy('updatedAt', 'desc')
        );
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          return snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<Conversation, 'id'>),
          }));
        }
      } catch (err) {
        console.warn('[MINDO Firestore] getConversations fallback:', err);
      }
    }

    // 2. Query Authoritative Cross-Device Server
    try {
      const res = await apiFetch(`/api/chat/conversations/${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.conversations)) {
          const sorted = (data.conversations as Conversation[]).sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
          });
          this.saveLocalConversations(userId, sorted);
          return sorted;
        }
      }
    } catch {
      // server offline fallback
    }

    // 3. Local user-scoped storage fallback
    const list = this.loadLocalConversations(userId);
    return list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }

  async getMessages(conversationId: string, userId?: string): Promise<Message[]> {
    if (!conversationId) return [];

    // 1. Query Firestore for real messages
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const msgsRef = collection(firestoreDb, 'conversations', conversationId, 'messages');
        const q = query(msgsRef, orderBy('timestamp', 'asc'));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const list = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<Message, 'id'>),
          }));
          return list;
        }
      } catch (err) {
        console.warn('[MINDO Firestore] getMessages fallback:', err);
      }
    }

    // 2. Query Authoritative Cross-Device Server
    try {
      const res = await apiFetch(`/api/chat/messages/${encodeURIComponent(conversationId)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.messages)) {
          const sorted = (data.messages as Message[]).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          this.saveLocalMessages(conversationId, sorted);
          if (userId) {
            return sorted.filter((m) => !m.deletedForUsers?.includes(userId));
          }
          return sorted;
        }
      }
    } catch {
      // fallback
    }

    // 3. Local store
    const msgs = this.loadLocalMessages(conversationId);
    if (userId) {
      return msgs.filter((m) => !m.deletedForUsers?.includes(userId));
    }
    return msgs;
  }

  async getContacts(currentUserId?: string): Promise<User[]> {
    // 1. Check Server Registered Accounts (users-db.json)
    try {
      const res = await apiFetch('/api/auth/users');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.users) && data.users.length > 0) {
          const filtered = data.users.filter((u: User) => u.id !== currentUserId && u.email !== currentUserId);
          if (filtered.length > 0) {
            return filtered;
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Check Firestore for registered user accounts
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const usersRef = collection(firestoreDb, 'users');
        const snapshot = await getDocs(usersRef);
        if (!snapshot.empty) {
          const remoteUsers = snapshot.docs
            .map((d) => d.data() as User)
            .filter((u) => u.id !== currentUserId);
          if (remoteUsers.length > 0) {
            return remoteUsers;
          }
        }
      } catch (err) {
        console.warn('[MINDO Firestore] getContacts fallback:', err);
      }
    }

    // 3. Return foundation contacts (excluding current user to avoid self-chat)
    return Object.values(SEED_USERS).filter((u) => u.id !== currentUserId);
  }

  async sendMessage(
    conversationId: string,
    text: string,
    sender: User,
    attachment?: Message['attachment'],
    replyTo?: MessageReplyInfo
  ): Promise<Message> {
    const { safeText } = sanitizeMessagePayload(text || '');
    if (!safeText && !attachment) {
      throw new Error('Message content or attachment is required.');
    }

    const newMessage: Message = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId,
      senderId: sender.id,
      senderName: sender.name,
      senderAvatar: sender.avatar,
      text: safeText || (attachment ? `Shared ${attachment.type}: ${attachment.name}` : ''),
      attachment,
      replyTo,
      timestamp: new Date().toISOString(),
      status: 'sent', // Starts as single tick
    };

    // 1. Save to Firestore if available
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const msgDocRef = doc(firestoreDb, 'conversations', conversationId, 'messages', newMessage.id);
        await setDoc(msgDocRef, newMessage);

        const convDocRef = doc(firestoreDb, 'conversations', conversationId);
        await updateDoc(convDocRef, {
          lastMessage: newMessage,
          updatedAt: newMessage.timestamp,
        });
      } catch (err) {
        console.warn('[MINDO Firestore] sendMessage fallback:', err);
      }
    }

    // 2. Dispatch to Authoritative Cross-Device Server Gateway FIRST (fail closed if server/Firestore rejects)
    const serverRes = await apiFetchJson<{ success: boolean; message?: Message }>(
      '/api/chat/messages',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, message: newMessage }),
      },
      'Failed to send message. Database may be unavailable.'
    );
    const savedMessage: Message = serverRes.message || newMessage;

    // 3. Persist local cache after authoritative server confirmation
    const msgs = this.loadLocalMessages(conversationId);
    const idx = msgs.findIndex((m) => m.id === savedMessage.id);
    if (idx !== -1) msgs[idx] = savedMessage;
    else msgs.push(savedMessage);
    this.saveLocalMessages(conversationId, msgs);
    this.notifyMessages(conversationId, msgs);

    // Update conversation lastMessage cache
    const userConvs = this.loadLocalConversations(sender.id);
    const cIdx = userConvs.findIndex((c) => c.id === conversationId);
    if (cIdx !== -1) {
      userConvs[cIdx] = {
        ...userConvs[cIdx],
        lastMessage: savedMessage,
        updatedAt: savedMessage.timestamp,
      };
      this.saveLocalConversations(sender.id, userConvs);
      this.notifyConversations(sender.id, userConvs);
    }

    return savedMessage;
  }

  async saveCallRecord(record: {
    callId: string;
    conversationId: string;
    type: 'voice' | 'video';
    callerId: string;
    callerName: string;
    callerAvatar?: string;
    calleeId: string;
    calleeName: string;
    calleeAvatar?: string;
    status: 'completed' | 'missed' | 'declined' | 'cancelled';
    durationSeconds?: number;
    timestamp?: string;
  }): Promise<Message> {
    const callTime = record.timestamp || new Date().toISOString();
    const isMissed = record.status === 'missed' || record.status === 'declined' || record.status === 'cancelled';
    const durationSeconds = Math.max(0, record.durationSeconds || 0);

    const formatDuration = (sec: number): string => {
      if (sec < 60) return `${sec}s`;
      const mins = Math.floor(sec / 60);
      const remSec = sec % 60;
      return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
    };

    const durationText = durationSeconds > 0 ? formatDuration(durationSeconds) : '';
    const text = isMissed
      ? `Missed ${record.type} call`
      : `${record.type === 'video' ? 'Video' : 'Voice'} call${durationText ? ` (${durationText})` : ''}`;

    const callMessage: Message = {
      id: `call_${record.callId}`,
      conversationId: record.conversationId,
      senderId: record.callerId,
      senderName: record.callerName,
      senderAvatar: record.callerAvatar || '',
      text,
      timestamp: callTime,
      status: 'read',
      callInfo: {
        callId: record.callId,
        type: record.type,
        callerId: record.callerId,
        callerName: record.callerName,
        callerAvatar: record.callerAvatar,
        calleeId: record.calleeId,
        calleeName: record.calleeName,
        calleeAvatar: record.calleeAvatar,
        status: record.status,
        durationSeconds,
        timestamp: callTime,
      },
    };

    // 1. Save to Firestore if configured
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const msgDocRef = doc(firestoreDb, 'conversations', record.conversationId, 'messages', callMessage.id);
        await setDoc(msgDocRef, callMessage);
        const convDocRef = doc(firestoreDb, 'conversations', record.conversationId);
        await updateDoc(convDocRef, {
          lastMessage: callMessage,
          updatedAt: callMessage.timestamp,
        });
      } catch (err) {
        console.warn('[MINDO Firestore] saveCallRecord fallback:', err);
      }
    }

    // 2. Dispatch to Server Gateway FIRST
    const serverRes = await apiFetchJson<{ success: boolean; message?: Message }>(
      '/api/chat/messages',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: record.conversationId, message: callMessage }),
      },
      'Failed to save call record.'
    );
    const savedCallMsg = serverRes.message || callMessage;

    // 3. Save to local storage cache
    const msgs = this.loadLocalMessages(record.conversationId);
    const existingIdx = msgs.findIndex((m) => m.id === savedCallMsg.id);
    if (existingIdx !== -1) {
      if (msgs[existingIdx].callInfo?.status === 'completed' && record.status !== 'completed') {
        return msgs[existingIdx];
      }
      msgs[existingIdx] = savedCallMsg;
    } else {
      msgs.push(savedCallMsg);
    }
    this.saveLocalMessages(record.conversationId, msgs);
    this.notifyMessages(record.conversationId, msgs);

    // 4. Update lastMessage on local conversation list for caller and callee
    [record.callerId, record.calleeId].forEach((uid) => {
      if (!uid) return;
      const userConvs = this.loadLocalConversations(uid);
      const cIdx = userConvs.findIndex((c) => c.id === record.conversationId);
      if (cIdx !== -1) {
        userConvs[cIdx] = {
          ...userConvs[cIdx],
          lastMessage: callMessage,
          updatedAt: callMessage.timestamp,
        };
        this.saveLocalConversations(uid, userConvs);
      }
    });

    if (record.callerId) this.notifyCallListeners(record.callerId);
    if (record.calleeId && record.calleeId !== record.callerId) this.notifyCallListeners(record.calleeId);

    return callMessage;
  }

  async getAllCallRecords(userId: string): Promise<Message[]> {
    if (!userId) return [];
    const allCalls: Message[] = [];
    const seenIds = new Set<string>();

    // 1. Scan loaded local conversations & messages
    const convs = await this.getConversations(userId);
    for (const c of convs) {
      const localMsgs = this.loadLocalMessages(c.id);
      for (const m of localMsgs) {
        if (m.callInfo && !seenIds.has(m.id)) {
          seenIds.add(m.id);
          allCalls.push(m);
        }
      }
    }

    // 2. Query Firestore conversations/{id}/messages if configured
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        for (const c of convs) {
          const msgsRef = collection(firestoreDb, 'conversations', c.id, 'messages');
          const snapshot = await getDocs(msgsRef);
          snapshot.docs.forEach((docSnap) => {
            const m = { id: docSnap.id, ...(docSnap.data() as Omit<Message, 'id'>) };
            if (m.callInfo && !seenIds.has(m.id)) {
              seenIds.add(m.id);
              allCalls.push(m);
            }
          });
        }
      } catch (err) {
        console.warn('[MINDO Firestore] getAllCallRecords fallback:', err);
      }
    }

    // Sort newest first
    return allCalls.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  subscribeToCallRecords(userId: string, listener: (calls: Message[]) => void): () => void {
    if (!userId) return () => {};
    if (!this.callListeners.has(userId)) {
      this.callListeners.set(userId, new Set());
    }
    this.callListeners.get(userId)!.add(listener);

    // Initial emit
    this.getAllCallRecords(userId).then(listener).catch(() => {});

    // Periodic sync poll for calls from other devices
    const interval = setInterval(() => {
      this.getAllCallRecords(userId).then(listener).catch(() => {});
    }, 3000);

    return () => {
      clearInterval(interval);
      this.callListeners.get(userId)?.delete(listener);
    };
  }

  private notifyCallListeners(userId: string) {
    if (!userId) return;
    const listeners = this.callListeners.get(userId);
    if (listeners && listeners.size > 0) {
      this.getAllCallRecords(userId).then((calls) => {
        listeners.forEach((l) => {
          try {
            l(calls);
          } catch (err) {
            console.error('[MINDO ChatService] Call listener error:', err);
          }
        });
      }).catch(() => {});
    }
  }

  async createConversation(data: Partial<Conversation>, currentUserId?: string): Promise<Conversation> {
    const creatorId = currentUserId || data.creatorId || 'usr_unknown';
    const participants = data.participants || [];
    const participantIds = data.participantIds || participants.map((p) => p.id);
    if (!participantIds.includes(creatorId)) {
      participantIds.push(creatorId);
    }

    const newConv: Conversation = {
      id: data.id || `conv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: data.type || 'direct',
      title: data.title || 'Mindful Thread',
      avatar: data.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      isGroup: Boolean(data.isGroup),
      participants,
      creatorId,
      participantIds,
      unreadCount: 0,
      pinned: false,
      muted: false,
      topic: data.topic || 'Mindful dialogue',
      mindfulPace: true,
      updatedAt: new Date().toISOString(),
    };

    // 1. Save to Firestore if available
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const convDocRef = doc(firestoreDb, 'conversations', newConv.id);
        await setDoc(convDocRef, newConv);
      } catch (err) {
        console.warn('[MINDO Firestore] createConversation fallback:', err);
      }
    }

    // 2. Dispatch to Authoritative Cross-Device Server Gateway FIRST
    const serverRes = await apiFetchJson<{ success: boolean; conversation?: Conversation }>(
      '/api/chat/conversations',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation: newConv, userId: creatorId }),
      },
      'Failed to create conversation.'
    );
    const savedConv = serverRes.conversation || newConv;

    // 3. Save locally for caller after server confirmation
    participantIds.forEach((pid) => {
      const userConvs = this.loadLocalConversations(pid);
      if (!userConvs.some((c) => c.id === savedConv.id)) {
        userConvs.unshift(savedConv);
        this.saveLocalConversations(pid, userConvs);
        this.notifyConversations(pid, userConvs);
      }
    });

    this.saveLocalMessages(savedConv.id, []);
    return savedConv;
  }

  async markAsRead(conversationId: string, currentUserId?: string): Promise<void> {
    if (!conversationId) return;

    try {
      await apiFetch('/api/chat/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, userId: currentUserId }),
      });
    } catch {
      return;
    }

    if (currentUserId) {
      const userConvs = this.loadLocalConversations(currentUserId);
      const conv = userConvs.find((c) => c.id === conversationId);
      if (conv && conv.unreadCount > 0) {
        conv.unreadCount = 0;
        this.saveLocalConversations(currentUserId, userConvs);
        this.notifyConversations(currentUserId, userConvs);
      }
    }

    const msgs = this.loadLocalMessages(conversationId);
    let changed = false;
    msgs.forEach((m) => {
      if ((!currentUserId || m.senderId !== currentUserId) && m.status !== 'read') {
        m.status = 'read';
        changed = true;
      }
    });

    if (changed) {
      this.saveLocalMessages(conversationId, msgs);
      this.notifyMessages(conversationId, msgs);
    }
  }

  async togglePin(conversationId: string, currentUserId?: string): Promise<boolean> {
    if (!currentUserId) return false;
    const userConvs = this.loadLocalConversations(currentUserId);
    const conv = userConvs.find((c) => c.id === conversationId);
    const nextPinned = conv ? !conv.pinned : true;

    const serverRes = await apiFetchJson<{ success: boolean; pinned: boolean }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/preferences`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: nextPinned }),
      },
      'Failed to update conversation pin state.'
    );

    if (conv) {
      conv.pinned = serverRes.pinned;
      userConvs.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
      this.saveLocalConversations(currentUserId, userConvs);
      this.notifyConversations(currentUserId, userConvs);
    }
    return Boolean(serverRes.pinned);
  }

  async toggleMute(conversationId: string, currentUserId?: string): Promise<boolean> {
    if (!currentUserId) return false;
    const userConvs = this.loadLocalConversations(currentUserId);
    const conv = userConvs.find((c) => c.id === conversationId);
    const nextMuted = conv ? !conv.muted : true;

    const serverRes = await apiFetchJson<{ success: boolean; muted: boolean }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/preferences`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ muted: nextMuted }),
      },
      'Failed to update conversation mute state.'
    );

    if (conv) {
      conv.muted = serverRes.muted;
      this.saveLocalConversations(currentUserId, userConvs);
      this.notifyConversations(currentUserId, userConvs);
    }
    return Boolean(serverRes.muted);
  }

  async addReaction(
    conversationId: string,
    messageId: string,
    emoji: string,
    _userId: string
  ): Promise<void> {
    const serverRes = await apiFetchJson<{
      success: boolean;
      reactions?: Message['reactions'];
      message?: Message;
    }>(
      `/api/chat/messages/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}/reaction`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      },
      'Failed to update reaction.'
    );

    const msgs = this.loadLocalMessages(conversationId);
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      msgs[idx] = serverRes.message || { ...msgs[idx], reactions: serverRes.reactions };
      this.saveLocalMessages(conversationId, msgs);
      this.notifyMessages(conversationId, msgs);
    }
  }

  async editMessage(conversationId: string, messageId: string, newText: string): Promise<Message> {
    const { safeText } = sanitizeMessagePayload(newText);
    const serverRes = await apiFetchJson<{ success: boolean; message: Message }>(
      `/api/chat/messages/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: safeText }),
      },
      'Failed to edit message.'
    );

    const updatedMsg = serverRes.message;
    const msgs = this.loadLocalMessages(conversationId);
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      msgs[idx] = updatedMsg;
    } else {
      msgs.push(updatedMsg);
    }
    this.saveLocalMessages(conversationId, msgs);
    this.notifyMessages(conversationId, msgs);
    return updatedMsg;
  }

  async deleteMessageForMe(conversationId: string, messageId: string, userId: string): Promise<void> {
    await apiFetchJson(
      `/api/chat/messages/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}/delete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'me' }),
      },
      'Failed to delete message for you.'
    );

    const msgs = this.loadLocalMessages(conversationId).filter((m) => m.id !== messageId);
    if (userId) {
      this.saveLocalMessages(conversationId, msgs);
      this.notifyMessages(conversationId, msgs);
    }
  }

  async deleteMessageForEveryone(conversationId: string, messageId: string, _userId: string): Promise<void> {
    const serverRes = await apiFetchJson<{ success: boolean; message?: Message }>(
      `/api/chat/messages/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}/delete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'everyone' }),
      },
      'Only the sender can delete this message for everyone.'
    );

    const msgs = this.loadLocalMessages(conversationId);
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      if (serverRes.message) {
        msgs[idx] = serverRes.message;
      } else {
        msgs[idx] = {
          ...msgs[idx],
          isDeletedForEveryone: true,
          text: 'This message was deleted',
          attachment: undefined,
        };
      }
      this.saveLocalMessages(conversationId, msgs);
      this.notifyMessages(conversationId, msgs);
    }
  }

  async toggleStarMessage(conversationId: string, messageId: string): Promise<boolean> {
    const serverRes = await apiFetchJson<{ success: boolean; isStarred: boolean; message?: Message }>(
      `/api/chat/messages/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}/star`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      'Failed to update star status.'
    );

    const msgs = this.loadLocalMessages(conversationId);
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      msgs[idx] = serverRes.message || { ...msgs[idx], isStarred: serverRes.isStarred };
      this.saveLocalMessages(conversationId, msgs);
      this.notifyMessages(conversationId, msgs);
    }
    return Boolean(serverRes.isStarred);
  }

  async forwardMessage(message: Message, targetConversationIds: string[], sender: User): Promise<void> {
    for (const targetId of targetConversationIds) {
      await this.sendMessage(
        targetId,
        message.text ? `[Forwarded] ${message.text}` : '',
        sender,
        message.attachment
      );
    }
  }
}

export const chatService = new ChatService();

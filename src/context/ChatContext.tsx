import React, { createContext, useContext, useState, useEffect } from 'react';
import { Conversation, Message, MessageReplyInfo, NavTab, User } from '../types';
import { chatService } from '../services';
import { useAuth } from './AuthContext';

interface ChatContextType {
  conversations: Conversation[];
  filteredConversations: Conversation[];
  activeConversation: Conversation | null;
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  messages: Message[];
  isLoadingMessages: boolean;
  sendMessage: (
    text: string,
    attachment?: Message['attachment'],
    replyTo?: MessageReplyInfo
  ) => Promise<void>;
  editMessage: (messageId: string, newText: string) => Promise<void>;
  deleteMessageForMe: (messageId: string) => Promise<void>;
  deleteMessageForEveryone: (messageId: string) => Promise<void>;
  toggleStarMessage: (messageId: string) => Promise<boolean>;
  forwardMessage: (message: Message, targetConversationIds: string[]) => Promise<void>;
  replyingToMessage: Message | null;
  setReplyingToMessage: (msg: Message | null) => void;
  contacts: User[];
  startDirectChat: (contact: User) => Promise<void>;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isProfilePanelOpen: boolean;
  setIsProfilePanelOpen: (open: boolean) => void;
  toggleProfilePanel: () => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;
  togglePin: (id: string) => Promise<void>;
  toggleMute: (id: string) => Promise<void>;
  addReaction: (messageId: string, emoji: string) => Promise<void>;
  createNewConversation: (title: string, isGroup?: boolean) => Promise<Conversation>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<User[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>('chats');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isProfilePanelOpen, setIsProfilePanelOpen] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(true);
  const [replyingToMessage, setReplyingToMessage] = useState<Message | null>(null);

  // Subscribe to real-time conversation updates for the authenticated user
  useEffect(() => {
    if (!user?.id) {
      setConversations([]);
      setContacts([]);
      setActiveConversationId(null);
      return;
    }

    const loadInitialData = async () => {
      try {
        const [convs, contactList] = await Promise.all([
          chatService.getConversations(user.id),
          chatService.getContacts(user.id),
        ]);
        setConversations(convs);
        setContacts(contactList);

        // Only select first conversation if one actually exists for this user
        if (convs.length > 0 && !activeConversationId) {
          if (window.innerWidth >= 1024) {
            setActiveConversationId(convs[0].id);
          }
        } else if (convs.length === 0) {
          setActiveConversationId(null);
        }
      } catch (err) {
        console.error('[MINDO Chat] Failed to load user chat data', err);
      }
    };

    loadInitialData();

    // Subscribe to real-time conversation list updates for this specific user
    const unsubscribe = chatService.subscribeToConversations(user.id, (updatedList) => {
      setConversations(updatedList);
      if (updatedList.length === 0) {
        setActiveConversationId(null);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id]);

  // Subscribe to real-time message stream for the active conversation
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }

    let isMounted = true;
    setIsLoadingMessages(true);

    const load = async () => {
      try {
        const msgs = await chatService.getMessages(activeConversationId);
        if (isMounted) {
          setMessages(msgs);
        }
        await chatService.markAsRead(activeConversationId, user?.id);
      } catch (err) {
        console.error('[MINDO Chat] Failed to load messages', err);
      } finally {
        if (isMounted) {
          setIsLoadingMessages(false);
        }
      }
    };

    load();

    // Real-time listener for current conversation
    const unsubscribeMessages = chatService.subscribeToMessages(activeConversationId, (incoming) => {
      setMessages(incoming);
      // Mark read when receiving while conversation is actively open
      chatService.markAsRead(activeConversationId, user?.id);
    });

    return () => {
      isMounted = false;
      unsubscribeMessages();
    };
  }, [activeConversationId, user?.id]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || null;

  // Filter conversations by active tab and search query
  const filteredConversations = conversations.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    const cleanQ = q.startsWith('@') ? q.slice(1) : q;
    const matchesSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(cleanQ) ||
      c.topic?.toLowerCase().includes(q) ||
      c.lastMessage?.text.toLowerCase().includes(q) ||
      c.participants?.some(
        (p) =>
          p.name.toLowerCase().includes(cleanQ) ||
          p.username?.toLowerCase().includes(cleanQ) ||
          p.email?.toLowerCase().includes(cleanQ)
      );

    if (!matchesSearch) return false;

    if (activeTab === 'chats') {
      return c.type === 'direct' || c.type === 'channel';
    }
    if (activeTab === 'spaces') {
      return c.type === 'space';
    }
    return true;
  });

  const sendMessage = async (
    text: string,
    attachment?: Message['attachment'],
    replyTo?: MessageReplyInfo
  ) => {
    if (!activeConversationId || !user) return;
    try {
      await chatService.sendMessage(activeConversationId, text, user, attachment, replyTo);
      setReplyingToMessage(null);
    } catch (err) {
      console.error('[MINDO Chat] Send error:', err);
      throw err;
    }
  };

  const editMessage = async (messageId: string, newText: string) => {
    if (!activeConversationId) return;
    await chatService.editMessage(activeConversationId, messageId, newText);
  };

  const deleteMessageForMe = async (messageId: string) => {
    if (!activeConversationId || !user) return;
    await chatService.deleteMessageForMe(activeConversationId, messageId, user.id);
  };

  const deleteMessageForEveryone = async (messageId: string) => {
    if (!activeConversationId || !user) return;
    await chatService.deleteMessageForEveryone(activeConversationId, messageId, user.id);
  };

  const toggleStarMessage = async (messageId: string) => {
    if (!activeConversationId) return false;
    return await chatService.toggleStarMessage(activeConversationId, messageId);
  };

  const forwardMessage = async (message: Message, targetConversationIds: string[]) => {
    if (!user) return;
    await chatService.forwardMessage(message, targetConversationIds, user);
  };

  const startDirectChat = async (contact: User) => {
    // Check if an existing direct conversation with this contact exists
    const existing = conversations.find(
      (c) => !c.isGroup && c.participants.some((p) => p.id === contact.id)
    );
    if (existing) {
      setActiveConversationId(existing.id);
      setActiveTab('chats');
      setIsMobileSidebarOpen(false);
      return;
    }
    // Create new direct conversation with both current user and contact
    const participantsList = user ? [user, contact] : [contact];
    const newConv = await chatService.createConversation(
      {
        title: contact.name,
        avatar: contact.avatar,
        isGroup: false,
        type: 'direct',
        participants: participantsList,
        topic: contact.statusMessage || `Direct dialogue with ${contact.name}`,
      },
      user?.id
    );
    setActiveConversationId(newConv.id);
    setActiveTab('chats');
    setIsMobileSidebarOpen(false);
  };

  const togglePin = async (id: string) => {
    await chatService.togglePin(id, user?.id);
  };

  const toggleMute = async (id: string) => {
    await chatService.toggleMute(id, user?.id);
  };

  const addReaction = async (messageId: string, emoji: string) => {
    if (!activeConversationId || !user) return;
    await chatService.addReaction(activeConversationId, messageId, emoji, user.id);
  };

  const createNewConversation = async (title: string, isGroup: boolean = false) => {
    const newConv = await chatService.createConversation(
      {
        title,
        isGroup,
        type: isGroup ? 'space' : 'direct',
        participants: user ? [user] : [],
      },
      user?.id
    );
    setActiveConversationId(newConv.id);
    return newConv;
  };

  const toggleProfilePanel = () => {
    setIsProfilePanelOpen((prev) => !prev);
  };

  return (
    <ChatContext.Provider
      value={{
        conversations,
        filteredConversations,
        activeConversation,
        activeConversationId,
        setActiveConversationId,
        messages,
        isLoadingMessages,
        sendMessage,
        editMessage,
        deleteMessageForMe,
        deleteMessageForEveryone,
        toggleStarMessage,
        forwardMessage,
        replyingToMessage,
        setReplyingToMessage,
        contacts,
        startDirectChat,
        activeTab,
        setActiveTab,
        searchQuery,
        setSearchQuery,
        isProfilePanelOpen,
        setIsProfilePanelOpen,
        toggleProfilePanel,
        isMobileSidebarOpen,
        setIsMobileSidebarOpen,
        togglePin,
        toggleMute,
        addReaction,
        createNewConversation,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = (): ChatContextType => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

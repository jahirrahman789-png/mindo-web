export type UserPresence = 'online' | 'away' | 'focus' | 'offline';

export interface User {
  id: string;
  name: string;
  username: string; // Mandatory unique @username for discovery
  email: string;
  avatar: string;
  statusMessage?: string;
  presence: UserPresence;
  bio?: string;
  phone?: string; // Kept only for optional 2FA verification, never for discovery
  joinedAt: string;
  lastSeen?: string;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: 'email' | 'phone';
  isEmailVerified?: boolean;
  isPrivate?: boolean; // Instagram style: Private account requires follow approval
  followersCount?: number;
  followingCount?: number;
  isCloseFriend?: boolean; // Whether target is in current user's close friends
  role?: 'admin' | 'user';
}

// Instagram-Style Follow System Types
export type FollowStatus = 'not_following' | 'requested' | 'following';

export interface FollowRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserUsername: string;
  fromUserAvatar: string;
  toUserId: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'declined';
}

export interface FollowRelation {
  followerId: string;
  followingId: string;
  createdAt: string;
  isCloseFriend?: boolean;
}

// 24-Hour Status & Private Archive System Types
export type StatusContentType = 'photo' | 'video' | 'text';

export interface StatusView {
  userId: string;
  userName: string;
  userUsername: string;
  userAvatar: string;
  viewedAt: string;
}

export interface UserStatus {
  id: string;
  userId: string;
  userName: string;
  userUsername: string;
  userAvatar: string;
  type: StatusContentType;
  content: string; // Media URL or Text body
  caption?: string;
  backgroundColor?: string; // Gradient or solid for text statuses
  isCloseFriendsOnly?: boolean; // Only visible to approved Close Friends
  createdAt: string; // ISO string
  expiresAt: string; // 24 hours after createdAt
  views: StatusView[];
  reactions?: { emoji: string; userId: string; userName: string; timestamp: string }[];
  isArchived?: boolean; // Automatically preserved in private archive
}

// Live Co-Create (Shared Drawing Canvas & Synchronized Notes)
export interface CoCreateCanvasStroke {
  id: string;
  userId: string;
  color: string;
  size: number;
  tool: 'pen' | 'highlighter' | 'eraser';
  points: { x: number; y: number }[];
}

export interface CoCreateState {
  conversationId: string;
  strokes: CoCreateCanvasStroke[];
  notes: string;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
}

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface MessageReaction {
  emoji: string;
  count: number;
  users: string[]; // user IDs
}

export interface MessageReplyInfo {
  id: string;
  senderName: string;
  text: string;
}

export interface CallRecordInfo {
  callId: string;
  type: 'voice' | 'video';
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
  status: 'completed' | 'missed' | 'declined' | 'cancelled';
  durationSeconds?: number; // connected duration in seconds (0 for missed/cancelled)
  timestamp: string; // ISO string
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  timestamp: string; // ISO string
  status: MessageStatus;
  reactions?: MessageReaction[];
  attachment?: {
    type: 'image' | 'file' | 'audio';
    name: string;
    url: string;
    size?: string;
    duration?: number; // seconds for voice recordings
  };
  callInfo?: CallRecordInfo;
  replyTo?: MessageReplyInfo;
  isStarred?: boolean;
  isEdited?: boolean;
  editedAt?: string;
  isDeletedForEveryone?: boolean;
  deletedForUsers?: string[]; // IDs of users who used "Delete for me"
}

export type ConversationType = 'direct' | 'channel' | 'space';

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  avatar?: string;
  isGroup: boolean;
  participants: User[];
  creatorId?: string;
  participantIds?: string[];
  lastMessage?: Message;
  unreadCount: number;
  pinned: boolean;
  muted: boolean;
  topic?: string;
  mindfulPace?: boolean; // MINDO special: pause notifications or mindful breathing reminder
  updatedAt: string;
}

export type NavTab = 'chats' | 'spaces' | 'community' | 'status' | 'calls' | 'settings';

export type MindoTheme = 'dark' | 'light' | 'mindo';
export type AppLanguage = 'en' | 'es' | 'fr' | 'de' | 'bn' | 'ar' | 'ja';
export type ChatFontSize = 'compact' | 'default' | 'comfort';
export type BubbleStyle = 'modern' | 'rounded' | 'minimal';

export type SettingsSection = 
  | 'account'
  | 'profile'
  | 'privacy'
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'help'
  | 'logout';

export interface UserSettings {
  // Account
  email: string;
  phone: string;
  twoFactorEnabled: boolean;
  twoFactorMethod: 'email' | 'phone';
  // Privacy & Message Status
  readReceipts: boolean; // Always true in MINDO, read receipts cannot be turned off
  readReceiptTickColor: string; // Customizable tick color: e.g. green (#10b981), yellow (#eab308), blue (#3b82f6), white (#ffffff), black (#000000), red (#ef4444), cyan (#06b6d4)
  lastSeenVisibility: 'everyone' | 'contacts' | 'nobody';
  endToEndVerified: boolean;
  blockedUsersCount: number;
  // Notifications
  mindfulPacing: boolean;
  soundEnabled: boolean;
  previewMessage: boolean;
  desktopNotifications: boolean;
  // Appearance
  theme: MindoTheme;
  fontSize: ChatFontSize;
  bubbleStyle: BubbleStyle;
  // Language
  language: AppLanguage;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

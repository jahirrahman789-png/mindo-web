import { User, UserStatus, StatusContentType, StatusView } from '../../types';
import { followService } from './followService';

const SEED_STATUSES: UserStatus[] = [
  {
    id: 'status_seed_1',
    userId: 'usr_contact_2', // Marcus Vance (followed by Aria)
    userName: 'Marcus Vance',
    userUsername: 'marcus_v',
    userAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    type: 'photo',
    content: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop&q=80',
    caption: 'Morning mist in the pine sanctuary. Take three deep breaths before opening notifications today. 🌲',
    createdAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 20 * 3600000).toISOString(),
    isCloseFriendsOnly: false,
    views: [
      {
        userId: 'usr_mindo_core_1',
        userName: 'Aria Thorne',
        userUsername: 'ariathorne',
        userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        viewedAt: new Date(Date.now() - 3 * 3600000).toISOString(),
      },
    ],
    reactions: [
      {
        emoji: '🌱',
        userId: 'usr_mindo_core_1',
        userName: 'Aria Thorne',
        timestamp: new Date(Date.now() - 3 * 3600000).toISOString(),
      },
    ],
    isArchived: true,
  },
  {
    id: 'status_seed_2',
    userId: 'usr_contact_2', // Marcus Vance (Close Friends only)
    userName: 'Marcus Vance',
    userUsername: 'marcus_v',
    userAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    type: 'text',
    content: 'Mindful Reminder: You do not have to respond to every incoming ping within 60 seconds. Intentional silence creates room for meaningful speech.',
    backgroundColor: 'from-cyan-950 via-teal-950 to-slate-950',
    caption: 'Close Friends Reflection ✨',
    createdAt: new Date(Date.now() - 8 * 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 16 * 3600000).toISOString(),
    isCloseFriendsOnly: true, // Only close friends can see this
    views: [
      {
        userId: 'usr_mindo_core_1',
        userName: 'Aria Thorne',
        userUsername: 'ariathorne',
        userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        viewedAt: new Date(Date.now() - 7 * 3600000).toISOString(),
      },
    ],
    reactions: [
      {
        emoji: '🤍',
        userId: 'usr_mindo_core_1',
        userName: 'Aria Thorne',
        timestamp: new Date(Date.now() - 7 * 3600000).toISOString(),
      },
    ],
    isArchived: true,
  },
  {
    id: 'status_seed_3_expired', // In Marcus's private archive (expired > 24h ago)
    userId: 'usr_contact_2',
    userName: 'Marcus Vance',
    userUsername: 'marcus_v',
    userAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    type: 'photo',
    content: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=800&auto=format&fit=crop&q=80',
    caption: 'Sunbeam filtering through mindful tea ceremony. Preserved in my private archive. 🍵',
    createdAt: new Date(Date.now() - 36 * 3600000).toISOString(),
    expiresAt: new Date(Date.now() - 12 * 3600000).toISOString(),
    isCloseFriendsOnly: false,
    views: [
      {
        userId: 'usr_mindo_core_1',
        userName: 'Aria Thorne',
        userUsername: 'ariathorne',
        userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        viewedAt: new Date(Date.now() - 30 * 3600000).toISOString(),
      },
      {
        userId: 'usr_google_demo',
        userName: 'Elena Rostova',
        userUsername: 'elena_r',
        userAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
        viewedAt: new Date(Date.now() - 28 * 3600000).toISOString(),
      },
    ],
    isArchived: true,
  },
];

class StatusService {
  private readonly STORAGE_STATUSES_KEY = 'mindo_user_statuses_db';
  private statuses: UserStatus[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
    this.init();
  }

  private init() {
    try {
      const stored = localStorage.getItem(this.STORAGE_STATUSES_KEY);
      if (stored) {
        this.statuses = JSON.parse(stored);
      } else {
        this.statuses = [...SEED_STATUSES];
        this.persist();
      }
    } catch {
      this.statuses = [...SEED_STATUSES];
    }
  }

  private persist() {
    try {
      localStorage.setItem(this.STORAGE_STATUSES_KEY, JSON.stringify(this.statuses));
    } catch {
      // ignore
    }
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  // Check if status is still within 24-hour active window
  isActive(status: UserStatus): boolean {
    const expires = new Date(status.expiresAt).getTime();
    return Date.now() < expires;
  }

  /**
   * Create a new status.
   * Expiring in 24 hours from creation, and automatically saved into owner's private archive!
   */
  async createStatus(
    author: User,
    data: {
      type: StatusContentType;
      content: string;
      caption?: string;
      backgroundColor?: string;
      isCloseFriendsOnly?: boolean;
    }
  ): Promise<UserStatus> {
    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 3600000); // 24 hours lifetime

    const newStatus: UserStatus = {
      id: `status_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: author.id,
      userName: author.name,
      userUsername: author.username,
      userAvatar: author.avatar,
      type: data.type,
      content: data.content,
      caption: data.caption || '',
      backgroundColor: data.backgroundColor || 'from-cyan-950 via-teal-950 to-slate-950',
      isCloseFriendsOnly: Boolean(data.isCloseFriendsOnly),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      views: [],
      reactions: [],
      isArchived: true, // Automatically preserved in private archive
    };

    this.statuses = [newStatus, ...this.statuses];
    this.persist();
    return newStatus;
  }

  /**
   * Get Active Status Feed for the current viewer.
   * STRICT ACCESS CONTROL:
   * 1. Status must be active (< 24h old).
   * 2. Viewer can always view their own status.
   * 3. Viewer must be an APPROVED FOLLOWER of the status author.
   * 4. If status is Close Friends Only, viewer must be on author's Close Friends list.
   */
  getActiveStatusesForViewer(viewerId: string): UserStatus[] {
    return this.statuses.filter((st) => {
      // Must be active (< 24 hours)
      if (!this.isActive(st)) return false;

      // Creator always sees their own status
      if (st.userId === viewerId) return true;

      // Only approved followers can view statuses
      const isApproved = followService.isApprovedFollower(viewerId, st.userId);
      if (!isApproved) return false;

      // If Close Friends Only, viewer must be marked as close friend
      if (st.isCloseFriendsOnly) {
        return followService.isCloseFriend(st.userId, viewerId);
      }

      return true;
    });
  }

  /**
   * Get Creator's Own Active Statuses (< 24 hours)
   */
  getMyActiveStatuses(userId: string): UserStatus[] {
    return this.statuses.filter((st) => st.userId === userId && this.isActive(st));
  }

  /**
   * PRIVATE ARCHIVE
   * Only the owner can access their private archive.
   * Contains all statuses created by this user (both active and expired past 24 hours).
   */
  getPrivateArchive(ownerId: string): UserStatus[] {
    return this.statuses
      .filter((st) => st.userId === ownerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Record a status view.
   */
  async recordView(statusId: string, viewer: User): Promise<void> {
    const status = this.statuses.find((s) => s.id === statusId);
    if (!status) return;

    // Do not count the owner viewing their own status as a follower view
    if (status.userId === viewer.id) return;

    const alreadyViewed = status.views.some((v) => v.userId === viewer.id);
    if (!alreadyViewed) {
      status.views.push({
        userId: viewer.id,
        userName: viewer.name,
        userUsername: viewer.username,
        userAvatar: viewer.avatar,
        viewedAt: new Date().toISOString(),
      });
      this.persist();
    }
  }

  /**
   * Viewers List (only the status owner can view who saw their status)
   */
  getViewersList(statusId: string, requesterId: string): StatusView[] {
    const status = this.statuses.find((s) => s.id === statusId);
    if (!status || status.userId !== requesterId) {
      return [];
    }
    return status.views || [];
  }

  /**
   * React to status with floating emoji
   */
  async reactToStatus(statusId: string, emoji: string, user: User): Promise<void> {
    const status = this.statuses.find((s) => s.id === statusId);
    if (!status) return;

    if (!status.reactions) status.reactions = [];
    status.reactions.push({
      emoji,
      userId: user.id,
      userName: user.name,
      timestamp: new Date().toISOString(),
    });
    this.persist();
  }

  /**
   * Delete status
   */
  async deleteStatus(statusId: string, userId: string): Promise<boolean> {
    const initialLen = this.statuses.length;
    this.statuses = this.statuses.filter((s) => !(s.id === statusId && s.userId === userId));
    if (this.statuses.length !== initialLen) {
      this.persist();
      return true;
    }
    return false;
  }

  /**
   * Re-share an archived status as a fresh 24-hour status
   */
  async reshareArchivedStatus(archivedStatusId: string, user: User): Promise<UserStatus | null> {
    const original = this.statuses.find((s) => s.id === archivedStatusId && s.userId === user.id);
    if (!original) return null;

    return this.createStatus(user, {
      type: original.type,
      content: original.content,
      caption: original.caption ? `${original.caption} (Re-shared memory)` : 'Re-shared memory ✨',
      backgroundColor: original.backgroundColor,
      isCloseFriendsOnly: original.isCloseFriendsOnly,
    });
  }
}

export const statusService = new StatusService();

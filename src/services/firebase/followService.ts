import { User, FollowRequest, FollowStatus } from '../../types';

// Seed demo users with Instagram-style public/private accounts
export const COMMUNITY_USERS: User[] = [
  {
    id: 'usr_mindo_core_1',
    name: 'Aria Thorne',
    username: 'ariathorne',
    email: 'aria@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Reflecting on creative ideas 🌿',
    presence: 'online',
    bio: 'Mindful product designer. Exploring how technology can build deeper emotional resonance.',
    joinedAt: '2026-01-15T08:00:00Z',
    isPrivate: false,
    followersCount: 24,
    followingCount: 18,
  },
  {
    id: 'usr_google_demo',
    name: 'Elena Rostova',
    username: 'elena_r',
    email: 'elena@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Listening with intent 🎧',
    presence: 'online',
    bio: 'Cognitive psychologist & writer. Private sanctuary.',
    joinedAt: '2026-01-20T10:30:00Z',
    isPrivate: true, // Private account: requires follow approval!
    followersCount: 42,
    followingCount: 15,
  },
  {
    id: 'usr_contact_2',
    name: 'Marcus Vance',
    username: 'marcus_v',
    email: 'marcus@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Practicing digital balance 🌱',
    presence: 'away',
    bio: 'Mindfulness coach & architect of intentional spaces.',
    joinedAt: '2026-02-01T14:15:00Z',
    isPrivate: false,
    followersCount: 56,
    followingCount: 30,
  },
  {
    id: 'usr_contact_3',
    name: 'Sophia Lin',
    username: 'sophia_l',
    email: 'sophia@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Deep in flow state ✨',
    presence: 'focus',
    bio: 'Ambient sound artist & creative technologist. Requests only.',
    joinedAt: '2026-02-10T09:00:00Z',
    isPrivate: true, // Private account
    followersCount: 89,
    followingCount: 40,
  },
  {
    id: 'usr_contact_4',
    name: 'Devon Lee',
    username: 'devon_l',
    email: 'devon@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Slow tech advocate ☕',
    presence: 'offline',
    bio: 'Minimalist designer & photographer.',
    joinedAt: '2026-02-14T11:45:00Z',
    isPrivate: false,
    followersCount: 112,
    followingCount: 65,
  },
];

class FollowService {
  private readonly STORAGE_FOLLOWERS_KEY = 'mindo_followers_map';
  private readonly STORAGE_FOLLOWING_KEY = 'mindo_following_map';
  private readonly STORAGE_REQUESTS_KEY = 'mindo_follow_requests_list';
  private readonly STORAGE_CLOSE_FRIENDS_KEY = 'mindo_close_friends_map';
  private readonly STORAGE_COMMUNITY_USERS_KEY = 'mindo_community_users_db';

  // targetUserId -> Set of follower userIds
  private followersMap: Map<string, Set<string>> = new Map();
  // userId -> Set of following userIds
  private followingMap: Map<string, Set<string>> = new Map();
  // user follow requests
  private requestsList: FollowRequest[] = [];
  // userId -> Set of close friend userIds
  private closeFriendsMap: Map<string, Set<string>> = new Map();

  private listeners: (() => void)[] = [];

  constructor() {
    this.init();
  }

  private init() {
    try {
      const storedFollowers = localStorage.getItem(this.STORAGE_FOLLOWERS_KEY);
      const storedFollowing = localStorage.getItem(this.STORAGE_FOLLOWING_KEY);
      const storedRequests = localStorage.getItem(this.STORAGE_REQUESTS_KEY);
      const storedCloseFriends = localStorage.getItem(this.STORAGE_CLOSE_FRIENDS_KEY);

      if (storedFollowers) {
        const parsed = JSON.parse(storedFollowers);
        Object.entries(parsed).forEach(([k, v]) => {
          this.followersMap.set(k, new Set(v as string[]));
        });
      } else {
        // Seed default follow connections
        // Aria (usr_mindo_core_1) follows Marcus (usr_contact_2)
        this.addSeedFollow('usr_mindo_core_1', 'usr_contact_2');
        // Marcus follows Aria
        this.addSeedFollow('usr_contact_2', 'usr_mindo_core_1');
        // Elena follows Aria
        this.addSeedFollow('usr_google_demo', 'usr_mindo_core_1');
      }

      if (storedFollowing) {
        const parsed = JSON.parse(storedFollowing);
        Object.entries(parsed).forEach(([k, v]) => {
          this.followingMap.set(k, new Set(v as string[]));
        });
      }

      if (storedRequests) {
        this.requestsList = JSON.parse(storedRequests);
      } else {
        // Seed an incoming follow request from Devon to Aria
        this.requestsList = [
          {
            id: 'req_seed_1',
            fromUserId: 'usr_contact_4',
            fromUserName: 'Devon Lee',
            fromUserUsername: 'devon_l',
            fromUserAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
            toUserId: 'usr_mindo_core_1',
            createdAt: new Date(Date.now() - 3600000).toISOString(),
            status: 'pending',
          },
        ];
      }

      if (storedCloseFriends) {
        const parsed = JSON.parse(storedCloseFriends);
        Object.entries(parsed).forEach(([k, v]) => {
          this.closeFriendsMap.set(k, new Set(v as string[]));
        });
      } else {
        // Marcus is Aria's Close Friend by default
        this.closeFriendsMap.set('usr_mindo_core_1', new Set(['usr_contact_2']));
      }
    } catch (e) {
      console.warn('[MINDO Follow] Failed to parse follow storage', e);
    }
  }

  private addSeedFollow(followerId: string, followingId: string) {
    if (!this.followersMap.has(followingId)) this.followersMap.set(followingId, new Set());
    this.followersMap.get(followingId)!.add(followerId);

    if (!this.followingMap.has(followerId)) this.followingMap.set(followerId, new Set());
    this.followingMap.get(followerId)!.add(followingId);
  }

  private persist() {
    try {
      const followersObj: Record<string, string[]> = {};
      this.followersMap.forEach((set, k) => {
        followersObj[k] = Array.from(set);
      });
      localStorage.setItem(this.STORAGE_FOLLOWERS_KEY, JSON.stringify(followersObj));

      const followingObj: Record<string, string[]> = {};
      this.followingMap.forEach((set, k) => {
        followingObj[k] = Array.from(set);
      });
      localStorage.setItem(this.STORAGE_FOLLOWING_KEY, JSON.stringify(followingObj));

      localStorage.setItem(this.STORAGE_REQUESTS_KEY, JSON.stringify(this.requestsList));

      const closeObj: Record<string, string[]> = {};
      this.closeFriendsMap.forEach((set, k) => {
        closeObj[k] = Array.from(set);
      });
      localStorage.setItem(this.STORAGE_CLOSE_FRIENDS_KEY, JSON.stringify(closeObj));
    } catch {
      // Storage unavailable or full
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

  // Get all registered users for username discovery
  getAllCommunityUsers(): User[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_COMMUNITY_USERS_KEY);
      if (stored) {
        const customUsers = JSON.parse(stored) as User[];
        const map = new Map<string, User>();
        COMMUNITY_USERS.forEach((u) => map.set(u.id, u));
        customUsers.forEach((u) => map.set(u.id, u));
        return Array.from(map.values());
      }
    } catch {
      // ignore
    }
    return COMMUNITY_USERS;
  }

  registerCommunityUser(user: User) {
    const list = this.getAllCommunityUsers();
    const updated = [user, ...list.filter((u) => u.id !== user.id)];
    try {
      localStorage.setItem(this.STORAGE_COMMUNITY_USERS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    this.notify();
  }

  getUserById(userId: string): User | undefined {
    return this.getAllCommunityUsers().find((u) => u.id === userId);
  }

  getFollowStatus(currentUserId: string, targetUserId: string): FollowStatus {
    if (currentUserId === targetUserId) return 'following';

    const following = this.followingMap.get(currentUserId);
    if (following && following.has(targetUserId)) {
      return 'following';
    }

    const hasPending = this.requestsList.some(
      (r) => r.fromUserId === currentUserId && r.toUserId === targetUserId && r.status === 'pending'
    );
    if (hasPending) {
      return 'requested';
    }

    return 'not_following';
  }

  async follow(
    currentUser: User,
    targetUser: User
  ): Promise<{ status: FollowStatus; message: string }> {
    if (currentUser.id === targetUser.id) {
      return { status: 'following', message: 'You cannot follow yourself' };
    }

    // If target account is private, send follow request
    if (targetUser.isPrivate) {
      // Remove any previous declined requests
      this.requestsList = this.requestsList.filter(
        (r) => !(r.fromUserId === currentUser.id && r.toUserId === targetUser.id)
      );

      const newRequest: FollowRequest = {
        id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        fromUserId: currentUser.id,
        fromUserName: currentUser.name,
        fromUserUsername: currentUser.username,
        fromUserAvatar: currentUser.avatar,
        toUserId: targetUser.id,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };

      this.requestsList.push(newRequest);
      this.persist();
      return {
        status: 'requested',
        message: `Follow request sent to @${targetUser.username}`,
      };
    }

    // Public account -> Immediate follow
    if (!this.followersMap.has(targetUser.id)) {
      this.followersMap.set(targetUser.id, new Set());
    }
    this.followersMap.get(targetUser.id)!.add(currentUser.id);

    if (!this.followingMap.has(currentUser.id)) {
      this.followingMap.set(currentUser.id, new Set());
    }
    this.followingMap.get(currentUser.id)!.add(targetUser.id);

    this.persist();
    return {
      status: 'following',
      message: `You are now following @${targetUser.username}`,
    };
  }

  async unfollow(currentUserId: string, targetUserId: string): Promise<void> {
    // Remove from following
    if (this.followingMap.has(currentUserId)) {
      this.followingMap.get(currentUserId)!.delete(targetUserId);
    }
    // Remove from followers
    if (this.followersMap.has(targetUserId)) {
      this.followersMap.get(targetUserId)!.delete(currentUserId);
    }
    // Cancel any pending request
    this.requestsList = this.requestsList.filter(
      (r) => !(r.fromUserId === currentUserId && r.toUserId === targetUserId)
    );
    // Remove from close friends if unfollowed
    if (this.closeFriendsMap.has(currentUserId)) {
      this.closeFriendsMap.get(currentUserId)!.delete(targetUserId);
    }

    this.persist();
  }

  getPendingRequestsForUser(userId: string): FollowRequest[] {
    return this.requestsList.filter((r) => r.toUserId === userId && r.status === 'pending');
  }

  async approveFollowRequest(requestId: string, recipientUserId: string): Promise<void> {
    const req = this.requestsList.find((r) => r.id === requestId);
    if (!req || req.toUserId !== recipientUserId) return;

    req.status = 'approved';

    // Add follower relation
    if (!this.followersMap.has(recipientUserId)) {
      this.followersMap.set(recipientUserId, new Set());
    }
    this.followersMap.get(recipientUserId)!.add(req.fromUserId);

    if (!this.followingMap.has(req.fromUserId)) {
      this.followingMap.set(req.fromUserId, new Set());
    }
    this.followingMap.get(req.fromUserId)!.add(recipientUserId);

    // Clean up approved request from active queue
    this.requestsList = this.requestsList.filter((r) => r.id !== requestId);
    this.persist();
  }

  async declineFollowRequest(requestId: string): Promise<void> {
    this.requestsList = this.requestsList.filter((r) => r.id !== requestId);
    this.persist();
  }

  isApprovedFollower(viewerId: string, ownerId: string): boolean {
    if (viewerId === ownerId) return true;
    const followers = this.followersMap.get(ownerId);
    return Boolean(followers && followers.has(viewerId));
  }

  isCloseFriend(ownerId: string, viewerId: string): boolean {
    if (ownerId === viewerId) return true;
    const closeSet = this.closeFriendsMap.get(ownerId);
    return Boolean(closeSet && closeSet.has(viewerId));
  }

  toggleCloseFriend(ownerId: string, targetUserId: string): boolean {
    if (!this.closeFriendsMap.has(ownerId)) {
      this.closeFriendsMap.set(ownerId, new Set());
    }
    const set = this.closeFriendsMap.get(ownerId)!;
    if (set.has(targetUserId)) {
      set.delete(targetUserId);
      this.persist();
      return false;
    } else {
      set.add(targetUserId);
      this.persist();
      return true;
    }
  }

  getFollowers(userId: string): User[] {
    const set = this.followersMap.get(userId);
    if (!set) return [];
    const all = this.getAllCommunityUsers();
    return all.filter((u) => set.has(u.id));
  }

  getFollowing(userId: string): User[] {
    const set = this.followingMap.get(userId);
    if (!set) return [];
    const all = this.getAllCommunityUsers();
    return all.filter((u) => set.has(u.id));
  }

  getCloseFriends(userId: string): User[] {
    const set = this.closeFriendsMap.get(userId);
    if (!set) return [];
    const all = this.getAllCommunityUsers();
    return all.filter((u) => set.has(u.id));
  }

  searchUsersByUsername(query: string, currentUserId: string): (User & { followStatus: FollowStatus })[] {
    const clean = query.trim().toLowerCase().replace(/^@/, '');
    const all = this.getAllCommunityUsers();

    const filtered = all.filter((u) => {
      if (u.id === currentUserId) return false;
      if (!clean) return true;
      return (
        u.username.toLowerCase().includes(clean) ||
        u.name.toLowerCase().includes(clean) ||
        u.bio?.toLowerCase().includes(clean)
      );
    });

    return filtered.map((u) => ({
      ...u,
      followStatus: this.getFollowStatus(currentUserId, u.id),
      isCloseFriend: this.isCloseFriend(currentUserId, u.id),
    }));
  }
}

export const followService = new FollowService();

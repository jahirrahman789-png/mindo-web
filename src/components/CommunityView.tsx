import React, { useState, useEffect } from 'react';
import {
  Search,
  Users,
  UserCheck,
  UserPlus,
  Clock,
  Lock,
  Star,
  MessageSquare,
  Sparkles,
  Check,
  X,
  Shield,
} from 'lucide-react';
import { User, FollowRequest, FollowStatus } from '../types';
import { followService } from '../services';
import { Avatar } from './common/Avatar';
import { Button } from './common/Button';

interface CommunityViewProps {
  currentUser: User;
  onStartDirectChat: (user: User) => void;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  currentUser,
  onStartDirectChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'following' | 'followers' | 'requests'>('all');
  const [pendingRequests, setPendingRequests] = useState<FollowRequest[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updateTrigger, setUpdateTrigger] = useState(0);

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    const unsub = followService.subscribe(() => {
      setUpdateTrigger((prev) => prev + 1);
    });
    return unsub;
  }, []);

  useEffect(() => {
    setPendingRequests(followService.getPendingRequestsForUser(currentUser.id));
  }, [currentUser.id, updateTrigger]);

  const allCommunityUsers = followService.searchUsersByUsername(searchQuery, currentUser.id);
  const followingList = followService.getFollowing(currentUser.id);
  const followersList = followService.getFollowers(currentUser.id);

  // Handle follow / requested action
  const handleFollowToggle = async (targetUser: User, currentStatus: FollowStatus) => {
    if (currentStatus === 'following' || currentStatus === 'requested') {
      await followService.unfollow(currentUser.id, targetUser.id);
      showToast(`Unfollowed @${targetUser.username}`);
    } else {
      const res = await followService.follow(currentUser, targetUser);
      showToast(res.message);
    }
  };

  // Handle follow requests
  const handleApproveRequest = async (req: FollowRequest) => {
    await followService.approveFollowRequest(req.id, currentUser.id);
    showToast(`Approved follow request from @${req.fromUserUsername}!`);
  };

  const handleDeclineRequest = async (req: FollowRequest) => {
    await followService.declineFollowRequest(req.id);
    showToast(`Declined request from @${req.fromUserUsername}`);
  };

  const handleToggleCloseFriend = (targetUserId: string, username: string) => {
    const isNowClose = followService.toggleCloseFriend(currentUser.id, targetUserId);
    showToast(isNowClose ? `Added @${username} to Close Friends ⭐` : `Removed @${username} from Close Friends`);
  };

  // Determine which list to display
  let displayedUsers = allCommunityUsers;
  if (activeFilter === 'following') {
    displayedUsers = allCommunityUsers.filter((u) => u.followStatus === 'following');
  } else if (activeFilter === 'followers') {
    const followerIds = new Set(followersList.map((f) => f.id));
    displayedUsers = allCommunityUsers.filter((u) => followerIds.has(u.id));
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-900/60 dark:bg-black/60 overflow-hidden select-none">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-8 z-60 left-1/2 -translate-x-1/2 bg-cyan-600/90 text-white text-xs px-4 py-2 rounded-full shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
          {toastMessage}
        </div>
      )}

      {/* Top Banner & Search Section */}
      <div className="p-4 sm:p-6 border-b border-slate-800 bg-slate-900/90 backdrop-blur-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <span>Mindful Community</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                Instagram-Style Following
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Discover people by @username · Approved followers see your 24h statuses
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">
              <span className="text-white font-bold">{followingList.length}</span> Following
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-xs font-medium text-slate-400">
              <span className="text-white font-bold">{followersList.length}</span> Followers
            </span>
          </div>
        </div>

        {/* Username Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by @username, name, or keywords (e.g. @elena_r, marcus)..."
            className="w-full text-xs py-2.5 pl-10 pr-4 bg-slate-950 border border-slate-800 rounded-2xl text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 shadow-inner"
          />
        </div>

        {/* Filter Segmented Control */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeFilter === 'all'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            All Discover ({allCommunityUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('following')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeFilter === 'following'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Following ({followingList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('followers')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeFilter === 'followers'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Followers ({followersList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('requests')}
            className={`relative px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeFilter === 'requests'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <span>Follow Requests</span>
            {pendingRequests.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                {pendingRequests.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* PENDING FOLLOW REQUESTS SECTION (if any or if requests tab is active) */}
        {(pendingRequests.length > 0 || activeFilter === 'requests') && (
          <div className="p-4 rounded-3xl bg-gradient-to-r from-slate-900 via-cyan-950/30 to-slate-900 border border-cyan-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Pending Follow Requests ({pendingRequests.length})
                </h4>
              </div>
              <span className="text-[10px] text-cyan-300">
                Private accounts require your explicit approval
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No pending requests right now.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={req.fromUserAvatar}
                        name={req.fromUserName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {req.fromUserName}
                        </p>
                        <p className="text-[11px] text-cyan-400 font-mono truncate">
                          @{req.fromUserUsername}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApproveRequest(req)}
                        className="p-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium flex items-center gap-1 shadow-sm transition-transform active:scale-95"
                        title="Approve follow request"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Confirm</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeclineRequest(req)}
                        className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 text-xs font-medium transition-colors"
                        title="Decline request"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* USER CARDS LIST */}
        {activeFilter !== 'requests' && (
          <div className="space-y-2.5">
            {displayedUsers.length === 0 ? (
              <div className="py-16 text-center flex flex-col items-center justify-center gap-2 text-slate-400">
                <Users className="w-8 h-8 text-slate-600" />
                <p className="text-sm font-semibold text-white">No users found</p>
                <p className="text-xs text-slate-400">
                  Try searching a different @username or clear filters.
                </p>
              </div>
            ) : (
              displayedUsers.map((targetUser) => {
                const isFollower = followersList.some((f) => f.id === targetUser.id);
                const isClose = followService.isCloseFriend(currentUser.id, targetUser.id);

                return (
                  <div
                    key={targetUser.id}
                    className="p-4 rounded-3xl bg-slate-900/80 border border-slate-800 hover:border-slate-700/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    {/* User Info */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative">
                        <Avatar
                          src={targetUser.avatar}
                          name={targetUser.name}
                          size="md"
                          presence={targetUser.presence}
                        />
                        {targetUser.isPrivate && (
                          <span
                            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-slate-950 border border-slate-700 text-slate-300 flex items-center justify-center"
                            title="Private Account"
                          >
                            <Lock className="w-2.5 h-2.5 text-slate-300" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white truncate">
                            {targetUser.name}
                          </h4>
                          {targetUser.isPrivate && (
                            <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.2 rounded-md">
                              Private
                            </span>
                          )}
                          {isFollower && (
                            <span className="text-[10px] text-cyan-300 bg-cyan-500/10 px-1.5 py-0.2 rounded-md font-medium">
                              Follows You
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-cyan-400 font-mono">
                          @{targetUser.username}
                        </p>

                        <p className="text-xs text-slate-400 line-clamp-1 max-w-md">
                          {targetUser.statusMessage || targetUser.bio || 'Available for mindful dialogue'}
                        </p>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      {/* Close Friend Star Toggle (only for approved followers/following) */}
                      {targetUser.followStatus === 'following' && (
                        <button
                          type="button"
                          onClick={() => handleToggleCloseFriend(targetUser.id, targetUser.username)}
                          className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1 transition-all ${
                            isClose
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                          title={isClose ? 'Remove from Close Friends' : 'Add to Close Friends'}
                        >
                          <Star className={`w-3.5 h-3.5 ${isClose ? 'fill-emerald-400 text-emerald-400' : ''}`} />
                          <span className="hidden md:inline">
                            {isClose ? 'Close Friend' : 'Star'}
                          </span>
                        </button>
                      )}

                      {/* Follow / Requested / Following Button */}
                      <button
                        type="button"
                        onClick={() => handleFollowToggle(targetUser, targetUser.followStatus)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${
                          targetUser.followStatus === 'following'
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-rose-400 border border-slate-700'
                            : targetUser.followStatus === 'requested'
                            ? 'bg-slate-950 text-slate-300 border border-slate-700'
                            : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/30'
                        }`}
                      >
                        {targetUser.followStatus === 'following' ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Following</span>
                          </>
                        ) : targetUser.followStatus === 'requested' ? (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            <span>Requested</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>

                      {/* Direct Message Button */}
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => onStartDirectChat(targetUser)}
                        leftIcon={<MessageSquare className="w-3.5 h-3.5 text-cyan-400" />}
                        className="bg-slate-800 hover:bg-slate-700 text-xs"
                      >
                        Message
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

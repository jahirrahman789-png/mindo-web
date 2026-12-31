import React from 'react';
import { Plus, Star, Archive, Sparkles, Lock } from 'lucide-react';
import { User, UserStatus } from '../../types';
import { Avatar } from './Avatar';

interface StatusStoriesReelProps {
  currentUser: User;
  activeStatuses: UserStatus[];
  onOpenCreator: () => void;
  onOpenArchive: () => void;
  onSelectStatus: (status: UserStatus, index: number) => void;
}

export const StatusStoriesReel: React.FC<StatusStoriesReelProps> = ({
  currentUser,
  activeStatuses,
  onOpenCreator,
  onOpenArchive,
  onSelectStatus,
}) => {
  // Group active statuses by user
  const ownStatuses = activeStatuses.filter((s) => s.userId === currentUser.id);
  const otherStatuses = activeStatuses.filter((s) => s.userId !== currentUser.id);

  // De-duplicate users among otherStatuses to show one ring per friend
  const uniqueFriendStatusMap = new Map<string, UserStatus>();
  otherStatuses.forEach((st) => {
    if (!uniqueFriendStatusMap.has(st.userId)) {
      uniqueFriendStatusMap.set(st.userId, st);
    }
  });
  const friendStatuses = Array.from(uniqueFriendStatusMap.values());

  return (
    <div className="py-2.5 px-3 border-b border-slate-800/80 bg-slate-950/40 select-none">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>24h Statuses</span>
        </span>

        {/* Private Archive Quick Access */}
        <button
          type="button"
          onClick={onOpenArchive}
          className="flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
          title="Open your private status archive (only you can access)"
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Private Archive</span>
        </button>
      </div>

      {/* Horizontal Story Reel */}
      <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-none">
        {/* Your Story Circle (+ if none, or ring if active) */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          <div className="relative cursor-pointer group" onClick={ownStatuses.length > 0 ? () => onSelectStatus(ownStatuses[0], 0) : onOpenCreator}>
            <div
              className={`w-13 h-13 rounded-full p-0.5 flex items-center justify-center transition-transform group-hover:scale-105 ${
                ownStatuses.length > 0
                  ? ownStatuses.some((s) => s.isCloseFriendsOnly)
                    ? 'ring-2 ring-emerald-400 bg-emerald-500/20'
                    : 'ring-2 ring-cyan-400 bg-cyan-500/20'
                  : 'border border-dashed border-slate-700'
              }`}
            >
              <Avatar
                src={currentUser.avatar}
                name={currentUser.name}
                size="md"
              />
            </div>

            {/* Plus badge on owner circle */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreator();
              }}
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center shadow-lg border-2 border-slate-900 transition-transform active:scale-90"
              title="Add 24h status"
            >
              <Plus className="w-3 h-3 stroke-[3]" />
            </button>
          </div>
          <span className="text-[10px] text-slate-300 max-w-[60px] truncate text-center">
            {ownStatuses.length > 0 ? 'Your 24h' : 'Add Status'}
          </span>
        </div>

        {/* Followed Friends Status Circles */}
        {friendStatuses.map((st, index) => {
          const isClose = st.isCloseFriendsOnly;
          return (
            <div
              key={st.userId}
              onClick={() => onSelectStatus(st, index + (ownStatuses.length > 0 ? 1 : 0))}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
            >
              <div
                className={`w-13 h-13 rounded-full p-0.5 flex items-center justify-center transition-transform group-hover:scale-105 relative ${
                  isClose
                    ? 'ring-2 ring-emerald-400 bg-emerald-500/20 shadow-xs shadow-emerald-500/30'
                    : 'ring-2 ring-gradient-to-tr ring-cyan-400 bg-cyan-500/20'
                }`}
              >
                <Avatar
                  src={st.userAvatar}
                  name={st.userName}
                  size="md"
                />

                {isClose && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow"
                    title="Close Friends Status"
                  >
                    <Star className="w-2.5 h-2.5 fill-white" />
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-300 max-w-[62px] truncate text-center font-medium">
                {st.userName.split(' ')[0]}
              </span>
            </div>
          );
        })}

        {friendStatuses.length === 0 && ownStatuses.length === 0 && (
          <div className="text-[11px] text-slate-500 italic py-2 px-1">
            Follow approved minds to see their 24h reflections here
          </div>
        )}
      </div>
    </div>
  );
};

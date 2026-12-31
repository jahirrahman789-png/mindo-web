import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Archive,
  Eye,
  Star,
  Lock,
  Clock,
  Play,
  Heart,
  Image,
  Video,
  Type,
  Shield,
  Smile,
} from 'lucide-react';
import { User, UserStatus } from '../types';
import { statusService } from '../services';
import { Avatar } from './common/Avatar';
import { Button } from './common/Button';
import { StatusCreatorModal } from './common/StatusCreatorModal';
import { StatusViewerModal } from './common/StatusViewerModal';
import { StatusArchiveModal } from './common/StatusArchiveModal';

interface StatusSanctuaryViewProps {
  currentUser: User;
}

export const StatusSanctuaryView: React.FC<StatusSanctuaryViewProps> = ({ currentUser }) => {
  const [activeStatuses, setActiveStatuses] = useState<UserStatus[]>([]);
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [viewerState, setViewerState] = useState<{ statuses: UserStatus[]; index: number } | null>(null);

  const loadStatuses = () => {
    setActiveStatuses(statusService.getActiveStatusesForViewer(currentUser.id));
  };

  useEffect(() => {
    loadStatuses();
    const unsub = statusService.subscribe(loadStatuses);
    return unsub;
  }, [currentUser.id]);

  const ownStatuses = activeStatuses.filter((s) => s.userId === currentUser.id);
  const friendsStatuses = activeStatuses.filter((s) => s.userId !== currentUser.id);
  const archivedCount = statusService.getPrivateArchive(currentUser.id).length;

  const calculateHoursLeft = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - Date.now();
    const hours = Math.max(0, Math.round(diff / 3600000));
    return `${hours}h left`;
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-900/60 dark:bg-black/60 overflow-y-auto select-none p-4 sm:p-6 space-y-6">
      {/* Top Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-cyan-950/40 to-slate-900 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <h2 className="text-xl font-bold text-white">24h Status Sanctuary</h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              Ephemeral & Archived
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-lg leading-relaxed">
            Share photos, videos, and mindful thoughts that expire in 24 hours. Only your approved followers can see them, and they are automatically saved to your private archive.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsArchiveOpen(true)}
            className="px-3.5 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 border border-slate-700 transition-colors"
          >
            <Archive className="w-4 h-4 text-cyan-400" />
            <span>Private Archive ({archivedCount})</span>
          </button>

          <Button
            variant="primary"
            onClick={() => setIsCreatorOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
            className="bg-cyan-600 hover:bg-cyan-500 shadow-md shadow-cyan-600/30"
          >
            Add 24h Status
          </Button>
        </div>
      </div>

      {/* MY ACTIVE STATUSES SECTION */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <span>My Active 24h Statuses</span>
            <span className="text-xs font-normal text-slate-400">({ownStatuses.length})</span>
          </h3>
          <span className="text-[11px] text-cyan-400 font-medium">
            Autosaves to your private archive
          </span>
        </div>

        {ownStatuses.length === 0 ? (
          <div
            onClick={() => setIsCreatorOpen(true)}
            className="p-5 rounded-3xl bg-slate-950/60 border border-dashed border-slate-800 hover:border-cyan-500/40 cursor-pointer flex items-center justify-between transition-colors group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full border border-slate-700 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform bg-slate-900">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-200 group-hover:text-white">
                  Share a new 24-hour status
                </p>
                <p className="text-xs text-slate-400">
                  Tap to add a photo, video, or mindful text reflection
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-cyan-400 bg-cyan-500/10 px-3 py-1.5 rounded-xl border border-cyan-500/20">
              Create Status
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {ownStatuses.map((st, i) => (
              <div
                key={st.id}
                onClick={() => setViewerState({ statuses: ownStatuses, index: i })}
                className="group relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 hover:border-cyan-500/50 cursor-pointer shadow-md transition-all flex flex-col aspect-4/3"
              >
                {st.type === 'photo' && (
                  <img src={st.content} alt="Status" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                )}
                {st.type === 'video' && (
                  <div className="relative w-full h-full flex items-center justify-center bg-black">
                    <video src={st.content} className="w-full h-full object-cover" />
                    <Play className="w-8 h-8 text-white absolute fill-white/80" />
                  </div>
                )}
                {st.type === 'text' && (
                  <div className={`w-full h-full bg-gradient-to-br ${st.backgroundColor || 'from-cyan-950 to-slate-900'} p-4 flex items-center justify-center text-center text-white font-medium text-sm line-clamp-3`}>
                    "{st.content}"
                  </div>
                )}

                {/* Overlay Top Bar */}
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-white text-[10px] z-10">
                  <span className="bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-md font-medium">
                    {calculateHoursLeft(st.expiresAt)}
                  </span>
                  {st.isCloseFriendsOnly && (
                    <span className="bg-emerald-500/90 text-white px-2 py-0.5 rounded-md font-bold flex items-center gap-1 shadow">
                      <Star className="w-3 h-3 fill-white" />
                      <span>Close Friends</span>
                    </span>
                  )}
                </div>

                {/* Overlay Bottom Viewers Bar */}
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between p-2 rounded-xl bg-black/75 backdrop-blur-md text-white text-xs z-10">
                  <span className="flex items-center gap-1 text-[11px] text-cyan-300 font-medium">
                    <Eye className="w-3.5 h-3.5" />
                    <span>{st.views?.length || 0} views</span>
                  </span>
                  <span className="text-[10px] text-slate-300">Tap to view</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* APPROVED FRIENDS' STATUSES FEED */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <span>Followed Minds' Reflections</span>
            <span className="text-xs font-normal text-slate-400">({friendsStatuses.length})</span>
          </h3>
          <span className="text-[11px] text-slate-400">
            Only approved followers can see these
          </span>
        </div>

        {friendsStatuses.length === 0 ? (
          <div className="p-8 rounded-3xl bg-slate-950/40 border border-slate-800 text-center flex flex-col items-center justify-center gap-2 text-slate-400">
            <Sparkles className="w-6 h-6 text-slate-600" />
            <p className="text-xs text-slate-400">
              No new active statuses from people you follow.
            </p>
            <span className="text-[11px] text-slate-500">
              When minds you follow post a photo, video, or thought, it will appear here for 24 hours.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {friendsStatuses.map((st, i) => (
              <div
                key={st.id}
                onClick={() => setViewerState({ statuses: friendsStatuses, index: i })}
                className="group relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 hover:border-cyan-500/50 cursor-pointer shadow-md transition-all flex flex-col aspect-4/3"
              >
                {st.type === 'photo' && (
                  <img src={st.content} alt="Status" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                )}
                {st.type === 'video' && (
                  <div className="relative w-full h-full flex items-center justify-center bg-black">
                    <video src={st.content} className="w-full h-full object-cover" />
                    <Play className="w-8 h-8 text-white absolute fill-white/80" />
                  </div>
                )}
                {st.type === 'text' && (
                  <div className={`w-full h-full bg-gradient-to-br ${st.backgroundColor || 'from-cyan-950 to-slate-900'} p-4 flex items-center justify-center text-center text-white font-medium text-sm line-clamp-3`}>
                    "{st.content}"
                  </div>
                )}

                {/* Author Info Bar */}
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-white text-xs z-10">
                  <div className="flex items-center gap-1.5 p-1 pr-2 rounded-full bg-black/60 backdrop-blur-md">
                    <Avatar src={st.userAvatar} name={st.userName} size="xs" />
                    <span className="text-[11px] font-bold truncate max-w-[80px]">
                      {st.userName.split(' ')[0]}
                    </span>
                  </div>

                  {st.isCloseFriendsOnly ? (
                    <span className="bg-emerald-500 text-white px-1.5 py-0.5 rounded-md text-[9px] font-bold flex items-center gap-1">
                      <Star className="w-2.5 h-2.5 fill-white" />
                      <span>Close</span>
                    </span>
                  ) : (
                    <span className="bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-md text-[10px] text-slate-300">
                      {calculateHoursLeft(st.expiresAt)}
                    </span>
                  )}
                </div>

                {st.caption && (
                  <div className="absolute bottom-2 left-2 right-2 p-1.5 rounded-xl bg-black/70 backdrop-blur-sm text-white text-[11px] truncate z-10">
                    {st.caption}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      {isCreatorOpen && (
        <StatusCreatorModal
          user={currentUser}
          isOpen={isCreatorOpen}
          onClose={() => setIsCreatorOpen(false)}
          onCreated={loadStatuses}
        />
      )}

      {viewerState && (
        <StatusViewerModal
          statuses={viewerState.statuses}
          initialIndex={viewerState.index}
          currentUser={currentUser}
          isOpen={Boolean(viewerState)}
          onClose={() => setViewerState(null)}
          onStatusUpdated={loadStatuses}
        />
      )}

      {isArchiveOpen && (
        <StatusArchiveModal
          user={currentUser}
          isOpen={isArchiveOpen}
          onClose={() => setIsArchiveOpen(false)}
          onReshared={loadStatuses}
        />
      )}
    </div>
  );
};

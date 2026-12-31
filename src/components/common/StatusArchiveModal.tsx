import React, { useState } from 'react';
import {
  X,
  Lock,
  Archive,
  Download,
  Share2,
  Eye,
  Trash2,
  Star,
  Sparkles,
  Calendar,
  Check,
} from 'lucide-react';
import { User, UserStatus, StatusView } from '../../types';
import { statusService } from '../../services';
import { Avatar } from './Avatar';
import { Button } from './Button';

interface StatusArchiveModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
  onReshared?: () => void;
}

export const StatusArchiveModal: React.FC<StatusArchiveModalProps> = ({
  user,
  isOpen,
  onClose,
  onReshared,
}) => {
  const [activeViewerStatus, setActiveViewerStatus] = useState<UserStatus | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const archivedStatuses = statusService.getPrivateArchive(user.id);

  const handleDownload = (status: UserStatus) => {
    if (status.type === 'photo' || status.type === 'video') {
      const a = document.createElement('a');
      a.href = status.content;
      a.download = `mindo_archive_${status.id}.${status.type === 'video' ? 'mp4' : 'jpg'}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('Downloading archived status media...');
    } else {
      showToast('Text status archived to clipboard');
      navigator.clipboard.writeText(status.content);
    }
  };

  const handleReshare = async (status: UserStatus) => {
    await statusService.reshareArchivedStatus(status.id, user);
    showToast('Re-shared memory to active 24h status! ✨');
    if (onReshared) onReshared();
    onClose();
  };

  const handleDelete = async (statusId: string) => {
    await statusService.deleteStatus(statusId, user.id);
    showToast('Deleted from private archive');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 select-none"
      onClick={onClose}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-8 z-60 bg-cyan-600/90 text-white text-xs px-4 py-2 rounded-full shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
          {toastMessage}
        </div>
      )}

      <div
        className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">Private Status Archive</h3>
                <span className="flex items-center gap-1 text-[10px] font-semibold text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                  <Lock className="w-2.5 h-2.5 text-cyan-400" />
                  <span>Only You Can Access</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                All your 24h statuses are automatically preserved here forever
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Archive List Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {archivedStatuses.length === 0 ? (
            <div className="py-16 text-center flex flex-col items-center justify-center gap-2 text-slate-400">
              <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-500 mb-1">
                <Archive className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-white">No Archived Statuses Yet</p>
              <p className="text-xs text-slate-400 max-w-xs">
                When you post a status, it will stay active for 24 hours and will be automatically preserved here in your private archive.
              </p>
            </div>
          ) : (
            archivedStatuses.map((status) => {
              const dateLabel = new Date(status.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });
              const timeLabel = new Date(status.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const viewersCount = status.views?.length || 0;

              return (
                <div
                  key={status.id}
                  className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  {/* Left: Thumbnail & Content Info */}
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Media Thumbnail */}
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 relative flex items-center justify-center">
                      {status.type === 'photo' && (
                        <img
                          src={status.content}
                          alt="Thumbnail"
                          className="w-full h-full object-cover"
                        />
                      )}
                      {status.type === 'video' && (
                        <video
                          src={status.content}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {status.type === 'text' && (
                        <div
                          className={`w-full h-full bg-gradient-to-br ${
                            status.backgroundColor || 'from-cyan-950 to-slate-900'
                          } flex items-center justify-center p-1 text-[9px] text-white font-medium text-center line-clamp-2`}
                        >
                          "{status.content.slice(0, 30)}..."
                        </div>
                      )}

                      {status.isCloseFriendsOnly && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                          <Star className="w-2.5 h-2.5 fill-white" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white capitalize">
                          {status.type} Memory
                        </span>
                        {status.isCloseFriendsOnly && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            Close Friends
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">· {timeLabel}</span>
                      </div>

                      <p className="text-xs text-slate-300 line-clamp-1">
                        {status.caption || status.content}
                      </p>

                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-cyan-400" />
                          <span>{dateLabel}</span>
                        </span>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setActiveViewerStatus(status)}
                          className="text-cyan-400 hover:text-cyan-300 font-medium flex items-center gap-1 transition-colors"
                        >
                          <Eye className="w-3 h-3" />
                          <span>
                            {viewersCount} {viewersCount === 1 ? 'viewer' : 'viewers'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions (Viewer List, Download, Re-share, Delete) */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveViewerStatus(status)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                      title="View list of people who saw this status"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="hidden md:inline">Viewers</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(status)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                      title="Download status media"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span className="hidden md:inline">Download</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReshare(status)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      title="Re-share as an active 24h status"
                    >
                      <Share2 className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Re-Share</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(status.id)}
                      className="p-1.5 rounded-xl hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 transition-colors"
                      title="Delete from archive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-400">
          <span>{archivedStatuses.length} memories saved in private archive</span>
          <span className="text-cyan-300">End-to-End Private</span>
        </div>
      </div>

      {/* VIEWER LIST SUB-MODAL */}
      {activeViewerStatus && (
        <div
          className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setActiveViewerStatus(null)}
        >
          <div
            className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <h4 className="text-sm font-bold text-white">
                  Viewer List ({activeViewerStatus.views?.length || 0})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveViewerStatus(null)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 py-1">
              {!activeViewerStatus.views || activeViewerStatus.views.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No views recorded for this memory.
                </div>
              ) : (
                activeViewerStatus.views.map((viewer) => (
                  <div
                    key={viewer.userId}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-950 border border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={viewer.userAvatar}
                        name={viewer.userName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {viewer.userName}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          @{viewer.userUsername}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-cyan-400 font-mono">
                      {new Date(viewer.viewedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 text-center text-[10px] text-slate-400">
              Only you can see who viewed your archived status.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

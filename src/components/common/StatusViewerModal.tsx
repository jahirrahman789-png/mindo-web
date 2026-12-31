import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Eye,
  Star,
  Download,
  Trash2,
  Share2,
  Heart,
  Send,
  Plus,
  Lock,
  ChevronLeft,
  ChevronRight,
  Smile,
} from 'lucide-react';
import { User, UserStatus } from '../../types';
import { statusService, chatService } from '../../services';
import { Avatar } from './Avatar';
import { EmojiPicker } from './EmojiPicker';

interface StatusViewerModalProps {
  statuses: UserStatus[];
  initialIndex?: number;
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

const DEFAULT_REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '🔥'];

export const StatusViewerModal: React.FC<StatusViewerModalProps> = ({
  statuses,
  initialIndex = 0,
  currentUser,
  isOpen,
  onClose,
  onStatusUpdated,
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showViewerList, setShowViewerList] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showFloatingReaction, setShowFloatingReaction] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const currentStatus = statuses[currentIndex];
  const isOwner = currentStatus?.userId === currentUser.id;

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    setCurrentIndex(initialIndex);
    setProgress(0);
  }, [initialIndex]);

  // Record view when opening status
  useEffect(() => {
    if (!currentStatus || !isOpen) return;
    statusService.recordView(currentStatus.id, currentUser);
  }, [currentStatus?.id, isOpen, currentUser]);

  // Story progression timer (5 seconds per slide)
  useEffect(() => {
    if (!isOpen || isPaused || showViewerList || showEmojiPicker || !currentStatus) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (currentIndex < statuses.length - 1) {
            setCurrentIndex((idx) => idx + 1);
            return 0;
          } else {
            onClose();
            return 100;
          }
        }
        return prev + 2; // 50 ticks * 100ms = 5000ms
      });
    }, 100);

    return () => clearInterval(interval);
  }, [isOpen, isPaused, showViewerList, showEmojiPicker, currentIndex, statuses.length, onClose, currentStatus]);

  if (!isOpen || !currentStatus) return null;

  const handleNext = () => {
    if (currentIndex < statuses.length - 1) {
      setCurrentIndex((idx) => idx + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((idx) => idx - 1);
      setProgress(0);
    }
  };

  const handleReact = async (emoji: string) => {
    await statusService.reactToStatus(currentStatus.id, emoji, currentUser);
    setShowFloatingReaction(false);
    setShowEmojiPicker(false);
    showToast(`Reacted with ${emoji}`);

    // Also send mindful reflection into direct conversation with creator
    try {
      const convs = await chatService.getConversations();
      const existingConv = convs.find(
        (c) => !c.isGroup && c.participants.some((p) => p.id === currentStatus.userId)
      );
      if (existingConv) {
        await chatService.sendMessage(
          existingConv.id,
          `Reacted ${emoji} to your 24h status: "${currentStatus.caption || currentStatus.type}"`,
          currentUser
        );
      }
    } catch {
      // ignore
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;

    try {
      const convs = await chatService.getConversations();
      const existingConv = convs.find(
        (c) => !c.isGroup && c.participants.some((p) => p.id === currentStatus.userId)
      );
      if (existingConv) {
        await chatService.sendMessage(
          existingConv.id,
          `Replied to your status: ${replyText.trim()}`,
          currentUser
        );
        showToast('Reply sent to conversation');
        setReplyText('');
      } else {
        showToast('Status reflection noted');
        setReplyText('');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send status reply');
    }
  };

  const handleDelete = async () => {
    if (!isOwner) return;
    await statusService.deleteStatus(currentStatus.id, currentUser.id);
    showToast('Status removed from active feed');
    if (onStatusUpdated) onStatusUpdated();
    onClose();
  };

  const handleDownload = () => {
    if (currentStatus.type === 'photo' || currentStatus.type === 'video') {
      const a = document.createElement('a');
      a.href = currentStatus.content;
      a.download = `mindo_status_${currentStatus.id}.${currentStatus.type === 'video' ? 'mp4' : 'jpg'}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('Downloading status media...');
    } else {
      showToast('Text status archived in notes');
    }
  };

  // Touch Long-press for Emoji Reactions Bar
  const handleTouchStart = () => {
    setIsPaused(true);
    longPressTimerRef.current = setTimeout(() => {
      setShowFloatingReaction(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate(35); } catch {}
      }
    }, 450);
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const viewers = currentStatus.views || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-8 z-60 bg-cyan-600/90 text-white text-xs px-4 py-2 rounded-full shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
          {toastMessage}
        </div>
      )}

      {/* Main Story Container */}
      <div
        className="relative w-full max-w-sm sm:max-w-md h-[92vh] max-h-[820px] rounded-3xl bg-slate-950 overflow-hidden shadow-2xl flex flex-col border border-slate-800"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={() => setIsPaused(true)}
        onMouseUp={() => setIsPaused(false)}
      >
        {/* Progress Bar Segments */}
        <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-1.5">
          {statuses.map((s, idx) => (
            <div key={s.id} className="h-1 flex-1 bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-100 ease-linear rounded-full"
                style={{
                  width:
                    idx < currentIndex
                      ? '100%'
                      : idx === currentIndex
                      ? `${progress}%`
                      : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Top Story Header Bar */}
        <div className="absolute top-6 left-3 right-3 z-30 flex items-center justify-between text-white drop-shadow">
          <div className="flex items-center gap-2.5">
            {/* Avatar with optional Close Friends Emerald Ring */}
            <div
              className={`p-0.5 rounded-full ${
                currentStatus.isCloseFriendsOnly
                  ? 'ring-2 ring-emerald-400 bg-emerald-500/20'
                  : 'ring-2 ring-cyan-400/80'
              }`}
            >
              <Avatar
                src={currentStatus.userAvatar}
                name={currentStatus.userName}
                size="sm"
              />
            </div>

            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold leading-tight truncate">
                  {currentStatus.userName}
                </span>
                {currentStatus.isCloseFriendsOnly && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-emerald-500/30 text-emerald-300 text-[9px] font-bold border border-emerald-400/40">
                    <Star className="w-2.5 h-2.5 fill-emerald-300" />
                    <span>Close Friends</span>
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-300">
                @{currentStatus.userUsername} · 24h Story
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isOwner && (
              <button
                type="button"
                onClick={handleDelete}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-rose-400 flex items-center justify-center transition-colors"
                title="Delete status"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-colors"
              title="Download media"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Central Content Area */}
        <div className="relative flex-1 w-full h-full flex items-center justify-center bg-black overflow-hidden">
          {/* PHOTO STATUS (Full size display without cropping) */}
          {currentStatus.type === 'photo' && (
            <img
              src={currentStatus.content}
              alt="Status"
              className="w-full h-full object-contain select-none"
            />
          )}

          {/* VIDEO STATUS (Full size display without cropping) */}
          {currentStatus.type === 'video' && (
            <video
              src={currentStatus.content}
              autoPlay
              loop
              playsInline
              className="w-full h-full object-contain select-none"
            />
          )}

          {/* TEXT STATUS */}
          {currentStatus.type === 'text' && (
            <div
              className={`w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br ${
                currentStatus.backgroundColor || 'from-cyan-950 via-teal-950 to-slate-950'
              }`}
            >
              <p className="text-xl sm:text-2xl font-semibold text-white leading-relaxed drop-shadow-md">
                "{currentStatus.content}"
              </p>
            </div>
          )}

          {/* Caption Overlay */}
          {currentStatus.caption && currentStatus.type !== 'text' && (
            <div className="absolute bottom-20 left-4 right-4 z-20 p-3 rounded-2xl bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs leading-relaxed">
              {currentStatus.caption}
            </div>
          )}

          {/* Navigation Tap Zones */}
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-0 top-16 bottom-20 w-1/4 z-10 flex items-center justify-start pl-2 text-white/40 hover:text-white transition-opacity"
            aria-label="Previous story"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-0 top-16 bottom-20 w-1/4 z-10 flex items-center justify-end pr-2 text-white/40 hover:text-white transition-opacity"
            aria-label="Next story"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>

        {/* FLOATING EMOJI REACTIONS BAR (Instagram / WhatsApp Style on Long-Press or Quick React) */}
        {showFloatingReaction && (
          <div
            className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-full bg-slate-900/95 backdrop-blur-xl border border-slate-700 shadow-2xl flex items-center gap-2 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {DEFAULT_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleReact(emoji)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-lg hover:scale-125 transition-transform hover:bg-slate-800"
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setShowFloatingReaction(false);
                setShowEmojiPicker(true);
              }}
              className="w-7 h-7 rounded-full bg-slate-800 hover:bg-cyan-600/30 text-slate-300 hover:text-cyan-300 flex items-center justify-center transition-all hover:scale-110 border border-slate-700"
              title="More emojis"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* FULL EMOJI KEYBOARD POPOVER */}
        {showEmojiPicker && (
          <div
            className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50"
            onClick={(e) => e.stopPropagation()}
          >
            <EmojiPicker
              onSelectEmoji={(emoji) => handleReact(emoji)}
              onClose={() => setShowEmojiPicker(false)}
            />
          </div>
        )}

        {/* Bottom Bar: Owner Viewers List vs Follower Reply Box */}
        <div className="absolute bottom-0 left-0 right-0 z-30 p-3 bg-gradient-to-t from-black via-black/80 to-transparent">
          {isOwner ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowViewerList(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium backdrop-blur-md border border-white/10 transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  {viewers.length} {viewers.length === 1 ? 'view' : 'views'}
                </span>
                <span className="text-[10px] text-cyan-300">· Tap to see who viewed</span>
              </button>

              <div className="flex items-center gap-1.5 text-[11px] text-cyan-300">
                <Lock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Private Archive Saved</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFloatingReaction((prev) => !prev)}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 backdrop-blur-md"
                title="React with emojis"
              >
                <Smile className="w-5 h-5 text-cyan-400" />
              </button>

              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${currentStatus.userName}...`}
                className="flex-1 text-xs py-2.5 px-4 rounded-full bg-white/15 text-white placeholder:text-white/60 outline-none backdrop-blur-md border border-white/20 focus:border-cyan-400"
              />

              <button
                type="submit"
                disabled={!replyText.trim()}
                className="w-10 h-10 rounded-full bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-lg shadow-cyan-600/40"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* VIEWER LIST MODAL / SHEET (Strictly for Status Owner) */}
        {showViewerList && isOwner && (
          <div
            className="absolute inset-0 z-50 bg-black/90 backdrop-blur-xl p-5 flex flex-col justify-end animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <h4 className="text-sm font-bold text-white">Status Viewers ({viewers.length})</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowViewerList(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2 max-h-[60vh]">
              {viewers.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No views yet. Only approved followers can view your status.
                </div>
              ) : (
                viewers.map((viewer) => (
                  <div
                    key={viewer.userId}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-800/80"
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
                    <span className="text-[10px] text-cyan-400 font-mono tabular-nums">
                      {new Date(viewer.viewedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-slate-800 text-center">
              <span className="text-[10px] text-slate-400">
                Viewer list is private and only visible to you.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

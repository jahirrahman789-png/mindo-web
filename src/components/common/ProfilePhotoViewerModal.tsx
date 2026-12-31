import React, { useState, useEffect } from 'react';
import { X, Download, Share2, Camera, Trash2, ZoomIn, ZoomOut, RotateCw, Maximize2, Sparkles, Check } from 'lucide-react';
import { User } from '../../types';
import { formatLastSeen } from '../../utils/presence';

interface ProfilePhotoViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  photoUrl: string;
  user: {
    name: string;
    username?: string;
    avatar?: string;
    statusMessage?: string;
    bio?: string;
    presence?: User['presence'];
    lastSeen?: string;
    joinedAt?: string;
    id?: string;
  };
  isCurrentUser?: boolean;
  onChangePhoto?: () => void;
  onRemovePhoto?: () => void;
}

export const ProfilePhotoViewerModal: React.FC<ProfilePhotoViewerModalProps> = ({
  isOpen,
  onClose,
  photoUrl,
  user,
  isCurrentUser = false,
  onChangePhoto,
  onRemovePhoto,
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [viewShape, setViewShape] = useState<'circle' | 'square'>('square');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [imageLoaded, setImageLoaded] = useState<boolean>(false);

  // Reset transforms whenever photo changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setZoomLevel(1);
      setRotation(0);
      setImageLoaded(false);
    }
  }, [isOpen, photoUrl]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.25, 3));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.25, 0.75));
  const handleResetZoom = () => {
    setZoomLevel(1);
    setRotation(0);
  };
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360);

  const handleDownload = async () => {
    try {
      const response = await fetch(photoUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      const cleanName = (user.username || user.name || 'mindo_photo').replace(/[^a-zA-Z0-9_-]/g, '_');
      link.download = `${cleanName}_profile_photo.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      // Fallback direct link open
      const link = document.createElement('a');
      link.href = photoUrl;
      link.target = '_blank';
      link.download = 'profile_photo.jpg';
      link.click();
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${user.name}'s MINDO Profile Photo`,
          text: `Check out ${user.name}'s mindful profile photo on MINDO`,
          url: photoUrl,
        });
        return;
      } catch {
        // user cancelled or share failed
      }
    }

    try {
      await navigator.clipboard.writeText(photoUrl);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const presenceColor =
    user.presence === 'online'
      ? 'bg-emerald-500'
      : user.presence === 'focus'
      ? 'bg-cyan-500'
      : user.presence === 'away'
      ? 'bg-amber-500'
      : 'bg-slate-500';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${user.name}'s Profile Photo`}
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between animate-in fade-in duration-200 select-none overflow-hidden"
      onClick={onClose}
    >
      {/* Top Header Bar (WhatsApp / Instagram style) */}
      <div
        className="h-16 px-4 sm:px-6 bg-gradient-to-b from-black/90 via-black/60 to-transparent flex items-center justify-between z-20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: User Identity Info */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            title="Close viewer (ESC)"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-semibold text-white truncate">
                {user.name}
              </span>
              {user.presence && (
                <span
                  className={`w-2.5 h-2.5 rounded-full ${presenceColor} shrink-0 ring-2 ring-black`}
                  title={`Status: ${user.presence}`}
                />
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              {user.username && <span className="font-mono text-cyan-400">@{user.username}</span>}
              {user.presence && (
                <span className="hidden sm:inline text-slate-400">
                  · {formatLastSeen(user.lastSeen, user.presence, true)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Circular / Square shape preview toggle */}
          <button
            onClick={() => setViewShape((prev) => (prev === 'square' ? 'circle' : 'square'))}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-slate-200 transition-colors"
            title="Toggle between circular avatar and full square photo"
          >
            <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
            <span className="capitalize">{viewShape} View</span>
          </button>

          {/* Download Photo */}
          <button
            onClick={handleDownload}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            title="Save / Download Photo"
            aria-label="Download photo"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Share Photo / Copy Link */}
          <button
            onClick={handleShare}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors relative"
            title={isCopied ? 'Link Copied!' : 'Share Photo'}
            aria-label="Share photo"
          >
            {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
          </button>

          {/* Current User Quick Change & Remove Actions */}
          {isCurrentUser && onChangePhoto && (
            <button
              onClick={() => {
                onClose();
                onChangePhoto();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white text-xs font-semibold shadow-lg shadow-cyan-900/30 transition-all ml-1"
              title="Change Profile Photo"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Change Photo</span>
            </button>
          )}

          {isCurrentUser && onRemovePhoto && (
            <button
              onClick={() => {
                onClose();
                onRemovePhoto();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 transition-colors"
              title="Remove Profile Photo"
              aria-label="Remove profile photo"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Photo Center Viewport with Pan / Zoom */}
      <div
        className="flex-1 flex items-center justify-center p-4 relative overflow-hidden"
        onClick={(e) => {
          // Double click on image resets zoom, click backdrop closes
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        {photoUrl && photoUrl.trim() !== '' && photoUrl !== 'clean-white' ? (
          <div
            className={`relative transition-all duration-200 max-w-[90vw] max-h-[75vh] flex items-center justify-center ${
              viewShape === 'circle' ? 'rounded-full overflow-hidden ring-4 ring-cyan-500/40 shadow-2xl shadow-cyan-500/20' : 'rounded-2xl overflow-hidden shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photoUrl}
              alt={user.name}
              onLoad={() => setImageLoaded(true)}
              style={{
                transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                transition: 'transform 0.15s ease-out',
              }}
              className={`max-w-[85vw] max-h-[70vh] sm:max-h-[75vh] object-contain select-none transition-opacity duration-300 ${
                imageLoaded ? 'opacity-100' : 'opacity-20'
              }`}
              draggable={false}
            />

            {!imageLoaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>
        ) : (
          <div
            className={`w-64 h-64 sm:w-80 sm:h-80 ${
              viewShape === 'circle' ? 'rounded-full' : 'rounded-3xl'
            } bg-white border-4 border-slate-200 shadow-2xl flex flex-col items-center justify-center p-6 text-center select-none ring-4 ring-slate-100`}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-6xl sm:text-7xl font-bold text-slate-900 mb-2">
              {user.name ? user.name.substring(0, 2).toUpperCase() : 'M'}
            </span>
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
              Clean White Background Active
            </span>
          </div>
        )}

        {/* Floating Zoom & Rotate Controls (WhatsApp Style) */}
        <div
          className="absolute bottom-6 right-6 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-slate-700/80 shadow-2xl z-20"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleZoomOut}
            disabled={zoomLevel <= 0.75}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 transition-colors"
            title="Zoom Out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono text-cyan-400 px-1 tabular-nums">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            onClick={handleZoomIn}
            disabled={zoomLevel >= 3}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 transition-colors"
            title="Zoom In"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-slate-700 mx-0.5" />
          <button
            onClick={handleRotate}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Rotate 90°"
            aria-label="Rotate 90 degrees"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          {(zoomLevel !== 1 || rotation !== 0) && (
            <button
              onClick={handleResetZoom}
              className="text-[10px] text-cyan-400 hover:underline px-2"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Bottom Footer Info Bar (Instagram / WhatsApp Caption & Status) */}
      <div
        className="px-4 sm:px-6 py-4 bg-gradient-to-t from-black/90 via-black/70 to-transparent flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left z-20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col gap-0.5 max-w-xl">
          {user.statusMessage ? (
            <p className="text-xs sm:text-sm text-cyan-200 font-medium italic">
              "{user.statusMessage}"
            </p>
          ) : user.bio ? (
            <p className="text-xs text-slate-300">{user.bio}</p>
          ) : (
            <p className="text-xs text-slate-400">"Understand Minds, Connect Hearts."</p>
          )}
          <span className="text-[11px] text-slate-500">
            MINDO Mindful Profile · End-to-End Secure
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-cyan-400 bg-cyan-950/60 border border-cyan-800/60 px-3 py-1 rounded-full">
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span>Profile Sanctuary</span>
          </span>
        </div>
      </div>
    </div>
  );
};

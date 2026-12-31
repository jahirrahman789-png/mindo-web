import React, { useState, useRef } from 'react';
import { X, Image, Video, Type, Sparkles, Star, Upload, Check } from 'lucide-react';
import { User, StatusContentType } from '../../types';
import { statusService, storageService } from '../../services';
import { Button } from './Button';

interface StatusCreatorModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const GRADIENT_PRESETS = [
  { id: 'cyan', label: 'MINDO Cyan', bg: 'from-cyan-950 via-teal-950 to-slate-950', text: 'text-cyan-200' },
  { id: 'indigo', label: 'Midnight Indigo', bg: 'from-indigo-950 via-slate-950 to-zinc-950', text: 'text-indigo-200' },
  { id: 'emerald', label: 'Deep Emerald', bg: 'from-emerald-950 via-teal-950 to-slate-950', text: 'text-emerald-200' },
  { id: 'rose', label: 'Sunset Rose', bg: 'from-rose-950 via-pink-950 to-slate-950', text: 'text-rose-200' },
  { id: 'obsidian', label: 'Pure Obsidian', bg: 'from-zinc-900 via-neutral-950 to-black', text: 'text-slate-100' },
];

const SAMPLE_MINDFUL_PHOTOS = [
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=800&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1470240731273-7821a6eeb6bd?w=800&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1499209974431-9dddcece7f88?w=800&auto=format&fit=crop&q=80',
];

export const StatusCreatorModal: React.FC<StatusCreatorModalProps> = ({
  user,
  isOpen,
  onClose,
  onCreated,
}) => {
  const [activeType, setActiveType] = useState<StatusContentType>('photo');
  const [caption, setCaption] = useState('');
  const [textContent, setTextContent] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(GRADIENT_PRESETS[0]);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState(SAMPLE_MINDFUL_PHOTOS[0]);
  const [videoUrl, setVideoUrl] = useState('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4');
  const [isCloseFriendsOnly, setIsCloseFriendsOnly] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const type = file.type.startsWith('video') ? 'video' : 'image';
      const uploadRes = await storageService.uploadAttachment(file, 'statuses', () => {});
      if (type === 'video') {
        setVideoUrl(uploadRes.url);
        setActiveType('video');
      } else {
        setSelectedPhotoUrl(uploadRes.url);
        setActiveType('photo');
      }
    } catch {
      // Local fallback preview
      const localUrl = URL.createObjectURL(file);
      if (file.type.startsWith('video')) {
        setVideoUrl(localUrl);
        setActiveType('video');
      } else {
        setSelectedPhotoUrl(localUrl);
        setActiveType('photo');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeType === 'text' && !textContent.trim()) return;
    setIsSubmitting(true);

    try {
      let content = selectedPhotoUrl;
      if (activeType === 'text') content = textContent.trim();
      if (activeType === 'video') content = videoUrl;

      await statusService.createStatus(user, {
        type: activeType,
        content,
        caption: caption.trim(),
        backgroundColor: activeType === 'text' ? selectedGradient.bg : undefined,
        isCloseFriendsOnly,
      });

      onCreated();
      onClose();
    } catch (err) {
      console.error('Failed to create status', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Create 24h Status</h3>
              <p className="text-[11px] text-slate-400">
                Visible to approved followers · Saves to private archive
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

        {/* Content Type Selector */}
        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveType('photo')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
              activeType === 'photo'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Image className="w-4 h-4" />
            <span>Photo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveType('video')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
              activeType === 'video'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Video</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveType('text')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
              activeType === 'text'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Type className="w-4 h-4" />
            <span>Text</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 flex-1 overflow-y-auto space-y-4">
          {/* PHOTO STAGE */}
          {activeType === 'photo' && (
            <div className="space-y-3">
              <div className="relative aspect-4/3 w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800">
                <img
                  src={selectedPhotoUrl}
                  alt="Status preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-black text-xs font-medium text-white flex items-center gap-2 shadow-lg backdrop-blur-sm border border-white/20 transition-all active:scale-95"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isUploading ? 'Uploading...' : 'Upload Photo'}</span>
                </button>
              </div>

              {/* Sample Photo Presets */}
              <div className="space-y-1">
                <span className="text-[11px] text-slate-400">Or choose a mindful sanctuary photo:</span>
                <div className="grid grid-cols-4 gap-2">
                  {SAMPLE_MINDFUL_PHOTOS.map((url, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedPhotoUrl(url)}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-transform active:scale-95 ${
                        selectedPhotoUrl === url ? 'border-cyan-400 ring-2 ring-cyan-400/30' : 'border-transparent'
                      }`}
                    >
                      <img src={url} alt={`Preset ${i}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VIDEO STAGE */}
          {activeType === 'video' && (
            <div className="space-y-3">
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                <video
                  src={videoUrl}
                  controls
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-black text-xs font-medium text-white flex items-center gap-2 shadow-lg backdrop-blur-sm border border-white/20 transition-all active:scale-95"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isUploading ? 'Uploading...' : 'Upload Video'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TEXT STAGE */}
          {activeType === 'text' && (
            <div className="space-y-3">
              <div
                className={`relative aspect-4/3 w-full rounded-2xl p-6 bg-gradient-to-br ${selectedGradient.bg} border border-slate-800 flex flex-col items-center justify-center text-center shadow-inner`}
              >
                <textarea
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Share a reflection, insight, or status thought..."
                  rows={4}
                  className={`w-full bg-transparent text-center font-medium text-lg outline-none resize-none placeholder:text-slate-500 ${selectedGradient.text}`}
                  maxLength={240}
                  autoFocus
                />
                <span className="absolute bottom-3 right-4 text-[10px] text-slate-400 font-mono">
                  {textContent.length}/240
                </span>
              </div>

              {/* Gradient Theme Selector */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">Background Mood:</span>
                <div className="flex items-center gap-2">
                  {GRADIENT_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedGradient(p)}
                      className={`flex-1 py-1.5 rounded-xl text-[10px] font-semibold bg-gradient-to-r ${p.bg} border transition-all ${
                        selectedGradient.id === p.id
                          ? 'border-cyan-400 ring-2 ring-cyan-400/40 text-white'
                          : 'border-slate-800 text-slate-300'
                      }`}
                    >
                      {p.label.split(' ')[1] || p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept={activeType === 'video' ? 'video/*' : 'image/*'}
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Caption Input */}
          {activeType !== 'text' && (
            <div>
              <label className="text-[11px] font-medium text-slate-300 block mb-1">
                Caption
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a mindful thought or description..."
                className="w-full text-xs p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 outline-none focus:border-cyan-500"
                maxLength={140}
              />
            </div>
          )}

          {/* Close Friends Toggle (Instagram style) */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 fill-emerald-400" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <span>Close Friends Only</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 font-medium">
                    Private
                  </span>
                </p>
                <p className="text-[10px] text-slate-400">
                  Only approved close friends can view this status
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsCloseFriendsOnly(!isCloseFriendsOnly)}
              className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                isCloseFriendsOnly ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  isCloseFriendsOnly ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Footer Submit */}
          <div className="pt-2 flex items-center justify-between">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-cyan-400" />
              <span>Autosaves to Private Archive</span>
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || (activeType === 'text' && !textContent.trim())}
                className="bg-cyan-600 hover:bg-cyan-500"
              >
                {isSubmitting ? 'Posting...' : 'Share Status'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

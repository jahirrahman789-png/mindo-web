import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  Camera,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Check,
  Sparkles,
  Trash2,
  Sliders,
  Image as ImageIcon,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../hooks';
import { storageService } from '../../services';

export const MINDFUL_AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=300&auto=format&fit=crop&q=80',
];

interface ProfilePhotoEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (newAvatarUrl: string) => void;
}

type TabType = 'upload' | 'camera' | 'presets';

export const ProfilePhotoEditorModal: React.FC<ProfilePhotoEditorModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user, updateProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>('upload');
  const [selectedImageSrc, setSelectedImageSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Camera stream refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);

  // Hidden file input
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Stop camera when closing or switching tabs
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setSelectedImageSrc(null);
      setZoom(1);
      setRotation(0);
      setPanOffset({ x: 0, y: 0 });
      setErrorMsg(null);
      setUploadProgress(null);
    }
  }, [isOpen, stopCamera]);

  useEffect(() => {
    if (activeTab !== 'camera') {
      stopCamera();
    }
  }, [activeTab, stopCamera]);

  if (!isOpen || !user) return null;

  // 1. File Upload Handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPEG, PNG, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setSelectedImageSrc(event.target?.result as string);
      setZoom(1);
      setRotation(0);
      setPanOffset({ x: 0, y: 0 });
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // 2. Camera Start
  const startCamera = async () => {
    setErrorMsg(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsCameraActive(true);
    } catch (err) {
      console.warn('Camera stream error:', err);
      setErrorMsg('Camera access was denied or is unavailable. Please upload a photo from your files.');
    }
  };

  const captureCameraPhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const tempCanvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
    tempCanvas.width = size;
    tempCanvas.height = size;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    const startX = ((video.videoWidth || size) - size) / 2;
    const startY = ((video.videoHeight || size) - size) / 2;
    ctx.drawImage(video, startX, startY, size, size, 0, 0, size, size);

    const dataUrl = tempCanvas.toDataURL('image/jpeg', 0.92);
    setSelectedImageSrc(dataUrl);
    setZoom(1);
    setRotation(0);
    setPanOffset({ x: 0, y: 0 });
    stopCamera();
    setActiveTab('upload');
  };

  // 3. Preset Selection
  const handleSelectPreset = (presetUrl: string) => {
    setSelectedImageSrc(presetUrl);
    setZoom(1);
    setRotation(0);
    setPanOffset({ x: 0, y: 0 });
  };

  // 4. Pan & Drag Event Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!selectedImageSrc) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPanOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!selectedImageSrc || e.touches.length !== 1) return;
    setIsDragging(true);
    const touch = e.touches[0];
    dragStartRef.current = { x: touch.clientX - panOffset.x, y: touch.clientY - panOffset.y };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    setPanOffset({
      x: touch.clientX - dragStartRef.current.x,
      y: touch.clientY - dragStartRef.current.y,
    });
  };

  const handleTouchEnd = () => setIsDragging(false);

  // 5. Render Cropped Output to Canvas and Upload
  const generateCroppedBlob = (): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      if (!selectedImageSrc) {
        return reject(new Error('No image loaded'));
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const targetSize = 600; // Optimal 600x600 high definition square avatar
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context unavailable'));

        ctx.clearRect(0, 0, targetSize, targetSize);

        ctx.save();
        ctx.translate(targetSize / 2, targetSize / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(zoom, zoom);

        // Adjust pan proportionally to target size
        const scaleFactor = targetSize / 260; // 260px is viewport diameter
        ctx.translate(panOffset.x * scaleFactor, panOffset.y * scaleFactor);

        // Draw image centered
        const aspect = img.width / img.height;
        let renderW = targetSize;
        let renderH = targetSize;
        if (aspect >= 1) {
          renderW = targetSize * aspect;
          renderH = targetSize;
        } else {
          renderW = targetSize;
          renderH = targetSize / aspect;
        }

        ctx.drawImage(img, -renderW / 2, -renderH / 2, renderW, renderH);
        ctx.restore();

        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Canvas to Blob conversion failed'));
          },
          'image/jpeg',
          0.92
        );
      };
      img.onerror = () => reject(new Error('Failed to load image for cropping'));
      img.src = selectedImageSrc;
    });
  };

  // 6. Save Profile Photo Action
  const handleSaveProfilePhoto = async () => {
    if (!selectedImageSrc) return;
    setIsSaving(true);
    setErrorMsg(null);
    setUploadProgress(10);

    try {
      const croppedBlob = await generateCroppedBlob();
      const file = new File([croppedBlob], `avatar_${Date.now()}.jpg`, { type: 'image/jpeg' });

      // Upload to Firebase Storage with progress callback
      setUploadProgress(30);
      const downloadUrl = await storageService.uploadAvatar(
        file,
        user.id,
        (percent) => setUploadProgress(Math.max(30, percent))
      );

      // Save to user profile & persistent local cache
      setUploadProgress(95);
      await updateProfile({ avatar: downloadUrl });

      setUploadProgress(100);
      if (onSuccess) onSuccess(downloadUrl);
      onClose();
    } catch (err: unknown) {
      console.error('Failed to save profile photo:', err);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile photo. Please try again.');
    } finally {
      setIsSaving(false);
      setUploadProgress(null);
    }
  };

  // 7. Remove Profile Photo Action (Clean White Background)
  const handleRemovePhoto = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      await updateProfile({ avatar: '' });
      if (onSuccess) onSuccess('');
      onClose();
    } catch (err: unknown) {
      setErrorMsg('Failed to reset profile photo.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile Photo Editor"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900 dark:bg-zinc-950 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col z-10 max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-400">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Profile Photo</h3>
              <p className="text-[11px] text-slate-400">Instagram & WhatsApp Style Mindful Presence</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Tabs: Upload / Camera / Presets */}
        <div className="p-2 sm:p-3 bg-slate-950/60 border-b border-slate-800/60 flex items-center gap-1.5 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'upload'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Photo</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('camera');
              startCamera();
            }}
            className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'camera'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Camera</span>
          </button>

          <button
            onClick={() => setActiveTab('presets')}
            className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'presets'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Presets</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto flex flex-col items-center">
          {errorMsg && (
            <div className="w-full mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: UPLOAD & CROP */}
          {activeTab === 'upload' && (
            <div className="w-full flex flex-col items-center gap-4">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />

              {!selectedImageSrc ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-64 border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-3xl flex flex-col items-center justify-center gap-3 p-6 cursor-pointer bg-slate-950/40 hover:bg-cyan-500/5 transition-all group"
                >
                  <div className="w-16 h-16 rounded-full bg-cyan-500/10 group-hover:scale-110 flex items-center justify-center text-cyan-400 transition-transform">
                    <Upload className="w-8 h-8" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-white">Click or drag a photo here</p>
                    <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WebP up to 15MB</p>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-800 text-cyan-300 border border-slate-700">
                    Browse Files
                  </span>
                </div>
              ) : (
                /* Interactive Instagram & WhatsApp Circular Crop Viewfinder */
                <div className="w-full flex flex-col items-center gap-4">
                  <div
                    className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden bg-black/90 cursor-grab active:cursor-grabbing border border-slate-800 shadow-inner flex items-center justify-center"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    {/* The draggable, scalable, rotatable Image */}
                    <img
                      src={selectedImageSrc}
                      alt="Crop target"
                      draggable={false}
                      style={{
                        transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                        transformOrigin: 'center center',
                        transition: isDragging ? 'none' : 'transform 0.1s ease-out',
                      }}
                      className="max-w-none w-64 h-64 sm:w-72 sm:h-72 object-cover pointer-events-none select-none"
                    />

                    {/* WhatsApp Circular Aperture Mask Overlay */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      {/* Dimmed backdrop outside the circle */}
                      <div className="w-56 h-56 rounded-full border-2 border-cyan-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] ring-2 ring-white/30" />
                    </div>

                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-[10px] text-slate-300 pointer-events-none">
                      Drag to align
                    </div>
                  </div>

                  {/* Adjustment Controls: Zoom & Rotate */}
                  <div className="w-full max-w-xs flex items-center justify-between gap-3 p-2 rounded-2xl bg-slate-950/80 border border-slate-800">
                    <button
                      onClick={() => setZoom((prev) => Math.max(prev - 0.2, 1))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>

                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(parseFloat(e.target.value))}
                      className="flex-1 accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                    />

                    <button
                      onClick={() => setZoom((prev) => Math.min(prev + 0.2, 3))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setRotation((prev) => (prev + 90) % 360)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors ml-1"
                      title="Rotate 90°"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Change Source Image button */}
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-cyan-400 hover:underline flex items-center gap-1"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Choose a different photo</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE CAMERA CAPTURE */}
          {activeTab === 'camera' && (
            <div className="w-full flex flex-col items-center gap-4">
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden bg-black border border-slate-800 flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />

                {/* Circular Framing Guide */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-56 h-56 rounded-full border-2 border-dashed border-cyan-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]" />
                </div>

                {!isCameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center bg-slate-950">
                    <Camera className="w-8 h-8 text-cyan-400 animate-pulse" />
                    <p className="text-xs text-slate-300">Requesting camera access...</p>
                  </div>
                )}
              </div>

              {isCameraActive && (
                <button
                  type="button"
                  onClick={captureCameraPhoto}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-cyan-900/40 active:scale-95 transition-all"
                >
                  <Camera className="w-4 h-4" />
                  <span>Take Snap Photo</span>
                </button>
              )}
            </div>
          )}

          {/* TAB 3: MINDFUL PRESETS */}
          {activeTab === 'presets' && (
            <div className="w-full flex flex-col items-center gap-4">
              <p className="text-xs text-slate-400 text-center">
                Select an aesthetic mindful persona crafted for authentic connection.
              </p>

              <div className="grid grid-cols-4 gap-3">
                {MINDFUL_AVATAR_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden transition-all p-0.5 ${
                      selectedImageSrc === preset
                        ? 'ring-4 ring-cyan-400 scale-105 shadow-lg shadow-cyan-500/30'
                        : 'opacity-70 hover:opacity-100 hover:scale-105'
                    }`}
                  >
                    <img
                      src={preset}
                      alt={`Preset ${idx + 1}`}
                      className="w-full h-full object-cover rounded-full"
                    />
                    {selectedImageSrc === preset && (
                      <div className="absolute inset-0 bg-cyan-950/40 flex items-center justify-center rounded-full">
                        <Check className="w-5 h-5 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Offscreen Canvas for Export */}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Modal Footer: Save Changes & Remove Button */}
        <div className="p-4 sm:p-5 border-t border-slate-800/80 bg-slate-950/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleRemovePhoto}
            disabled={isSaving}
            className="w-full sm:w-auto px-4 py-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove Photo</span>
          </button>

          <div className="w-full sm:w-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>

            {/* CLEAR SAVE CHANGES BUTTON WITH STATUS & PROGRESS */}
            <button
              type="button"
              onClick={handleSaveProfilePhoto}
              disabled={!selectedImageSrc || isSaving}
              className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-teal-600 to-sky-600 hover:from-cyan-500 hover:to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
            >
              {isSaving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>
                    {uploadProgress !== null ? `Saving Photo ${uploadProgress}%` : 'Saving Changes...'}
                  </span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

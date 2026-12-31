import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  Volume1,
  RotateCcw,
  Minimize2,
  Maximize2,
  Shield,
  Sparkles,
  Check,
} from 'lucide-react';
import { CallSession, webrtcService } from '../services/firebase/webrtcService';
import { User } from '../types';
import { Avatar } from './common/Avatar';

interface ActiveCallModalProps {
  activeCall: CallSession;
  currentUser: User;
  onEndCall: (duration?: number) => void;
}

export const ActiveCallModal: React.FC<ActiveCallModalProps> = ({
  activeCall,
  currentUser,
  onEndCall,
}) => {
  const isCaller = currentUser.id === activeCall.callerId;
  const partnerName = isCaller ? activeCall.calleeName : activeCall.callerName;
  const partnerAvatar = isCaller ? activeCall.calleeAvatar : activeCall.callerAvatar;

  // Local state
  const [duration, setDuration] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isVideoOff, setIsVideoOff] = useState<boolean>(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState<boolean>(activeCall.isSpeakerOn ?? true);
  const [speakerToast, setSpeakerToast] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isFlippingCamera, setIsFlippingCamera] = useState<boolean>(false);
  const [hasRemoteVideoTrack, setHasRemoteVideoTrack] = useState<boolean>(false);

  // Dedicated Audio & Video element references
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);

  // Local PiP Draggable State
  const [pipPosition, setPipPosition] = useState<{ x: number; y: number }>({ x: 20, y: 80 });
  const [isDraggingPip, setIsDraggingPip] = useState<boolean>(false);
  const dragStartRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 20,
    initialY: 80,
  });

  // Floating Minimized Badge Draggable State
  const [miniPosition, setMiniPosition] = useState<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? window.innerWidth - 220 : 100,
    y: 80,
  });
  const [isDraggingMini, setIsDraggingMini] = useState<boolean>(false);
  const miniDragStartRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 100,
    initialY: 80,
  });

  // Call timer (only increments when REAL connected status is confirmed)
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (activeCall.status === 'connected') {
      timer = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeCall.status]);

  // Autohide controls after inactivity in full video mode
  useEffect(() => {
    if (activeCall.type !== 'video' || isMinimized) return;
    const hideTimeout = setTimeout(() => {
      setShowControls(false);
    }, 6000);
    return () => clearTimeout(hideTimeout);
  }, [showControls, activeCall.type, isMinimized]);

  // Comprehensive Audio Route Application (Loudspeaker vs Earpiece)
  const applyAudioRoute = useCallback(async (speakerOn: boolean) => {
    const audioEl = remoteAudioRef.current;
    const videoEl = remoteVideoRef.current;

    // CRITICAL: Mute video element unconditionally to prevent dual-playback static buzzing & phase cancellation
    if (videoEl) {
      videoEl.muted = true;
    }

    if (!audioEl) return;

    if (speakerOn) {
      // 1. Loudspeaker Mode: 100% volume, wide-band audio
      audioEl.volume = 1.0;
      audioEl.muted = false;

      if (navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioOutputs = devices.filter((d) => d.kind === 'audiooutput');
          const speakerDevice = audioOutputs.find((d) =>
            /speaker|loudspeaker|handsfree|external/i.test(d.label)
          );
          if ('setSinkId' in audioEl && typeof (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId === 'function') {
            try {
              await (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId(speakerDevice?.deviceId || '');
            } catch {
              // browser policy restriction fallback
            }
          }
        } catch {
          // ignore
        }
      }
    } else {
      // 2. Earpiece Mode: Targeted receiver level for comfortable listening against the ear
      audioEl.volume = 0.22;
      audioEl.muted = false;

      if (navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioOutputs = devices.filter((d) => d.kind === 'audiooutput');
          const earpieceDevice = audioOutputs.find((d) =>
            /earpiece|receiver|phone|handset|internal|communications/i.test(d.label)
          );
          if ('setSinkId' in audioEl && typeof (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId === 'function') {
            try {
              if (earpieceDevice && earpieceDevice.deviceId) {
                await (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId(earpieceDevice.deviceId);
              } else {
                await (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId('communications').catch(async () => {
                  await (audioEl as unknown as { setSinkId: (id: string) => Promise<void> }).setSinkId('');
                });
              }
            } catch {
              // browser policy restriction fallback
            }
          }
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // Attach MediaStream to Video Element with robust mobile autoplay safety
  const bindStreamToMedia = useCallback(
    (stream: MediaStream | null) => {
      // 1. Attach audio stream to dedicated background audio element for continuous uninterrupted sound
      if (remoteAudioRef.current && stream) {
        if (remoteAudioRef.current.srcObject !== stream) {
          remoteAudioRef.current.srcObject = stream;
        }
        remoteAudioRef.current.play().catch(() => {});
        applyAudioRoute(isSpeakerOn);
      }

      // 2. Attach video stream to remote video element (MUST BE MUTED to prevent static loop)
      if (remoteVideoRef.current) {
        remoteVideoRef.current.muted = true;
        if (remoteVideoRef.current.srcObject !== stream) {
          remoteVideoRef.current.srcObject = stream;
        }
        if (stream) {
          remoteVideoRef.current
            .play()
            .then(() => {
              const hasVideo = stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live');
              setHasRemoteVideoTrack(hasVideo);
            })
            .catch(() => {});
        }
      }

      // 3. Attach to mini pip video if minimized (MUST BE MUTED)
      if (miniVideoRef.current && stream) {
        miniVideoRef.current.muted = true;
        if (miniVideoRef.current.srcObject !== stream) {
          miniVideoRef.current.srcObject = stream;
        }
        miniVideoRef.current.play().catch(() => {});
      }
    },
    [applyAudioRoute, isSpeakerOn]
  );

  // Attach Local Stream
  const bindLocalStream = useCallback((stream: MediaStream | null) => {
    if (localVideoRef.current) {
      if (localVideoRef.current.srcObject !== stream) {
        localVideoRef.current.srcObject = stream;
      }
      if (stream) {
        localVideoRef.current.muted = true;
        localVideoRef.current.play().catch(() => {});
      }
    }
  }, []);

  // Listen to remote stream updates
  useEffect(() => {
    const currentRemote = webrtcService.getRemoteStream();
    if (currentRemote) {
      bindStreamToMedia(currentRemote);
      const hasVideo = currentRemote.getVideoTracks().some((t) => t.enabled && t.readyState === 'live');
      setHasRemoteVideoTrack(hasVideo);
    }

    const unsub = webrtcService.subscribeRemoteStream((stream) => {
      bindStreamToMedia(stream);
      if (stream) {
        const hasVideo = stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live');
        setHasRemoteVideoTrack(hasVideo);
      } else {
        setHasRemoteVideoTrack(false);
      }
    });

    return () => {
      unsub();
    };
  }, [bindStreamToMedia]);

  // Listen to local stream updates
  useEffect(() => {
    const currentLocal = webrtcService.getLocalStream();
    if (currentLocal) {
      bindLocalStream(currentLocal);
    }

    const unsub = webrtcService.subscribeLocalStream((stream) => {
      bindLocalStream(stream);
    });

    return () => {
      unsub();
    };
  }, [bindLocalStream]);

  // Format call duration MM:SS or HH:MM:SS
  const formatTime = (secs: number) => {
    const hours = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const seconds = secs % 60;
    if (hours > 0) {
      return `${hours}:${mins < 10 ? '0' : ''}${mins}:${seconds < 10 ? '0' : ''}${seconds}`;
    }
    return `${mins}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  // Toggle Audio (Mute)
  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    webrtcService.toggleAudio(nextMuted);
  };

  // Toggle Video Camera
  const handleToggleVideo = () => {
    const nextVideoOff = !isVideoOff;
    setIsVideoOff(nextVideoOff);
    webrtcService.toggleVideo(nextVideoOff);
  };

  // Flip Camera (Front / Rear)
  const handleFlipCamera = async () => {
    if (isFlippingCamera) return;
    setIsFlippingCamera(true);
    try {
      await webrtcService.switchCamera();
    } finally {
      setIsFlippingCamera(false);
    }
  };

  // Toggle Loudspeaker / Earpiece
  const handleToggleSpeaker = () => {
    const nextSpeaker = !isSpeakerOn;
    setIsSpeakerOn(nextSpeaker);
    webrtcService.setSpeakerMode(nextSpeaker);
    applyAudioRoute(nextSpeaker);
    setSpeakerToast(nextSpeaker ? 'Loudspeaker Active (100% Volume)' : 'Earpiece Mode Active (Receiver Level)');
    setTimeout(() => setSpeakerToast(null), 2500);
  };

  // Dragging handlers for Local PiP Video
  const handlePipTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    setIsDraggingPip(true);
    const touch = e.touches[0];
    dragStartRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      initialX: pipPosition.x,
      initialY: pipPosition.y,
    };
  };

  const handlePipTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingPip) return;
    const touch = e.touches[0];
    const dx = touch.clientX - dragStartRef.current.startX;
    const dy = touch.clientY - dragStartRef.current.startY;
    const maxX = typeof window !== 'undefined' ? window.innerWidth - 120 : 300;
    const maxY = typeof window !== 'undefined' ? window.innerHeight - 160 : 500;
    setPipPosition({
      x: Math.max(10, Math.min(maxX, dragStartRef.current.initialX + dx)),
      y: Math.max(10, Math.min(maxY, dragStartRef.current.initialY + dy)),
    });
  };

  const handlePipTouchEnd = () => {
    setIsDraggingPip(false);
  };

  const handlePipMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDraggingPip(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: pipPosition.x,
      initialY: pipPosition.y,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - dragStartRef.current.startX;
      const dy = moveEvent.clientY - dragStartRef.current.startY;
      const maxX = window.innerWidth - 130;
      const maxY = window.innerHeight - 170;
      setPipPosition({
        x: Math.max(10, Math.min(maxX, dragStartRef.current.initialX + dx)),
        y: Math.max(10, Math.min(maxY, dragStartRef.current.initialY + dy)),
      });
    };

    const handleMouseUp = () => {
      setIsDraggingPip(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Dragging handlers for Floating Minimized Badge
  const handleMiniTouchStart = (e: React.TouchEvent) => {
    setIsDraggingMini(true);
    const touch = e.touches[0];
    miniDragStartRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      initialX: miniPosition.x,
      initialY: miniPosition.y,
    };
  };

  const handleMiniTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingMini) return;
    const touch = e.touches[0];
    const dx = touch.clientX - miniDragStartRef.current.startX;
    const dy = touch.clientY - miniDragStartRef.current.startY;
    const maxX = typeof window !== 'undefined' ? window.innerWidth - 210 : 200;
    const maxY = typeof window !== 'undefined' ? window.innerHeight - 90 : 400;
    setMiniPosition({
      x: Math.max(10, Math.min(maxX, miniDragStartRef.current.initialX + dx)),
      y: Math.max(10, Math.min(maxY, miniDragStartRef.current.initialY + dy)),
    });
  };

  const handleMiniTouchEnd = () => {
    setIsDraggingMini(false);
  };

  const handleMiniMouseDown = (e: React.MouseEvent) => {
    setIsDraggingMini(true);
    miniDragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: miniPosition.x,
      initialY: miniPosition.y,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - miniDragStartRef.current.startX;
      const dy = moveEvent.clientY - miniDragStartRef.current.startY;
      const maxX = window.innerWidth - 210;
      const maxY = window.innerHeight - 90;
      setMiniPosition({
        x: Math.max(10, Math.min(maxX, miniDragStartRef.current.initialX + dx)),
        y: Math.max(10, Math.min(maxY, miniDragStartRef.current.initialY + dy)),
      });
    };

    const handleMouseUp = () => {
      setIsDraggingMini(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // -------------------------------------------------------------
  // FLOATING MINIMIZED MODE (WhatsApp / Instagram PIP while chatting)
  // -------------------------------------------------------------
  if (isMinimized) {
    return (
      <div
        style={{ left: `${miniPosition.x}px`, top: `${miniPosition.y}px` }}
        onTouchStart={handleMiniTouchStart}
        onTouchMove={handleMiniTouchMove}
        onTouchEnd={handleMiniTouchEnd}
        onMouseDown={handleMiniMouseDown}
        className="fixed z-50 flex items-center gap-3 p-2.5 rounded-2xl bg-slate-900/95 border border-cyan-500/40 shadow-2xl backdrop-blur-xl text-white select-none cursor-move animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Dedicated Remote Audio Playback Element */}
        <audio ref={remoteAudioRef} autoPlay playsInline />

        {/* Remote mini video or avatar */}
        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-950 border border-slate-700 shrink-0 flex items-center justify-center">
          {activeCall.type === 'video' && hasRemoteVideoTrack ? (
            <video
              ref={miniVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <Avatar src={partnerAvatar} name={partnerName} size="sm" className="w-full h-full" />
          )}
          <span
            className={`absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-black ${
              activeCall.status === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400 animate-ping'
            }`}
          />
        </div>

        {/* Call Info */}
        <div className="flex flex-col min-w-0 pr-1">
          <span className="text-xs font-semibold text-white truncate max-w-[90px]">{partnerName}</span>
          <span className="text-[10px] font-mono text-cyan-300">
            {activeCall.status === 'connected' ? formatTime(duration) : 'Ringing...'}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsMinimized(false);
            }}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors"
            title="Expand Call View"
            aria-label="Expand Call View"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEndCall(duration);
            }}
            className="w-8 h-8 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-md transition-colors"
            title="End Call"
            aria-label="End Call"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL-SCREEN CALL INTERFACE (WhatsApp / Instagram Native Style)
  // -------------------------------------------------------------
  return (
    <div
      onClick={() => setShowControls((prev) => !prev)}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black select-none overflow-hidden animate-in fade-in duration-200"
    >
      {/* Dedicated Remote Audio Playback Element */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Floating Speaker Mode Feedback Toast */}
      {speakerToast && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 border border-cyan-500/50 text-cyan-300 text-xs font-semibold px-4 py-2 rounded-full shadow-2xl backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-4 h-4 text-cyan-400" />
          <span>{speakerToast}</span>
        </div>
      )}

      {/* 1. TOP STATUS BAR */}
      <div
        className={`absolute top-0 left-0 right-0 z-30 flex items-center justify-between p-4 sm:p-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shadow-md">
            <Shield className="w-4 h-4" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white drop-shadow-md">{partnerName}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold uppercase tracking-wider">
                {activeCall.type}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  activeCall.status === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400 animate-ping'
                }`}
              />
              <span className="text-xs font-mono text-cyan-200">
                {activeCall.status === 'connected' ? formatTime(duration) : 'Ringing...'}
              </span>
            </div>
          </div>
        </div>

        {/* Top Right Controls: Speaker Toggle & Minimize */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSpeaker}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border text-xs font-semibold transition-all active:scale-95 ${
              isSpeakerOn
                ? 'bg-cyan-500/30 border-cyan-400 text-cyan-200 shadow-lg shadow-cyan-950/40'
                : 'bg-amber-500/25 border-amber-500/60 text-amber-300 shadow-lg shadow-amber-950/40'
            }`}
            title={isSpeakerOn ? 'Loudspeaker Active (Click for Earpiece)' : 'Earpiece Mode Active (Click for Loudspeaker)'}
            aria-label="Toggle speaker mode"
          >
            {isSpeakerOn ? (
              <>
                <Volume2 className="w-4 h-4 text-cyan-300" />
                <span className="hidden sm:inline">Loudspeaker</span>
              </>
            ) : (
              <>
                <Volume1 className="w-4 h-4 text-amber-300" />
                <span className="hidden sm:inline">Earpiece</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="p-2.5 rounded-full bg-black/50 hover:bg-black/70 border border-white/20 text-slate-200 hover:text-white backdrop-blur-md transition-colors active:scale-95"
            title="Minimize call to chat"
            aria-label="Minimize call"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. MAIN STAGE (Remote Video or Voice Backdrop) */}
      <div className="relative flex-1 w-full h-full flex items-center justify-center bg-slate-950">
        {activeCall.type === 'video' ? (
          <>
            {/* Real Remote Video Viewport (Muted to eliminate static noise and loopback) */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                hasRemoteVideoTrack ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Backdrop if remote video is connecting or waiting */}
            {!hasRemoteVideoTrack && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-slate-950 via-slate-900 to-black">
                <div className="relative mb-6">
                  <div className="w-32 h-32 rounded-full ring-4 ring-cyan-500/30 flex items-center justify-center p-1 bg-slate-900 shadow-2xl">
                    <Avatar src={partnerAvatar} name={partnerName} size="xl" className="w-28 h-28" />
                  </div>
                  {activeCall.status === 'ringing' && (
                    <div className="absolute -inset-3 rounded-full border-2 border-cyan-400 animate-ping opacity-60 pointer-events-none" />
                  )}
                </div>
                <h3 className="text-xl font-bold text-white mb-2">{partnerName}</h3>
                <p className="text-xs text-cyan-300 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    {activeCall.status === 'connected'
                      ? 'Waiting for video stream...'
                      : 'Ringing WebRTC Peer...'}
                  </span>
                </p>
              </div>
            )}

            {/* DRAGGABLE LOCAL PiP CAMERA VIEW (Instagram / WhatsApp Style) */}
            <div
              style={{
                left: `${pipPosition.x}px`,
                top: `${pipPosition.y}px`,
                cursor: isDraggingPip ? 'grabbing' : 'grab',
              }}
              onTouchStart={handlePipTouchStart}
              onTouchMove={handlePipTouchMove}
              onTouchEnd={handlePipTouchEnd}
              onMouseDown={handlePipMouseDown}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-40 w-28 h-40 sm:w-32 sm:h-48 rounded-2xl overflow-hidden bg-black/90 border-2 border-cyan-400/80 shadow-2xl shadow-black/80 transition-shadow active:scale-95"
            >
              {/* Local Real Camera Video */}
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${isVideoOff ? 'hidden' : 'block'}`}
              />

              {isVideoOff && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-400 p-2 text-center">
                  <VideoOff className="w-6 h-6 mb-1 text-slate-500" />
                  <span className="text-[10px]">Camera Off</span>
                </div>
              )}

              {/* PiP Badge */}
              <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between pointer-events-none">
                <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-medium text-white backdrop-blur-xs">
                  You
                </span>
                {isMuted && (
                  <span className="p-1 rounded-full bg-rose-600/90 text-white">
                    <MicOff className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
            </div>
          </>
        ) : (
          /* VOICE CALL STAGE */
          <div className="flex flex-col items-center justify-center p-6 text-center z-10">
            <div className="relative mb-8">
              <div className="w-36 h-36 rounded-full ring-4 ring-cyan-500/40 p-1.5 flex items-center justify-center bg-slate-900 shadow-2xl shadow-cyan-950/60">
                <Avatar src={partnerAvatar} name={partnerName} size="xl" className="w-32 h-32" />
              </div>
              {activeCall.status === 'ringing' ? (
                <div className="absolute -inset-4 rounded-full border-2 border-cyan-400 animate-ping opacity-60 pointer-events-none" />
              ) : (
                <div className="absolute -inset-2 rounded-full border border-emerald-400/50 animate-pulse pointer-events-none" />
              )}
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">{partnerName}</h2>

            <p className="text-sm text-cyan-300 font-medium mb-4 flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  activeCall.status === 'connected' ? 'bg-emerald-400' : 'bg-cyan-400 animate-ping'
                }`}
              />
              <span>
                {activeCall.status === 'connected'
                  ? 'MINDO Encrypted Voice Stream'
                  : 'Ringing participant...'}
              </span>
            </p>

            {/* Audio Waveform Animation (Live Sound Activity Indicator) */}
            {activeCall.status === 'connected' && (
              <div className="flex items-center gap-1.5 h-8 mt-2">
                {[30, 60, 90, 45, 80, 100, 70, 40, 85, 95, 50, 75].map((h, i) => (
                  <div
                    key={i}
                    className="w-1 rounded-full bg-cyan-400 animate-pulse"
                    style={{
                      height: `${h}%`,
                      animationDelay: `${i * 90}ms`,
                      animationDuration: '900ms',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. BOTTOM CONTROL BAR (Instagram / WhatsApp Floating Glass Pill) */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-30 flex items-center justify-center pb-8 pt-4 px-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 sm:gap-4 px-5 sm:px-6 py-3.5 rounded-full bg-slate-900/90 border border-slate-700/80 backdrop-blur-2xl shadow-2xl shadow-black">
          {/* Flip Camera Button (Video Mode) */}
          {activeCall.type === 'video' && (
            <button
              type="button"
              onClick={handleFlipCamera}
              disabled={isFlippingCamera}
              className="w-12 h-12 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition-all active:scale-95 disabled:opacity-50"
              title="Flip Camera (Front/Rear)"
              aria-label="Flip camera"
            >
              <RotateCcw className={`w-5 h-5 ${isFlippingCamera ? 'animate-spin' : ''}`} />
            </button>
          )}

          {/* Mute Microphone Button */}
          <button
            type="button"
            onClick={handleToggleMute}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              isMuted
                ? 'bg-rose-600/30 text-rose-300 border border-rose-500 shadow-lg shadow-rose-950/40'
                : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
            title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            aria-label="Toggle mute"
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Loudspeaker / Earpiece Audio Route Button (WhatsApp & Instagram Native Calling) */}
          <button
            type="button"
            onClick={handleToggleSpeaker}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              isSpeakerOn
                ? 'bg-cyan-600/30 text-cyan-300 border border-cyan-500 shadow-lg shadow-cyan-950/40'
                : 'bg-amber-500/25 text-amber-300 border border-amber-500/60 shadow-lg shadow-amber-950/40'
            }`}
            title={
              isSpeakerOn
                ? 'Speakerphone Active (100% Volume). Tap to switch to Earpiece.'
                : 'Earpiece Mode Active. Tap to switch to Loudspeaker.'
            }
            aria-label={isSpeakerOn ? 'Switch to Earpiece' : 'Switch to Loudspeaker'}
          >
            {isSpeakerOn ? (
              <Volume2 className="w-5 h-5 text-cyan-300" />
            ) : (
              <Volume1 className="w-5 h-5 text-amber-300" />
            )}
          </button>

          {/* Camera On / Off Button (Video Mode) */}
          {activeCall.type === 'video' && (
            <button
              type="button"
              onClick={handleToggleVideo}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                isVideoOff
                  ? 'bg-rose-600/30 text-rose-300 border border-rose-500 shadow-lg shadow-rose-950/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
              title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
              aria-label="Toggle camera"
            >
              {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}

          {/* End Call Button (Big Red Circle) */}
          <button
            type="button"
            onClick={() => onEndCall(duration)}
            className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-xl shadow-rose-600/40 transition-transform active:scale-90"
            title="End Call"
            aria-label="End call"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};

import {
  collection,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  addDoc,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebaseConfig';
import { User } from '../../types';
import { chatService } from './chatService';
import { apiFetch } from '../../utils/apiBase';

export interface CallSession {
  callId: string;
  conversationId: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  callerEmail?: string;
  callerUsername?: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar: string;
  calleeEmail?: string;
  calleeUsername?: string;
  type: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'rejected';
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  isSpeakerOn?: boolean;
  createdAt?: unknown;
}

// 100% Free Google Public STUN Configuration
export const GOOGLE_FREE_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 10,
};

// Tune Opus SDP for crystal-clear zero-crackling, zero-static mono voice audio
export function tuneOpusSdp(sdp: string): string {
  if (!sdp) return sdp;

  // 1. Detect all Opus payload types present in the SDP (commonly 111, 96, 109, etc.)
  const opusPtMatches = Array.from(sdp.matchAll(/a=rtpmap:(\d+)\s+opus\/48000/gi));
  const opusPts = Array.from(new Set(opusPtMatches.map((m) => m[1])));
  if (opusPts.length === 0) {
    opusPts.push('111');
  }

  let tunedSdp = sdp;

  // 2. For each Opus payload type, enforce anti-crackle and anti-static parameters:
  // - usedtx=0: Disables Discontinuous Transmission (eliminates hardware DAC pops/clicks "चुट-चुट" between words)
  // - cbr=1: Constant Bit Rate prevents bitrate swings and mobile buffer jitter
  // - maxaveragebitrate=32000: Clear wideband voice without mobile buffer congestion
  // - ptime=20;minptime=20;maxptime=20: Standard 20ms packet intervals (50 pkt/sec) matching mobile audio DACs
  // - stereo=0;sprop-stereo=0: Pure mono voice to prevent multi-mic phase cancellation noise on smartphones
  // - useinbandfec=1: In-band Forward Error Correction to smoothly mask packet drops
  for (const pt of opusPts) {
    const fmtpRegex = new RegExp(`a=fmtp:${pt}\\s+([^\\r\\n]+)`, 'g');
    if (fmtpRegex.test(tunedSdp)) {
      tunedSdp = tunedSdp.replace(fmtpRegex, (_match, params) => {
        // Strip out existing conflicting params
        const cleanParams = params
          .replace(/usedtx=[01];?/gi, '')
          .replace(/minptime=\d+;?/gi, '')
          .replace(/maxptime=\d+;?/gi, '')
          .replace(/ptime=\d+;?/gi, '')
          .replace(/stereo=[01];?/gi, '')
          .replace(/sprop-stereo=[01];?/gi, '')
          .replace(/cbr=[01];?/gi, '')
          .replace(/useinbandfec=[01];?/gi, '')
          .replace(/maxaveragebitrate=\d+;?/gi, '')
          .replace(/;+$/, '')
          .trim();

        const additions = 'useinbandfec=1;usedtx=0;cbr=1;maxaveragebitrate=32000;ptime=20;minptime=20;maxptime=20;stereo=0;sprop-stereo=0';
        const finalParams = cleanParams ? `${cleanParams};${additions}` : additions;
        return `a=fmtp:${pt} ${finalParams}`;
      });
    } else {
      // Add a=fmtp directly after the corresponding a=rtpmap line
      const rtpmapRegex = new RegExp(`(a=rtpmap:${pt}\\s+opus\\/48000\\/[^\\r\\n]+)`, 'gi');
      tunedSdp = tunedSdp.replace(
        rtpmapRegex,
        `$1\r\na=fmtp:${pt} useinbandfec=1;usedtx=0;cbr=1;maxaveragebitrate=32000;ptime=20;minptime=20;maxptime=20;stereo=0;sprop-stereo=0`
      );
    }
  }

  return tunedSdp;
}

type CallStateListener = (session: CallSession | null) => void;
type IncomingCallListener = (session: CallSession | null) => void;
type StreamListener = (stream: MediaStream | null) => void;

class WebRTCService {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private currentCall: CallSession | null = null;
  private incomingCall: CallSession | null = null;
  private callConnectedTime: number | null = null;

  private callDocUnsub: Unsubscribe | null = null;
  private candidateUnsub: Unsubscribe | null = null;
  private broadcastChannel: BroadcastChannel | null = null;

  // Polling intervals for real-time cross-device signaling
  private callerPollingInterval: NodeJS.Timeout | null = null;
  private calleePollingInterval: NodeJS.Timeout | null = null;
  private incomingListenerInterval: NodeJS.Timeout | null = null;
  private currentUserId: string | null = null;

  // Web Audio Ringtone oscillators
  private ringtoneAudioCtx: AudioContext | null = null;
  private ringtoneTimer: NodeJS.Timeout | null = null;
  private ringbackAudioCtx: AudioContext | null = null;
  private ringbackTimer: NodeJS.Timeout | null = null;

  // Listeners
  private stateListeners: Set<CallStateListener> = new Set();
  private incomingListeners: Set<IncomingCallListener> = new Set();
  private remoteStreamListeners: Set<StreamListener> = new Set();
  private localStreamListeners: Set<StreamListener> = new Set();

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('mindo_webrtc_signaling_channel');
        this.broadcastChannel.onmessage = (event) => {
          this.handleBroadcastSignaling(event.data);
        };
      } catch (err) {
        console.warn('[MINDO WebRTC] BroadcastChannel fallback unavailable:', err);
      }
    }
  }

  // --- Subscription Handlers ---
  subscribeCallState(listener: CallStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.currentCall);
    return () => this.stateListeners.delete(listener);
  }

  subscribeIncomingCall(listener: IncomingCallListener): () => void {
    this.incomingListeners.add(listener);
    listener(this.incomingCall);
    return () => this.incomingListeners.delete(listener);
  }

  subscribeRemoteStream(listener: StreamListener): () => void {
    this.remoteStreamListeners.add(listener);
    listener(this.remoteStream);
    return () => this.remoteStreamListeners.delete(listener);
  }

  subscribeLocalStream(listener: StreamListener): () => void {
    this.localStreamListeners.add(listener);
    listener(this.localStream);
    return () => this.localStreamListeners.delete(listener);
  }

  private notifyState(call: CallSession | null) {
    this.currentCall = call;
    this.stateListeners.forEach((l) => l(call));
  }

  private notifyIncoming(call: CallSession | null) {
    this.incomingCall = call;
    this.incomingListeners.forEach((l) => l(call));
  }

  private notifyRemoteStream(stream: MediaStream | null) {
    this.remoteStream = stream;
    this.remoteStreamListeners.forEach((l) => l(stream));
  }

  private notifyLocalStream(stream: MediaStream | null) {
    this.localStream = stream;
    this.localStreamListeners.forEach((l) => l(stream));
  }

  // --- Incoming Call Polling Gateway (Phone & Desktop) ---
  startIncomingCallListener(userOrId: string | User, maybeEmail?: string, maybeUsername?: string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const email = typeof userOrId === 'string' ? (maybeEmail || '') : (userOrId.email || '');
    const username = typeof userOrId === 'string' ? (maybeUsername || '') : (userOrId.username || '');

    this.currentUserId = userId;
    if (this.incomingListenerInterval) {
      clearInterval(this.incomingListenerInterval);
    }

    const pollIncoming = async () => {
      // Don't poll for new incoming calls if we are already in an active connected call
      if (this.currentCall && this.currentCall.status === 'connected') return;

      try {
        const queryParams = new URLSearchParams();
        if (email) queryParams.set('email', email);
        if (username) queryParams.set('username', username);
        const qStr = queryParams.toString() ? `?${queryParams.toString()}` : '';

        const res = await apiFetch(`/api/webrtc/incoming/${encodeURIComponent(userId)}${qStr}`);
        if (res.ok) {
          const data = await res.json();
          if (data.incomingCall) {
            const incoming: CallSession = data.incomingCall;
            // Check if this incoming call is still ringing and different from current handled call
            if (
              incoming.status === 'ringing' &&
              (!this.incomingCall || this.incomingCall.callId !== incoming.callId)
            ) {
              console.info(`[MINDO WebRTC] Incoming call received from ${incoming.callerName} (${incoming.callId})`);
              this.incomingCall = incoming;
              this.notifyIncoming(incoming);
              this.startIncomingRingtone();
            }
          } else {
            // No incoming ringing call active
            if (this.incomingCall) {
              this.stopIncomingRingtone();
              this.incomingCall = null;
              this.notifyIncoming(null);
            }
          }
        }
      } catch {
        // network or server transient notice
      }
    };

    // Immediate check then poll every 2200ms
    pollIncoming();
    this.incomingListenerInterval = setInterval(pollIncoming, 2200);
  }

  stopIncomingCallListener() {
    if (this.incomingListenerInterval) {
      clearInterval(this.incomingListenerInterval);
      this.incomingListenerInterval = null;
    }
    this.stopIncomingRingtone();
  }

  // Active ringtone audio oscillators for clean zero-click teardown
  private ringtoneOscs: OscillatorNode[] = [];
  private ringbackOscs: OscillatorNode[] = [];

  // --- Authentic Ringtone & Ringback Audio Synthesizer ---
  private startIncomingRingtone() {
    this.stopIncomingRingtone();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ringtoneAudioCtx = new AudioCtx();

      const playRingBurst = () => {
        if (!this.ringtoneAudioCtx || this.ringtoneAudioCtx.state === 'closed') return;
        try {
          const ctx = this.ringtoneAudioCtx;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sine';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
          osc2.frequency.setValueAtTime(659.25, ctx.currentTime); // E5

          gain.gain.setValueAtTime(0, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.08, ctx.currentTime + 1.8);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.0);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          this.ringtoneOscs.push(osc1, osc2);

          osc1.start(ctx.currentTime);
          osc2.start(ctx.currentTime);
          osc1.stop(ctx.currentTime + 2.0);
          osc2.stop(ctx.currentTime + 2.0);
        } catch {
          // audio ctx error
        }
      };

      playRingBurst();
      this.ringtoneTimer = setInterval(playRingBurst, 3500);
    } catch {
      // AudioContext unavailable
    }
  }

  private stopIncomingRingtone() {
    if (this.ringtoneTimer) {
      clearInterval(this.ringtoneTimer);
      this.ringtoneTimer = null;
    }
    // Instantly mute and stop active oscillators without click or pop sound
    this.ringtoneOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    });
    this.ringtoneOscs = [];

    if (this.ringtoneAudioCtx) {
      try {
        if (this.ringtoneAudioCtx.state !== 'closed') {
          this.ringtoneAudioCtx.close().catch(() => {});
        }
      } catch {
        // ignore
      }
      this.ringtoneAudioCtx = null;
    }
  }

  private startRingbackTone() {
    this.stopRingbackTone();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ringbackAudioCtx = new AudioCtx();

      const playRingbackBurst = () => {
        if (!this.ringbackAudioCtx || this.ringbackAudioCtx.state === 'closed') return;
        try {
          const ctx = this.ringbackAudioCtx;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sine';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(440, ctx.currentTime); // 440 Hz
          osc2.frequency.setValueAtTime(480, ctx.currentTime); // 480 Hz (Standard Ringback)

          gain.gain.setValueAtTime(0, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 0.05);
          gain.gain.setValueAtTime(0.03, ctx.currentTime + 1.8);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.0);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          this.ringbackOscs.push(osc1, osc2);

          osc1.start(ctx.currentTime);
          osc2.start(ctx.currentTime);
          osc1.stop(ctx.currentTime + 2.0);
          osc2.stop(ctx.currentTime + 2.0);
        } catch {
          // audio ctx error
        }
      };

      playRingbackBurst();
      this.ringbackTimer = setInterval(playRingbackBurst, 4000);
    } catch {
      // AudioContext unavailable
    }
  }

  private stopRingbackTone() {
    if (this.ringbackTimer) {
      clearInterval(this.ringbackTimer);
      this.ringbackTimer = null;
    }
    // Instantly mute and stop active oscillators without click or pop sound
    this.ringbackOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    });
    this.ringbackOscs = [];

    if (this.ringbackAudioCtx) {
      try {
        if (this.ringbackAudioCtx.state !== 'closed') {
          this.ringbackAudioCtx.close().catch(() => {});
        }
      } catch {
        // ignore
      }
      this.ringbackAudioCtx = null;
    }
  }

  // Camera facing mode for mobile flipping
  private currentFacingMode: 'user' | 'environment' = 'user';
  private syntheticInterval: NodeJS.Timeout | null = null;

  // --- Local Media Acquisition with Anti-Static Mono Voice Optimization ---
  async acquireMedia(type: 'voice' | 'video'): Promise<MediaStream> {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
    }

    let stream: MediaStream | null = null;

    // High-fidelity anti-crackle mono constraints (suppresses dual-mic phase noise, cuts DC offset/rumble)
    const highFidelityAudio: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: { ideal: 1 },
      sampleRate: { ideal: 48000 },
      // Chromium & Android WebRTC audio hardware DSP flags
      // @ts-ignore
      googEchoCancellation: { ideal: true },
      // @ts-ignore
      googAutoGainControl: { ideal: true },
      // @ts-ignore
      googNoiseSuppression: { ideal: true },
      // @ts-ignore
      googHighpassFilter: { ideal: true }, // eliminates low frequency handling clicks, pops, and rumble
      // @ts-ignore
      googTypingNoiseDetection: { ideal: true },
      // @ts-ignore
      googAudioMirroring: { ideal: false },
    };

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      // Tier 1: Optimal mobile constraints with high-fidelity mono audio and ideal video resolution
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: highFidelityAudio,
          video:
            type === 'video'
              ? {
                  facingMode: this.currentFacingMode,
                  width: { ideal: 640 },
                  height: { ideal: 480 },
                }
              : false,
        });
      } catch (t1Err) {
        console.warn('[MINDO WebRTC] Tier 1 media failed, trying basic audio constraints:', t1Err);
      }

      // Tier 2: Basic audio + video facing mode
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: type === 'video' ? { facingMode: this.currentFacingMode } : false,
          });
        } catch (t2Err) {
          console.warn('[MINDO WebRTC] Tier 2 media failed, trying video: true:', t2Err);
        }
      }

      // Tier 3: Permissive video: true
      if (!stream && type === 'video') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true,
          });
        } catch (t3Err) {
          console.warn('[MINDO WebRTC] Tier 3 media failed:', t3Err);
        }
      }

      // Tier 4: Audio-only fallback if video hardware is blocked
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
        } catch (t4Err) {
          console.warn('[MINDO WebRTC] Audio-only media failed:', t4Err);
        }
      }
    }

    if (stream) {
      this.notifyLocalStream(stream);
      return stream;
    }

    console.warn('[MINDO WebRTC] Hardware mic/camera denied or unavailable. Using synthetic fallback stream.');
    const syntheticStream = this.createSyntheticMediaStream(type);
    this.notifyLocalStream(syntheticStream);
    return syntheticStream;
  }

  private createSyntheticMediaStream(type: 'voice' | 'video'): MediaStream {
    if (this.syntheticInterval) {
      clearInterval(this.syntheticInterval);
      this.syntheticInterval = null;
    }

    const stream = new MediaStream();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        gain.gain.value = 0; // Pure digital silence to keep RTP session active with zero audible hum
        osc.connect(gain);
        const dest = audioCtx.createMediaStreamDestination();
        gain.connect(dest);
        osc.start();
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
    } catch {
      // AudioCtx fallback
    }

    if (type === 'video') {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');

        let tick = 0;
        const renderFrame = () => {
          if (!ctx) return;
          tick++;
          const grad = ctx.createLinearGradient(0, 0, 320, 240);
          grad.addColorStop(0, '#090d16');
          grad.addColorStop(1, '#0f172a');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 320, 240);

          ctx.fillStyle = '#06b6d4';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('MINDO Mindful Stream', 160, 110);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '11px sans-serif';
          ctx.fillText(`Live Media Frame ${tick}`, 160, 136);

          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(160, 60, (tick % 20) + 10, 0, Math.PI * 2);
          ctx.stroke();
        };

        renderFrame();
        this.syntheticInterval = setInterval(renderFrame, 1000 / 15);

        const canvasStream = canvas.captureStream ? canvas.captureStream(15) : null;
        if (canvasStream) {
          canvasStream.getVideoTracks().forEach((t) => stream.addTrack(t));
        }
      } catch {
        // Canvas capture fallback
      }
    }

    return stream;
  }

  // --- Front / Rear Camera Flip for Mobile Devices ---
  async switchCamera(): Promise<void> {
    if (!this.localStream || !navigator.mediaDevices?.getUserMedia) return;
    const newFacing = this.currentFacingMode === 'user' ? 'environment' : 'user';

    try {
      let newStream: MediaStream | null = null;
      try {
        newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: newFacing } },
          audio: false,
        });
      } catch {
        newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: newFacing },
          audio: false,
        });
      }

      const newTrack = newStream?.getVideoTracks()[0];
      if (!newTrack) return;

      // Swap track in peer connection sender
      if (this.peerConnection) {
        const senders = this.peerConnection.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        }
      }

      // Stop previous local video track and update localStream
      const oldTracks = this.localStream.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        this.localStream?.removeTrack(t);
      });
      this.localStream.addTrack(newTrack);
      this.currentFacingMode = newFacing;
      this.notifyLocalStream(this.localStream);
    } catch (err) {
      console.warn('[MINDO WebRTC] Failed to switch camera:', err);
    }
  }

  // --- Start Call (Caller) ---
  async startCall(
    conversationId: string,
    caller: User,
    callee: { id: string; name: string; avatar: string; email?: string; username?: string },
    type: 'voice' | 'video'
  ): Promise<CallSession> {
    const callId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const localStream = await this.acquireMedia(type);

    const pc = new RTCPeerConnection(GOOGLE_FREE_ICE_CONFIG);
    this.peerConnection = pc;

    // Attach local media
    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

    // Prepare remote stream
    const remote = new MediaStream();
    this.notifyRemoteStream(remote);

    // ROBUST ontrack handler for Android & Desktop:
    // Handles event.streams, event.track, and unmuting
    pc.ontrack = (event) => {
      console.info(`[MINDO WebRTC] Caller received track: ${event.track?.kind}`);
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!remote.getTracks().some((t) => t.id === track.id)) {
            remote.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!remote.getTracks().some((t) => t.id === event.track.id)) {
          remote.addTrack(event.track);
        }
      }

      if (event.track) {
        event.track.onunmute = () => {
          console.info(`[MINDO WebRTC] Caller track unmuted: ${event.track.kind}`);
          this.notifyRemoteStream(remote);
        };
      }
      this.notifyRemoteStream(remote);
    };

    // STRICT CONNECTION STATE ENFORCEMENT:
    // Only show connected when the peer connection is REAL!
    pc.onconnectionstatechange = () => {
      console.info(`[MINDO WebRTC] Caller connectionState: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') {
        this.stopRingbackTone();
        if (!this.callConnectedTime) {
          this.callConnectedTime = Date.now();
        }
        if (this.currentCall) {
          this.notifyState({ ...this.currentCall, status: 'connected' });
        }
      } else if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        this.stopRingbackTone();
        this.endCall(callId, true);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.info(`[MINDO WebRTC] Caller iceConnectionState: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        this.stopRingbackTone();
        if (!this.callConnectedTime) {
          this.callConnectedTime = Date.now();
        }
        if (this.currentCall && this.currentCall.status !== 'connected') {
          this.notifyState({ ...this.currentCall, status: 'connected' });
        }
      }
    };

    // REGISTER ICE CANDIDATE HANDLER BEFORE setLocalDescription!
    // This prevents losing initial candidate pairs.
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        apiFetch('/api/webrtc/candidate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callId,
            senderId: caller.id,
            candidate: event.candidate.toJSON(),
          }),
        }).catch(() => {});

        if (this.broadcastChannel) {
          this.broadcastChannel.postMessage({
            type: 'CALLER_ICE',
            callId,
            candidate: event.candidate.toJSON(),
          });
        }
      }
    };

    // Create SDP Offer with tuned Opus codec parameters
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: type === 'video',
    });
    const tunedOffer = new RTCSessionDescription({
      type: offer.type,
      sdp: tuneOpusSdp(offer.sdp || ''),
    });
    await pc.setLocalDescription(tunedOffer);

    const session: CallSession = {
      callId,
      conversationId,
      callerId: caller.id,
      callerName: caller.name,
      callerAvatar: caller.avatar,
      callerEmail: caller.email,
      callerUsername: caller.username,
      calleeId: callee.id,
      calleeName: callee.name,
      calleeAvatar: callee.avatar,
      calleeEmail: callee.email,
      calleeUsername: callee.username,
      type,
      status: 'ringing', // Strictly remains 'ringing' until callee answers & connects
      offer: { type: tunedOffer.type, sdp: tunedOffer.sdp || '' },
      isSpeakerOn: true,
    };

    this.notifyState(session);
    this.startRingbackTone();

    // Transmit offer to server signaling gateway (enables multi-device reaching)
    try {
      await apiFetch('/api/webrtc/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...session,
          offer: { type: offer.type, sdp: offer.sdp },
        }),
      });
    } catch (err) {
      console.warn('[MINDO WebRTC] Server call signaling notice:', err);
    }

    // Local tab BroadcastChannel broadcast
    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage({
        type: 'OFFER',
        session,
        offer: { type: offer.type, sdp: offer.sdp },
      });
    }

    // Firestore integration if configured
    if (isFirebaseConfigured() && firestoreDb) {
      try {
        const callDocRef = doc(firestoreDb, 'calls', callId);
        await setDoc(callDocRef, {
          ...session,
          createdAt: serverTimestamp(),
        });
      } catch (e) {
        console.warn('[MINDO WebRTC] Firestore signaling fallback:', e);
      }
    }

    // Start Caller Polling for Answer and Callee ICE candidates
    this.startCallerPolling(callId, pc);

    return session;
  }

  private startCallerPolling(callId: string, pc: RTCPeerConnection) {
    if (this.callerPollingInterval) {
      clearInterval(this.callerPollingInterval);
    }

    let isAnswerSet = false;
    const addedCandidates = new Set<string>();

    const poll = async () => {
      try {
        const res = await apiFetch(`/api/webrtc/session/${callId}`);
        if (!res.ok) return;
        const data = await res.json();
        const remoteSession = data.session;
        if (!remoteSession) return;

        // If callee rejected the call
        if (remoteSession.status === 'rejected') {
          console.info('[MINDO WebRTC] Callee declined the call.');
          this.stopRingbackTone();
          this.notifyState({ ...remoteSession, status: 'rejected' });
          if (this.callerPollingInterval) clearInterval(this.callerPollingInterval);
          this.endCall(callId, false);
          return;
        }

        // If callee ended the call
        if (remoteSession.status === 'ended') {
          this.stopRingbackTone();
          this.notifyState({ ...remoteSession, status: 'ended' });
          if (this.callerPollingInterval) clearInterval(this.callerPollingInterval);
          this.endCall(callId, false);
          return;
        }

        // Callee answered! Set remote description with anti-static Opus tuning
        if (remoteSession.answer && !isAnswerSet && !pc.currentRemoteDescription) {
          isAnswerSet = true;
          this.stopRingbackTone();
          console.info('[MINDO WebRTC] Answer received from callee. Setting remote description...');
          const tunedAnswerSdp = tuneOpusSdp(remoteSession.answer.sdp || '');
          const answerDesc = new RTCSessionDescription({
            type: (remoteSession.answer.type as RTCSdpType) || 'answer',
            sdp: tunedAnswerSdp,
          });
          await pc.setRemoteDescription(answerDesc);
        }

        // Add any callee ICE candidates received
        if (Array.isArray(remoteSession.calleeCandidates)) {
          for (const cand of remoteSession.calleeCandidates) {
            const key = JSON.stringify(cand);
            if (!addedCandidates.has(key)) {
              addedCandidates.add(key);
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {
                // candidate duplicate or stale
              }
            }
          }
        }
      } catch {
        // polling error
      }
    };

    let currentInterval = 1200;
    this.callerPollingInterval = setInterval(poll, currentInterval);

    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected' && currentInterval !== 4000) {
        currentInterval = 4000;
        if (this.callerPollingInterval) clearInterval(this.callerPollingInterval);
        this.callerPollingInterval = setInterval(poll, 4000);
      }
    });
  }

  // --- Answer Call (Callee) ---
  async answerCall(callId: string, currentUser: User): Promise<void> {
    const session = this.incomingCall || this.currentCall;
    if (!session || !session.offer) return;

    this.stopIncomingRingtone();
    this.notifyIncoming(null);

    const localStream = await this.acquireMedia(session.type);
    const pc = new RTCPeerConnection(GOOGLE_FREE_ICE_CONFIG);
    this.peerConnection = pc;

    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

    const remote = new MediaStream();
    this.notifyRemoteStream(remote);

    // ROBUST ontrack handler for callee
    pc.ontrack = (event) => {
      console.info(`[MINDO WebRTC] Callee received track: ${event.track?.kind}`);
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!remote.getTracks().some((t) => t.id === track.id)) {
            remote.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!remote.getTracks().some((t) => t.id === event.track.id)) {
          remote.addTrack(event.track);
        }
      }

      if (event.track) {
        event.track.onunmute = () => {
          console.info(`[MINDO WebRTC] Callee track unmuted: ${event.track.kind}`);
          this.notifyRemoteStream(remote);
        };
      }
      this.notifyRemoteStream(remote);
    };

    // STRICT CONNECTION STATE ENFORCEMENT:
    // Only show connected when peer connection is REAL
    pc.onconnectionstatechange = () => {
      console.info(`[MINDO WebRTC] Callee connectionState: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') {
        if (!this.callConnectedTime) {
          this.callConnectedTime = Date.now();
        }
        if (this.currentCall) {
          this.notifyState({ ...this.currentCall, status: 'connected' });
        }
      } else if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        this.endCall(callId, true);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.info(`[MINDO WebRTC] Callee iceConnectionState: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        if (!this.callConnectedTime) {
          this.callConnectedTime = Date.now();
        }
        if (this.currentCall && this.currentCall.status !== 'connected') {
          this.notifyState({ ...this.currentCall, status: 'connected' });
        }
      }
    };

    // REGISTER CALLEE ICE CANDIDATE HANDLER BEFORE setLocalDescription!
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        apiFetch('/api/webrtc/candidate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callId,
            senderId: currentUser.id,
            candidate: event.candidate.toJSON(),
          }),
        }).catch(() => {});

        if (this.broadcastChannel) {
          this.broadcastChannel.postMessage({
            type: 'CALLEE_ICE',
            callId,
            candidate: event.candidate.toJSON(),
          });
        }
      }
    };

    // Set remote offer with anti-static Opus tuning
    const tunedOfferSdp = tuneOpusSdp(session.offer?.sdp || '');
    await pc.setRemoteDescription(
      new RTCSessionDescription({
        type: (session.offer?.type as RTCSdpType) || 'offer',
        sdp: tunedOfferSdp,
      })
    );

    // Create answer with tuned Opus parameters
    const answer = await pc.createAnswer();
    const tunedAnswer = new RTCSessionDescription({
      type: answer.type,
      sdp: tuneOpusSdp(answer.sdp || ''),
    });
    await pc.setLocalDescription(tunedAnswer);

    const updatedSession: CallSession = {
      ...session,
      status: 'ringing', // Will become 'connected' when pc.connectionState === 'connected'
      answer: { type: tunedAnswer.type, sdp: tunedAnswer.sdp || '' },
      isSpeakerOn: true,
    };
    this.notifyState(updatedSession);

    // Post answer to server
    try {
      await apiFetch('/api/webrtc/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId,
          answer: { type: tunedAnswer.type, sdp: tunedAnswer.sdp },
        }),
      });
    } catch (e) {
      console.warn('[MINDO WebRTC] Failed to send answer to server:', e);
    }

    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage({
        type: 'ANSWER',
        callId,
        answer: { type: answer.type, sdp: answer.sdp },
      });
    }

    // Start callee polling for caller ICE candidates & call termination
    this.startCalleePolling(callId, pc);
  }

  private startCalleePolling(callId: string, pc: RTCPeerConnection) {
    if (this.calleePollingInterval) {
      clearInterval(this.calleePollingInterval);
    }

    const addedCandidates = new Set<string>();

    const poll = async () => {
      try {
        const res = await apiFetch(`/api/webrtc/session/${callId}`);
        if (!res.ok) return;
        const data = await res.json();
        const remoteSession = data.session;
        if (!remoteSession) return;

        if (remoteSession.status === 'ended') {
          this.notifyState({ ...remoteSession, status: 'ended' });
          if (this.calleePollingInterval) clearInterval(this.calleePollingInterval);
          this.endCall(callId, false);
          return;
        }

        if (Array.isArray(remoteSession.callerCandidates)) {
          for (const cand of remoteSession.callerCandidates) {
            const key = JSON.stringify(cand);
            if (!addedCandidates.has(key)) {
              addedCandidates.add(key);
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {
                // duplicate candidate
              }
            }
          }
        }
      } catch {
        // polling error
      }
    };

    let currentInterval = 1200;
    this.calleePollingInterval = setInterval(poll, currentInterval);

    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected' && currentInterval !== 4000) {
        currentInterval = 4000;
        if (this.calleePollingInterval) clearInterval(this.calleePollingInterval);
        this.calleePollingInterval = setInterval(poll, 4000);
      }
    });
  }

  // --- Reject Call (Callee) ---
  async rejectCall(callId: string): Promise<void> {
    this.stopIncomingRingtone();
    const callToRecord = this.incomingCall;
    if (callToRecord && callToRecord.conversationId) {
      chatService.saveCallRecord({
        callId: callToRecord.callId,
        conversationId: callToRecord.conversationId,
        type: callToRecord.type,
        callerId: callToRecord.callerId,
        callerName: callToRecord.callerName,
        callerAvatar: callToRecord.callerAvatar,
        calleeId: callToRecord.calleeId,
        calleeName: callToRecord.calleeName,
        calleeAvatar: callToRecord.calleeAvatar,
        status: 'declined',
        durationSeconds: 0,
      }).catch((err) => console.warn('[MINDO WebRTC] saveCallRecord reject error:', err));
    }
    this.incomingCall = null;
    this.notifyIncoming(null);

    try {
      await apiFetch('/api/webrtc/end-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callId, reason: 'rejected' }),
      });
    } catch {
      // ignore
    }

    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage({ type: 'END_CALL', callId, reason: 'rejected' });
    }
  }

  // --- Local BroadcastChannel Handler (Same Browser / Multi-Tab) ---
  private async handleBroadcastSignaling(data: {
    type: string;
    session?: CallSession;
    callId?: string;
    offer?: RTCSessionDescriptionInit;
    answer?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }) {
    if (!data) return;

    if (data.type === 'OFFER' && data.session) {
      // Incoming call received across tabs
      if (this.currentUserId && data.session.calleeId === this.currentUserId) {
        this.incomingCall = data.session;
        this.notifyIncoming(data.session);
        this.startIncomingRingtone();
      }
    } else if (data.type === 'ANSWER' && data.answer && this.peerConnection) {
      if (!this.peerConnection.currentRemoteDescription) {
        this.stopRingbackTone();
        const tunedSdp = tuneOpusSdp(data.answer.sdp || '');
        await this.peerConnection.setRemoteDescription(
          new RTCSessionDescription({
            type: data.answer.type || 'answer',
            sdp: tunedSdp,
          })
        );
      }
    } else if (data.type === 'CALLER_ICE' && data.candidate && this.peerConnection) {
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch {
        // ignore
      }
    } else if (data.type === 'CALLEE_ICE' && data.candidate && this.peerConnection) {
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch {
        // ignore
      }
    } else if (data.type === 'END_CALL') {
      this.stopIncomingRingtone();
      this.stopRingbackTone();
      this.endCall(data.callId || '', false);
    }
  }

  toggleAudio(isMuted: boolean): void {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = !isMuted;
      });
    }
  }

  toggleVideo(isVideoOff: boolean): void {
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.enabled = !isVideoOff;
      });
    }
  }

  setSpeakerMode(isSpeakerOn: boolean): void {
    if (this.currentCall) {
      this.currentCall.isSpeakerOn = isSpeakerOn;
      this.notifyState({ ...this.currentCall, isSpeakerOn });
    }
  }

  // --- End Active Call ---
  async endCall(callId?: string, broadcast: boolean = true, explicitDuration?: number): Promise<void> {
    const id = callId || this.currentCall?.callId;
    const callToRecord = this.currentCall || this.incomingCall;

    // Calculate call duration & completion status
    const wasConnected = Boolean(
      this.callConnectedTime ||
      (explicitDuration !== undefined && explicitDuration > 0) ||
      this.currentCall?.status === 'connected'
    );
    const durationSeconds = explicitDuration !== undefined
      ? explicitDuration
      : this.callConnectedTime
      ? Math.max(1, Math.round((Date.now() - this.callConnectedTime) / 1000))
      : 0;

    // Record call history card into the conversation via chatService & Firebase
    if (callToRecord && callToRecord.conversationId) {
      chatService.saveCallRecord({
        callId: callToRecord.callId,
        conversationId: callToRecord.conversationId,
        type: callToRecord.type,
        callerId: callToRecord.callerId,
        callerName: callToRecord.callerName,
        callerAvatar: callToRecord.callerAvatar,
        calleeId: callToRecord.calleeId,
        calleeName: callToRecord.calleeName,
        calleeAvatar: callToRecord.calleeAvatar,
        status: wasConnected ? 'completed' : 'missed',
        durationSeconds,
      }).catch((err) => console.warn('[MINDO WebRTC] saveCallRecord error:', err));
    }

    this.callConnectedTime = null;

    this.stopIncomingRingtone();
    this.stopRingbackTone();

    if (this.callerPollingInterval) {
      clearInterval(this.callerPollingInterval);
      this.callerPollingInterval = null;
    }
    if (this.calleePollingInterval) {
      clearInterval(this.calleePollingInterval);
      this.calleePollingInterval = null;
    }

    if (id) {
      apiFetch('/api/webrtc/end-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callId: id, reason: 'ended' }),
      }).catch(() => {});
    }

    if (broadcast && id && this.broadcastChannel) {
      this.broadcastChannel.postMessage({ type: 'END_CALL', callId: id });
    }

    if (isFirebaseConfigured() && firestoreDb && id) {
      try {
        const callDocRef = doc(firestoreDb, 'calls', id);
        await updateDoc(callDocRef, { status: 'ended' });
      } catch {
        // ignore
      }
    }

    // Stop streams & clean peer connection
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.notifyLocalStream(null);
    }
    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((t) => t.stop());
      this.notifyRemoteStream(null);
    }

    if (this.peerConnection) {
      try {
        this.peerConnection.close();
      } catch {
        // ignore
      }
      this.peerConnection = null;
    }

    if (this.callDocUnsub) {
      this.callDocUnsub();
      this.callDocUnsub = null;
    }
    if (this.syntheticInterval) {
      clearInterval(this.syntheticInterval);
      this.syntheticInterval = null;
    }
    this.currentFacingMode = 'user';

    this.notifyState(null);
    this.notifyIncoming(null);
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  getCurrentCall(): CallSession | null {
    return this.currentCall;
  }

  getIncomingCall(): CallSession | null {
    return this.incomingCall;
  }
}

export const webrtcService = new WebRTCService();

import React from 'react';
import { Phone, PhoneOff, Volume2, Video } from 'lucide-react';
import { Avatar } from './common/Avatar';
import { Button } from './common/Button';
import { CallSession, webrtcService } from '../services/firebase/webrtcService';
import { User } from '../types';

interface IncomingCallModalProps {
  incomingCall: CallSession;
  currentUser: User;
  onAnswer: () => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  incomingCall,
  currentUser,
  onAnswer,
  onDecline,
}) => {
  const handleAnswer = async () => {
    try {
      await webrtcService.answerCall(incomingCall.callId, currentUser);
      onAnswer();
    } catch (err) {
      console.error('[MINDO WebRTC] Failed to answer incoming call:', err);
    }
  };

  const handleDecline = async () => {
    try {
      await webrtcService.rejectCall(incomingCall.callId);
      onDecline();
    } catch (err) {
      console.error('[MINDO WebRTC] Failed to decline call:', err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 select-none">
      {/* Background ambient mindful rings */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-sm bg-slate-900 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center shadow-2xl shadow-cyan-950/50">
        {/* Call Type Indicator Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-6">
          {incomingCall.type === 'video' ? (
            <Video className="w-3.5 h-3.5 text-cyan-400" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
          )}
          <span>Incoming MINDO {incomingCall.type === 'video' ? 'Video' : 'Voice'} Call</span>
        </div>

        {/* Pulsing Caller Avatar */}
        <div className="relative mb-5">
          <div className="absolute -inset-2 rounded-full border-2 border-cyan-400 animate-ping opacity-50" />
          <div className="w-28 h-28 rounded-full ring-4 ring-cyan-500/40 p-1 flex items-center justify-center bg-slate-950">
            <Avatar
              src={incomingCall.callerAvatar}
              name={incomingCall.callerName}
              size="xl"
              className="w-24 h-24"
            />
          </div>
        </div>

        {/* Caller Info */}
        <h3 className="text-xl font-bold text-white mb-1">{incomingCall.callerName}</h3>
        <p className="text-xs text-slate-400 mb-8 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Ringing via WebRTC Peer Connection...</span>
        </p>

        {/* Action Buttons: Decline (Red) & Accept (Green/Cyan) */}
        <div className="w-full flex items-center justify-center gap-8">
          {/* Decline Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={handleDecline}
              className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 transition-transform active:scale-95 focus:outline-none focus:ring-2 focus:ring-rose-400"
              title="Decline Call"
              aria-label="Decline Call"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-xs text-rose-300 font-medium">Decline</span>
          </div>

          {/* Accept Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={handleAnswer}
              className="w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white flex items-center justify-center shadow-lg shadow-emerald-600/40 animate-bounce transition-transform active:scale-95 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              title="Accept Call"
              aria-label="Accept Call"
            >
              <Phone className="w-7 h-7" />
            </button>
            <span className="text-xs text-emerald-300 font-medium">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
};

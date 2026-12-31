import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useAuth } from '../../hooks/useAuth';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { theme } = useAuth();

  // If already installed and running as full-screen PWA, suppress the button
  if (isInstalled) {
    return null;
  }

  // Android / Chromium / Desktop install button
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 shadow-sm cursor-pointer ${
          compact
            ? 'p-2 sm:px-2.5 sm:py-1.5'
            : 'px-3 py-1.5'
        } ${
          theme === 'light'
            ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
            : theme === 'dark'
            ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-800'
            : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30'
        }`}
        title="Install MINDO as a full-screen mobile app"
        aria-label="Install MINDO full screen app"
      >
        <Download className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span className={compact ? 'hidden md:inline' : ''}>Install App</span>
      </button>
    );
  }

  // iOS Safari guide
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 shadow-sm cursor-pointer ${
            compact
              ? 'p-2 sm:px-2.5 sm:py-1.5'
              : 'px-3 py-1.5'
          } ${
            theme === 'light'
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
              : theme === 'dark'
              ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-800'
              : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30'
          }`}
          title="Install MINDO on iPhone/iPad"
          aria-label="Install on iOS"
        >
          <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className={compact ? 'hidden md:inline' : ''}>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className={`w-full max-w-sm rounded-2xl p-5 shadow-2xl border space-y-4 ${
                theme === 'light'
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-800 text-white'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-cyan-400" />
                  Install MINDO on iOS
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs space-y-2 text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> button (box with upward arrow) in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> at top right to launch MINDO as a full-screen app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-md shadow-cyan-600/30"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

import React from 'react';

interface MindoLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  showTagline?: boolean;
  className?: string;
  glow?: boolean;
  variant?: 'wordmark' | 'icon' | 'full';
}

const SIZE_MAP = {
  xs: { box: 'w-7 h-7', wordmark: 'h-4', text: 'text-xs', tagline: 'text-[9px]' },
  sm: { box: 'w-9 h-9', wordmark: 'h-5', text: 'text-sm', tagline: 'text-[10px]' },
  md: { box: 'w-11 h-11', wordmark: 'h-7', text: 'text-base', tagline: 'text-xs' },
  lg: { box: 'w-14 h-14', wordmark: 'h-9', text: 'text-xl', tagline: 'text-xs' },
  xl: { box: 'w-20 h-20', wordmark: 'h-12', text: 'text-2xl', tagline: 'text-sm' },
};

/**
 * Connected-Letter Wordmark for MINDO
 * Full name MINDO in fluid connected modern typography.
 * Original brand palette: Cyan, Turquoise & Deep Blue.
 * Location pin completely removed.
 */
export const MindoWordmarkSVG: React.FC<{ className?: string }> = ({ className = 'h-7 w-auto' }) => {
  return (
    <svg
      viewBox="0 0 280 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} overflow-visible`}
    >
      <defs>
        {/* Primary MINDO Cyan to Turquoise to Deep Blue Gradient */}
        <linearGradient id="mindo-connected-grad" x1="0" y1="32" x2="280" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />     {/* Bright Cyan */}
          <stop offset="30%" stopColor="#06B6D4" />    {/* Turquoise Blue */}
          <stop offset="65%" stopColor="#14B8A6" />    {/* Emerald Turquoise */}
          <stop offset="100%" stopColor="#0284C7" />   {/* Deep Sky/Ocean Blue */}
        </linearGradient>

        {/* Luminous Inner Glow Gradient */}
        <linearGradient id="mindo-glow-grad" x1="20" y1="10" x2="260" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="50%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>

        {/* Pulse Synapse Core */}
        <radialGradient id="mindo-synapse" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#22D3EE" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </radialGradient>

        <filter id="mindo-subtle-glow" x="-10%" y="-20%" width="120%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* CONTINUOUS CONNECTED WORDMARK: M -> I -> N -> D -> O */}
      {/* 
        M: Starts at (14, 48), goes up to (14, 18), curves to apex (29, 32),
           rises to apex (44, 18), drops to (44, 48), connects via baseline sweep to (68, 48).
        I: Vertical stem from (68, 24) to (68, 48), with mind synapse aperture dot at (68, 14).
           Baseline connects from (68, 48) to (94, 48).
        N: Stem (94, 48) up to (94, 24), arching curve down-right to (122, 48),
           connecting directly to the vertical stem of D at (146, 48).
        D: Back stem from (146, 14) down to (146, 48), wrapping forward in a wide harmonious bowl
           from (146, 18) to (180, 33) down to (146, 48), bridging across baseline to O at (208, 48).
        O: Continuous circular harmony loop centered at (234, 34) with radius 16,
           complete with mind synapse center at (234, 34).
      */}

      {/* Underlying continuous connecting ligature flow */}
      <path
        d="M 44 48 C 54 48, 58 48, 68 48 C 78 48, 84 48, 94 48 M 122 48 C 132 48, 138 48, 146 48 M 180 48 C 192 48, 198 48, 218 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* LETTER 'M' */}
      <path
        d="M 14 48 V 20 C 14 16, 20 14, 24 18 L 36 34 L 48 18 C 52 14, 58 16, 58 20 V 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Baseline bridge M -> I */}
      <path
        d="M 58 48 Q 68 48 78 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />

      {/* LETTER 'I' */}
      <path
        d="M 78 48 V 24"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      {/* 'I' Mind Aperture Synapse Dot */}
      <circle cx="78" cy="14" r="3.75" fill="url(#mindo-glow-grad)" filter="url(#mindo-subtle-glow)" />
      <circle cx="78" cy="14" r="1.5" fill="#FFFFFF" />

      {/* Baseline bridge I -> N */}
      <path
        d="M 78 48 Q 90 48 102 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />

      {/* LETTER 'N' */}
      <path
        d="M 102 48 V 24 C 102 18, 110 16, 116 22 L 132 44 C 136 49, 144 46, 144 40 V 22"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Baseline bridge N -> D */}
      <path
        d="M 144 48 Q 154 48 164 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />

      {/* LETTER 'D' */}
      <path
        d="M 164 12 V 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M 164 22 C 188 20, 202 26, 202 35 C 202 44, 188 48, 164 48"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Baseline bridge D -> O */}
      <path
        d="M 202 48 Q 212 48 220 44"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />

      {/* LETTER 'O' - Continuous harmonic loop */}
      <circle
        cx="242"
        cy="34"
        r="14"
        stroke="url(#mindo-connected-grad)"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      {/* Inner empathetic core in 'O' */}
      <circle cx="242" cy="34" r="5" fill="url(#mindo-synapse)" filter="url(#mindo-subtle-glow)" />
      <circle cx="242" cy="34" r="2" fill="#FFFFFF" />

      {/* Modern Accent Connection Tail */}
      <path
        d="M 256 34 C 265 34, 272 28, 274 24"
        stroke="url(#mindo-glow-grad)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const MindoLogo: React.FC<MindoLogoProps> = ({
  size = 'md',
  showText = false,
  showTagline = false,
  className = '',
  glow = true,
  variant = 'icon',
}) => {
  const currentSize = SIZE_MAP[size];

  // If wordmark variant is requested, display the connected letter wordmark directly
  if (variant === 'wordmark') {
    return (
      <div className={`flex flex-col items-start select-none ${className}`}>
        <MindoWordmarkSVG className={currentSize.wordmark} />
        {showTagline && (
          <span className={`text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-sky-400 font-medium tracking-tight mt-1 ${currentSize.tagline}`}>
            "Understand Minds, Connect Hearts."
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {/* Premium Connected Logo Badge (Cyan, Turquoise & Deep Blue, No Location Pin) */}
      <div
        className={`${currentSize.box} relative shrink-0 rounded-2xl flex items-center justify-center p-2 transition-transform hover:scale-105 ${
          glow ? 'shadow-lg shadow-cyan-500/20' : ''
        } bg-gradient-to-tr from-slate-950 via-slate-900 to-sky-950 border border-cyan-500/30`}
      >
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="badge-cyan" x1="4" y1="8" x2="60" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="50%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>

            <linearGradient id="badge-glow" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#67E8F9" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>

          {/* Ambient Harmonic Aura (Continuous orbit ring) */}
          <circle cx="32" cy="32" r="28" stroke="url(#badge-cyan)" strokeWidth="1.5" strokeOpacity="0.3" strokeDasharray="3 4" />

          {/* Connected M-to-O harmonic typography mark:
              Flowing connected ribbon forming an M loop that seamlessly interlocks with an empathetic O circle */}
          <path
            d="M 12 46 V 24 C 12 18, 18 16, 22 21 L 32 34 L 42 21 C 46 16, 52 18, 52 24 V 36 C 52 44, 44 48, 36 48 C 28 48, 24 42, 24 35 C 24 26, 31 20, 39 20"
            stroke="url(#badge-cyan)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interlocking Mind Synapse Core */}
          <circle cx="36" cy="34" r="5" fill="url(#badge-glow)" />
          <circle cx="36" cy="34" r="2" fill="#FFFFFF" />
        </svg>
      </div>

      {showText && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-2">
            <MindoWordmarkSVG className={currentSize.wordmark} />
            <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              MINDO
            </span>
          </div>
          {showTagline && (
            <span className={`text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-sky-400 font-semibold tracking-tight mt-0.5 ${currentSize.tagline}`}>
              "Understand Minds, Connect Hearts."
            </span>
          )}
        </div>
      )}
    </div>
  );
};

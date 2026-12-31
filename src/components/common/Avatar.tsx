import React, { useState } from 'react';
import { UserPresence } from '../../types';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  presence?: UserPresence;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  title?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const PRESENCE_COLOR: Record<UserPresence, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-500',
  focus: 'bg-indigo-500',
  offline: 'bg-slate-400',
};

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  presence,
  className = '',
  onClick,
  title,
}) => {
  const [imageError, setImageError] = useState(false);

  const getInitials = (str: string) => {
    if (!str) return 'M';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const isClickable = Boolean(onClick);

  const hasValidPhoto = Boolean(src && src.trim() !== '' && src !== 'clean-white' && !imageError);

  return (
    <div
      onClick={onClick}
      title={title || name}
      className={`relative inline-block shrink-0 ${isClickable ? 'cursor-pointer hover:opacity-95 hover:scale-105 active:scale-95 transition-transform' : ''} ${className}`}
    >
      <div
        className={`${SIZE_MAP[size]} rounded-full overflow-hidden flex items-center justify-center font-bold select-none shadow-sm transition-colors ${
          hasValidPhoto
            ? 'bg-slate-900 border border-slate-700/80'
            : 'bg-white text-slate-900 border border-slate-200 ring-1 ring-slate-200/80 shadow-xs'
        }`}
      >
        {hasValidPhoto ? (
          <img
            src={src}
            alt={name}
            onError={() => setImageError(true)}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="tracking-tight text-slate-900 font-bold drop-shadow-2xs">
            {getInitials(name)}
          </span>
        )}
      </div>

      {presence && (
        <span
          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950 ${PRESENCE_COLOR[presence]}`}
          title={`Status: ${presence}`}
          aria-label={`Status: ${presence}`}
        />
      )}
    </div>
  );
};

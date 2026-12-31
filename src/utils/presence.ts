import { UserPresence } from '../types';

export const formatLastSeen = (
  lastSeen?: string,
  presence: UserPresence = 'offline',
  mindfulStyle: boolean = true
): string => {
  if (presence === 'online') {
    return mindfulStyle ? 'Present & listening' : 'Online';
  }
  if (presence === 'focus') {
    return 'In deep focus 🧘';
  }
  if (presence === 'away') {
    return 'Away reflecting 🌿';
  }

  if (!lastSeen) {
    return 'Offline';
  }

  const date = new Date(lastSeen);
  if (isNaN(date.getTime())) {
    return 'Offline';
  }

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  const timeStr = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (isToday) {
    return `Last seen today at ${timeStr}`;
  }

  if (isYesterday) {
    return `Last seen yesterday at ${timeStr}`;
  }

  const dateStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `Last seen ${dateStr} at ${timeStr}`;
};

export const getPresenceBadgeClass = (presence: UserPresence): {
  dot: string;
  bg: string;
  border: string;
  text: string;
} => {
  switch (presence) {
    case 'online':
      return {
        dot: 'bg-emerald-500',
        bg: 'bg-emerald-500/10',
        border: 'border-emerald-500/20',
        text: 'text-emerald-400',
      };
    case 'focus':
      return {
        dot: 'bg-cyan-500',
        bg: 'bg-cyan-500/10',
        border: 'border-cyan-500/20',
        text: 'text-cyan-400',
      };
    case 'away':
      return {
        dot: 'bg-amber-500',
        bg: 'bg-amber-500/10',
        border: 'border-amber-500/20',
        text: 'text-amber-400',
      };
    case 'offline':
    default:
      return {
        dot: 'bg-slate-500',
        bg: 'bg-slate-500/10',
        border: 'border-slate-500/20',
        text: 'text-slate-400',
      };
  }
};

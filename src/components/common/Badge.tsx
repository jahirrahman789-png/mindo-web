import React from 'react';

interface BadgeProps {
  count?: number;
  label?: string;
  variant?: 'count' | 'muted' | 'accent';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  count,
  label,
  variant = 'count',
  className = '',
}) => {
  if (count !== undefined) {
    if (count <= 0) return null;
    return (
      <span
        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-semibold text-white bg-indigo-600 rounded-full tabular-nums shrink-0 ${className}`}
      >
        {count > 99 ? '99+' : count}
      </span>
    );
  }

  if (label) {
    return (
      <span className={`text-xs text-slate-400 font-medium ${className}`}>
        {label}
      </span>
    );
  }

  return null;
};

import React from 'react';
import { Check, CheckCheck, Clock } from 'lucide-react';
import { MessageStatus } from '../../types';
import { useAuth } from '../../hooks';

interface MessageStatusTicksProps {
  status: MessageStatus;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  showSendingClock?: boolean;
  tickColor?: string;
}

export const MessageStatusTicks: React.FC<MessageStatusTicksProps> = ({
  status,
  size = 'sm',
  className = '',
  showSendingClock = true,
  tickColor,
}) => {
  const { settings } = useAuth();
  const effectiveReadColor = tickColor || settings?.readReceiptTickColor || '#10b981';

  const sizeClasses = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
  }[size];

  // 1. Clock icon while sending / pending
  if (status === 'sending') {
    if (!showSendingClock) {
      return (
        <span
          className={`inline-flex items-center text-slate-400 opacity-60 ${className}`}
          title="Sending message..."
          aria-label="Sending"
        >
          <Clock className={sizeClasses} />
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center text-slate-400 dark:text-zinc-400 animate-pulse ${className}`}
        title="Sending (Pending clock icon)"
        aria-label="Sending"
      >
        <Clock className={sizeClasses} />
      </span>
    );
  }

  // 2. One grey tick when sent
  if (status === 'sent') {
    return (
      <span
        className={`inline-flex items-center text-slate-400 dark:text-zinc-400 ${className}`}
        title="Sent (1 Grey Tick)"
        aria-label="Sent"
      >
        <Check className={sizeClasses} strokeWidth={2.2} />
      </span>
    );
  }

  // 3. Two grey ticks when delivered
  if (status === 'delivered') {
    return (
      <span
        className={`inline-flex items-center text-slate-400 dark:text-zinc-400 ${className}`}
        title="Delivered (2 Grey Ticks)"
        aria-label="Delivered"
      >
        <CheckCheck className={sizeClasses} strokeWidth={2.2} />
      </span>
    );
  }

  // 4. Two ticks in selected read-receipt color when seen (Always ON)
  if (status === 'read') {
    return (
      <span
        className={`inline-flex items-center font-bold transition-colors ${className}`}
        style={{ color: effectiveReadColor }}
        title={`Read (2 Ticks in custom color: ${effectiveReadColor})`}
        aria-label="Read"
      >
        <CheckCheck className={sizeClasses} strokeWidth={2.4} />
      </span>
    );
  }

  return null;
};

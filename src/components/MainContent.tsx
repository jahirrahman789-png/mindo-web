import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  Smile,
  Paperclip,
  Pin,
  VolumeX,
  Volume2,
  Volume1,
  Plus,
  Info,
  Check,
  CheckCheck,
  Heart,
  Sparkles,
  Shield,
  Smartphone,
  Laptop,
  FileText,
  Music,
  Download,
  X,
  ExternalLink,
  ZoomIn,
  Phone,
  PhoneCall,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Square,
  Trash2,
  Reply,
  Copy,
  Forward,
  Star,
  Edit3,
  MoreVertical,
  Ban,
  Play,
  Pause,
  AlertCircle
} from 'lucide-react';
import { useChat, useAuth, useResponsive } from '../hooks';
import { Avatar } from './common/Avatar';
import { Button } from './common/Button';
import { MindoLogo } from './common/MindoLogo';
import { MessageStatusTicks } from './common/MessageStatusTicks';
import { EmojiPicker, getFlagCountryCode } from './common/EmojiPicker';
import { LiveCoCreateModal } from './common/LiveCoCreateModal';
import { ProfilePhotoViewerModal } from './common/ProfilePhotoViewerModal';
import { formatLastSeen } from '../utils/presence';
import { storageService, webrtcService } from '../services';
import { Message, Conversation, User } from '../types';

interface MainContentProps {
  onOpenNewChat?: () => void;
}

export const MainContent: React.FC<MainContentProps> = ({ onOpenNewChat }) => {
  const { user, settings, theme } = useAuth();
  const {
    activeConversation,
    conversations,
    setActiveConversationId,
    messages,
    isLoadingMessages,
    sendMessage,
    editMessage,
    deleteMessageForMe,
    deleteMessageForEveryone,
    toggleStarMessage,
    forwardMessage,
    replyingToMessage,
    setReplyingToMessage,
    toggleProfilePanel,
    togglePin,
    toggleMute,
    addReaction,
    setIsMobileSidebarOpen,
  } = useChat();
  const { isMobile } = useResponsive();

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const isSubmittingRef = useRef<boolean>(false);
  const lastSendTimestampRef = useRef<number>(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState<string | null>(null);
  const [showInputEmojiPicker, setShowInputEmojiPicker] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isHeaderPhotoViewerOpen, setIsHeaderPhotoViewerOpen] = useState<boolean>(false);
  const [showClearChatModal, setShowClearChatModal] = useState<boolean>(false);

  // WhatsApp / Instagram Floating Reaction System State
  const [reactionBarMessageId, setReactionBarMessageId] = useState<string | null>(null);
  const [pickerForMessageId, setPickerForMessageId] = useState<string | null>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const DEFAULT_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

  // Message Interaction States
  const [activeMenuMessageId, setActiveMenuMessageId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editText, setEditText] = useState('');
  const [deleteModalMessage, setDeleteModalMessage] = useState<Message | null>(null);
  const [forwardModalMessage, setForwardModalMessage] = useState<Message | null>(null);
  const [selectedForwardConvIds, setSelectedForwardConvIds] = useState<string[]>([]);
  const [forwardSearchQuery, setForwardSearchQuery] = useState('');

  // Voice Message Recording State
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioMimeTypeRef = useRef<{ mimeType: string; extension: string }>({
    mimeType: 'audio/webm',
    extension: 'webm',
  });
  const [activePlayingAudioId, setActivePlayingAudioId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // File Attachment & Cloud Storage State
  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File;
    name: string;
    size: string;
    type: 'image' | 'audio' | 'file';
    previewUrl?: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const [isCoCreateOpen, setIsCoCreateOpen] = useState(false);

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Click/tap outside listener to close message action menu, floating reaction bar, and picker
  useEffect(() => {
    const handleOutsideInteraction = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        !target.closest('.message-action-menu-trigger') &&
        !target.closest('.message-action-menu-dropdown')
      ) {
        setActiveMenuMessageId(null);
      }
      if (
        !target.closest('.reaction-floating-bar') &&
        !target.closest('.reaction-quick-trigger')
      ) {
        setReactionBarMessageId(null);
      }
      if (
        !target.closest('.reaction-picker-popover') &&
        !target.closest('.reaction-floating-bar')
      ) {
        setPickerForMessageId(null);
      }
    };

    document.addEventListener('mousedown', handleOutsideInteraction);
    document.addEventListener('touchstart', handleOutsideInteraction);
    return () => {
      document.removeEventListener('mousedown', handleOutsideInteraction);
      document.removeEventListener('touchstart', handleOutsideInteraction);
    };
  }, []);

  // Long-press Touch Handlers for Message Reactions
  const handleBubbleTouchStart = (msgId: string, e: React.TouchEvent) => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = setTimeout(() => {
      setReactionBarMessageId(msgId);
      setActiveMenuMessageId(null);
      setPickerForMessageId(null);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(35);
        } catch {
          // ignore
        }
      }
    }, 450);
  };

  const handleBubbleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || !longPressTimerRef.current) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleBubbleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Cleanup recording timer
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, []);


  const handleClearAllMessages = async () => {
    setShowClearChatModal(false);
    try {
      const toClear = [...visibleMessages];
      for (const msg of toClear) {
        await deleteMessageForMe(msg.id);
      }
      setToastMessage('Chat messages cleared for you');
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      console.error('Failed to clear messages:', err);
      showToast(err instanceof Error ? err.message : 'Failed to clear messages');
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    if (textareaRef.current) {
      const start = textareaRef.current.selectionStart || 0;
      const end = textareaRef.current.selectionEnd || 0;
      const nextText = inputText.substring(0, start) + emoji + inputText.substring(end);
      setInputText(nextText);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newPos = start + emoji.length;
          textareaRef.current.setSelectionRange(newPos, newPos);
        }
      }, 0);
    } else {
      setInputText((prev) => prev + emoji);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let type: 'image' | 'audio' | 'file' = 'file';
    if (file.type.startsWith('image/')) type = 'image';
    else if (file.type.startsWith('audio/')) type = 'audio';

    const sizeFormatted =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    const previewUrl = type === 'image' ? URL.createObjectURL(file) : undefined;

    setPendingAttachment({
      file,
      name: file.name,
      size: sizeFormatted,
      type,
      previewUrl,
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = () => {
    if (pendingAttachment?.previewUrl) {
      URL.revokeObjectURL(pendingAttachment.previewUrl);
    }
    setPendingAttachment(null);
    setUploadProgress(null);
  };

  // SEND MESSAGE (with replyTo, attachment, and double-click lock)
  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const now = Date.now();
    if (isSubmittingRef.current || isSending || isUploading || now - lastSendTimestampRef.current < 500) {
      return;
    }
    if (!inputText.trim() && !pendingAttachment) return;

    isSubmittingRef.current = true;
    lastSendTimestampRef.current = now;

    const textToSend = inputText;
    const currentAttachment = pendingAttachment;
    const currentReply = replyingToMessage
      ? {
          id: replyingToMessage.id,
          senderName: replyingToMessage.senderName,
          text: replyingToMessage.text.substring(0, 100),
        }
      : undefined;

    setInputText('');
    setPendingAttachment(null);
    setReplyingToMessage(null);
    setIsSending(true);

    try {
      let uploadedAttachment: Message['attachment'] | undefined = undefined;

      if (currentAttachment && activeConversation) {
        setIsUploading(true);
        const res = await storageService.uploadAttachment(
          currentAttachment.file,
          activeConversation.id,
          (progress) => setUploadProgress(progress)
        );
        uploadedAttachment = {
          type: res.type,
          name: res.name,
          url: res.url,
          size: res.size,
        };
        setIsUploading(false);
        setUploadProgress(null);
      }

      await sendMessage(textToSend, uploadedAttachment, currentReply);
    } catch (err) {
      console.error('Failed to send message:', err);
      setInputText(textToSend);
      setPendingAttachment(currentAttachment);
      showToast(err instanceof Error ? err.message : 'Failed to send message. Please try again.');
    } finally {
      setIsSending(false);
      setIsUploading(false);
      setUploadProgress(null);
      isSubmittingRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Helper: Detect optimal supported audio MIME type across Android, iOS Safari and desktop
  const getOptimalAudioMimeType = (): { mimeType: string; extension: string } => {
    if (typeof MediaRecorder === 'undefined') {
      return { mimeType: 'audio/webm', extension: 'webm' };
    }
    const candidateTypes = [
      { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
      { mimeType: 'audio/webm', extension: 'webm' },
      { mimeType: 'audio/mp4;codecs=opus', extension: 'mp4' },
      { mimeType: 'audio/mp4', extension: 'mp4' },
      { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
      { mimeType: 'audio/ogg', extension: 'ogg' },
    ];
    for (const candidate of candidateTypes) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    }
    return { mimeType: '', extension: 'webm' };
  };

  // VOICE MESSAGE RECORDING (Microphone button beside Emoji button)
  const handleStartVoiceRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Microphone is not supported in this browser environment');
      return;
    }

    try {
      // Voice capture: acoustic echo cancellation, noise suppression, AGC & 48kHz sampling for clean human voice
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        },
      });

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const format = getOptimalAudioMimeType();
      audioMimeTypeRef.current = format;

      const options: MediaRecorderOptions = format.mimeType ? { mimeType: format.mimeType } : {};
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      // Continuous 250ms timeslice to ensure continuous chunk buffering during recording
      recorder.start(250);

      setIsRecordingVoice(true);
      setRecordingSeconds(0);

      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: unknown) {
      console.warn('Voice recording initialization error:', err);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      setIsRecordingVoice(false);
      const isDenied = (err as { name?: string })?.name === 'NotAllowedError' || (err as { name?: string })?.name === 'PermissionDeniedError';
      if (isDenied) {
        showToast('Microphone access was denied. Please allow microphone permissions.');
      } else {
        showToast('Could not access microphone for voice message');
      }
    }
  };

  const handleCancelVoiceRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setIsRecordingVoice(false);
    setRecordingSeconds(0);
    showToast('Voice message cancelled');
  };

  const handleSendVoiceMessage = async () => {
    if (!activeConversation) return;

    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    const duration = Math.max(1, recordingSeconds);
    const recorder = mediaRecorderRef.current;
    const stream = mediaStreamRef.current;

    setIsRecordingVoice(false);
    setRecordingSeconds(0);

    // Stop recorder and await the final stop event to ensure all audio chunks are fully flushed
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true });
        try {
          if (recorder.state === 'recording') {
            recorder.requestData();
          }
          recorder.stop();
        } catch {
          resolve();
        }
      });
    }

    // Immediately stop microphone hardware tracks
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;

    // Check captured human voice chunks
    if (audioChunksRef.current.length === 0) {
      showToast('Voice note too short or empty');
      audioChunksRef.current = [];
      return;
    }

    const format = audioMimeTypeRef.current;
    const actualMimeType = recorder?.mimeType || format.mimeType || 'audio/webm';
    const audioBlob = new Blob(audioChunksRef.current, { type: actualMimeType });
    audioChunksRef.current = [];

    if (audioBlob.size < 100) {
      showToast('Voice note too short or silent');
      return;
    }

    try {
      setIsSending(true);
      const ext = format.extension || 'webm';
      const audioFileName = `voice_note_${Date.now()}.${ext}`;
      const audioFile = new File([audioBlob], audioFileName, { type: actualMimeType });

      // Upload to storage service (cloud storage with persistent Data URL fallback)
      const uploadRes = await storageService.uploadAttachment(audioFile, activeConversation.id);

      const voiceAttachment: Message['attachment'] = {
        type: 'audio',
        name: `Voice Note (${formatTimeDuration(duration)})`,
        url: uploadRes.url,
        size: uploadRes.size,
        duration,
      };

      await sendMessage('', voiceAttachment);
      showToast('Voice note sent');
    } catch (err) {
      console.error('Failed to upload/send voice message:', err);
      showToast('Failed to send voice note');
    } finally {
      setIsSending(false);
    }
  };

  // VOICE CALL & VIDEO CALL (Beside Username in Chat Header with real WebRTC P2P STUN)
  const handleStartCall = async (type: 'voice' | 'video') => {
    if (!user || !activeConversation) return;

    // CRITICAL: Strictly resolve the counterparty recipient (never caller themselves)
    const counterparty: User | { id: string; name: string; avatar?: string; email?: string; username?: string; lastSeen?: string; presence?: User['presence'] } = activeConversation.participants.find(
      (p) =>
        p.id !== user.id &&
        (!user.email || p.email?.toLowerCase() !== user.email.toLowerCase()) &&
        (!user.username || p.username?.toLowerCase() !== user.username.toLowerCase())
    ) || activeConversation.participants.find((p) => p.id !== user.id) || {
      id: activeConversation.creatorId && activeConversation.creatorId !== user.id
        ? activeConversation.creatorId
        : (activeConversation.participantIds?.find((id) => id !== user.id) || 'usr_remote'),
      name: activeConversation.title,
      avatar: activeConversation.avatar,
    };

    try {
      await webrtcService.startCall(
        activeConversation.id,
        user,
        {
          id: counterparty.id,
          name: counterparty.name || activeConversation.title,
          avatar: counterparty.avatar || activeConversation.avatar || '',
          email: counterparty.email,
          username: counterparty.username,
        },
        type
      );
    } catch (err) {
      console.warn('[MINDO WebRTC] Call init notice:', err);
      showToast('Could not initiate call');
    }
  };

  // WHATSAPP-STYLE MESSAGE ACTIONS
  const handleCopyMessage = (text: string) => {
    navigator.clipboard.writeText(text);
    setActiveMenuMessageId(null);
    showToast('Message copied to clipboard');
  };

  const handleReplyMessage = (msg: Message) => {
    setReplyingToMessage(msg);
    setActiveMenuMessageId(null);
    textareaRef.current?.focus();
  };

  const handleToggleStar = async (msg: Message) => {
    setActiveMenuMessageId(null);
    try {
      const isStarred = await toggleStarMessage(msg.id);
      showToast(isStarred ? 'Message starred' : 'Message unstarred');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update star status');
    }
  };

  const handleStartEdit = (msg: Message) => {
    setActiveMenuMessageId(null);
    setEditingMessage(msg);
    setEditText(msg.text);
  };

  const handleSaveEdit = async () => {
    if (!editingMessage || !editText.trim()) return;
    try {
      await editMessage(editingMessage.id, editText.trim());
      setEditingMessage(null);
      setEditText('');
      showToast('Message edited');
    } catch {
      showToast('Failed to edit message');
    }
  };

  const handleOpenDeleteModal = (msg: Message) => {
    setActiveMenuMessageId(null);
    setDeleteModalMessage(msg);
  };

  const handleDeleteForMe = async () => {
    if (!deleteModalMessage) return;
    try {
      await deleteMessageForMe(deleteModalMessage.id);
      setDeleteModalMessage(null);
      showToast('Deleted for you');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete message');
    }
  };

  const handleDeleteForEveryone = async () => {
    if (!deleteModalMessage) return;
    try {
      await deleteMessageForEveryone(deleteModalMessage.id);
      setDeleteModalMessage(null);
      showToast('Deleted for everyone');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Cannot delete for everyone');
    }
  };

  const handleOpenForwardModal = (msg: Message) => {
    setActiveMenuMessageId(null);
    setForwardModalMessage(msg);
    setSelectedForwardConvIds([]);
    setForwardSearchQuery('');
  };

  const handleConfirmForward = async () => {
    if (!forwardModalMessage || selectedForwardConvIds.length === 0) return;
    try {
      await forwardMessage(forwardModalMessage, selectedForwardConvIds);
      setForwardModalMessage(null);
      setSelectedForwardConvIds([]);
      showToast(`Forwarded to ${selectedForwardConvIds.length} conversation(s)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to forward message');
    }
  };

  const formatTimeDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleBackToSidebar = () => {
    setIsMobileSidebarOpen(true);
    if (isMobile) {
      setActiveConversationId(null);
    }
  };

  const QUICK_EMOJIS = ['🤍', '✨', '🌱', '🙏', '💡', '👍'];

  // Typography scale from settings
  const textScaleClass =
    settings.fontSize === 'compact'
      ? 'text-xs'
      : settings.fontSize === 'comfort'
      ? 'text-base'
      : 'text-sm';

  // Bubble geometry from settings
  const bubbleRadiusClass =
    settings.bubbleStyle === 'rounded'
      ? 'rounded-3xl'
      : settings.bubbleStyle === 'minimal'
      ? 'rounded-lg'
      : 'rounded-2xl';

  // Format call duration for WhatsApp-style call history cards
  const formatCallDuration = (sec?: number): string => {
    if (!sec || sec <= 0) return '';
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return remSec > 0 ? `${mins}m ${remSec}s` : `${mins} min`;
  };

  // Theme styling helpers (Light: pure white, no blue glow; Dark: pure black, no unwanted color; Mindo: original 100% untouched)
  const getMainCanvasClass = () => {
    if (theme === 'light') return 'bg-white text-slate-900';
    if (theme === 'dark') return 'bg-black text-white';
    return 'bg-slate-950/40 dark:bg-black/50 text-slate-100';
  };

  const getEmptyCanvasClass = () => {
    if (theme === 'light') return 'bg-white text-slate-900';
    if (theme === 'dark') return 'bg-black text-white';
    return 'bg-slate-950/60 dark:bg-black/80 text-slate-100';
  };

  const getActiveHeaderClass = () => {
    if (theme === 'light') return 'bg-white border-b border-slate-200 text-slate-900 shadow-xs';
    if (theme === 'dark') return 'bg-black border-b border-zinc-900 text-white';
    return 'bg-slate-900/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-slate-800/80 text-white';
  };

  const getHeaderTitleClass = () => {
    if (theme === 'light') return 'text-slate-900';
    return 'text-white';
  };

  const getComposerSectionClass = () => {
    if (theme === 'light') return 'bg-white border-t border-slate-200';
    if (theme === 'dark') return 'bg-black border-t border-zinc-900';
    return 'bg-slate-900/90 dark:bg-zinc-950/90 backdrop-blur-md border-t border-slate-800/80';
  };

  const getComposerInputBoxClass = () => {
    if (theme === 'light') return 'bg-slate-50 border border-slate-300 text-slate-900 focus-within:border-slate-400 focus-within:ring-1 focus-within:ring-slate-300';
    if (theme === 'dark') return 'bg-zinc-950 border border-zinc-800 text-white focus-within:border-zinc-700 focus-within:ring-1 focus-within:ring-zinc-700';
    return 'bg-slate-950/80 dark:bg-zinc-900/80 border border-slate-800/90 focus-within:border-cyan-500/80 focus-within:ring-1 focus-within:ring-cyan-500/50';
  };

  const getComposerTextareaClass = () => {
    if (theme === 'light') return 'text-slate-900 placeholder:text-slate-400';
    if (theme === 'dark') return 'text-white placeholder:text-zinc-500';
    return 'text-slate-100 placeholder:text-slate-500';
  };

  const getBubbleThemeClass = (isMine: boolean, isDeleted: boolean) => {
    if (isDeleted) {
      if (theme === 'light') return 'bg-slate-100 text-slate-500 border border-slate-200 italic';
      if (theme === 'dark') return 'bg-zinc-900 text-zinc-400 border border-zinc-800 italic';
      return 'bg-slate-900/40 text-slate-400 border border-slate-800/60 italic';
    }
    if (isMine) {
      if (theme === 'light') return 'bg-slate-900 text-white shadow-xs';
      if (theme === 'dark') return 'bg-blue-600 text-white shadow-xs';
      return 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-md shadow-cyan-900/30';
    }
    // Incoming message
    if (theme === 'light') return 'bg-slate-100 text-slate-900 border border-slate-200 shadow-xs';
    if (theme === 'dark') return 'bg-zinc-900 text-white border border-zinc-800 shadow-xs';
    return 'bg-slate-900/90 dark:bg-zinc-900/90 text-slate-100 border border-slate-800/90 shadow-sm';
  };

  const getSendBtnClass = () => {
    if (theme === 'light') return 'bg-slate-900 hover:bg-slate-800 text-white shadow-sm';
    if (theme === 'dark') return 'bg-blue-600 hover:bg-blue-500 text-white shadow-sm';
    return 'bg-gradient-to-tr from-cyan-600 to-teal-500 hover:from-cyan-500 hover:to-teal-400 text-white shadow-md shadow-cyan-600/30';
  };

  // On mobile when no conversation is active, return null so home/sidebar takes the entire viewport cleanly
  if (isMobile && !activeConversation) {
    return null;
  }

  // EMPTY STATE on desktop/tablet when no conversation is active
  if (!activeConversation) {
    return (
      <main className={`flex-1 flex flex-col items-center justify-center p-6 text-center overflow-y-auto select-none ${getEmptyCanvasClass()}`}>
        <div className="max-w-md flex flex-col items-center gap-6">
          {/* MINDO Connected Letter Wordmark Logo */}
          <MindoLogo size="xl" glow={theme === 'mindo'} />

          <div className="space-y-2">
            <h1 className={`text-2xl font-bold tracking-tight ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
              MINDO
            </h1>
            <p className={`text-sm font-semibold ${
              theme === 'light'
                ? 'text-slate-700'
                : theme === 'dark'
                ? 'text-zinc-300'
                : 'text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-sky-400'
            }`}>
              "Understand Minds, Connect Hearts."
            </p>
            <p className={`text-xs leading-relaxed max-w-sm ${theme === 'light' ? 'text-slate-600' : 'text-slate-400'}`}>
              A premium, mindful cross-platform messaging environment built to foster deep comprehension, emotional safety, and genuine dialogue.
            </p>
          </div>

          {/* Core Tenets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full text-left">
            <div className={`p-3.5 rounded-2xl space-y-1 ${
              theme === 'light'
                ? 'bg-slate-50 border border-slate-200'
                : theme === 'dark'
                ? 'bg-zinc-950 border border-zinc-800'
                : 'bg-slate-900/80 dark:bg-zinc-950/80 border border-slate-800/80'
            }`}>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                theme === 'light' ? 'bg-slate-200 text-slate-800' : 'bg-cyan-500/10 text-cyan-400'
              }`}>
                <Sparkles className="w-4 h-4" />
              </div>
              <h4 className={`text-xs font-semibold ${theme === 'light' ? 'text-slate-900' : 'text-slate-200'}`}>Mindful Pacing</h4>
              <p className={`text-[11px] ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>Zero urgency pressure. Breathe before responding.</p>
            </div>

            <div className={`p-3.5 rounded-2xl space-y-1 ${
              theme === 'light'
                ? 'bg-slate-50 border border-slate-200'
                : theme === 'dark'
                ? 'bg-zinc-950 border border-zinc-800'
                : 'bg-slate-900/80 dark:bg-zinc-950/80 border border-slate-800/80'
            }`}>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                theme === 'light' ? 'bg-rose-100 text-rose-600' : 'bg-rose-500/10 text-rose-400'
              }`}>
                <Heart className="w-4 h-4" />
              </div>
              <h4 className={`text-xs font-semibold ${theme === 'light' ? 'text-slate-900' : 'text-slate-200'}`}>Connected Hearts</h4>
              <p className={`text-[11px] ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>Empathetic reactions and psychological safety.</p>
            </div>

            <div className={`p-3.5 rounded-2xl space-y-1 ${
              theme === 'light'
                ? 'bg-slate-50 border border-slate-200'
                : theme === 'dark'
                ? 'bg-zinc-950 border border-zinc-800'
                : 'bg-slate-900/80 dark:bg-zinc-950/80 border border-slate-800/80'
            }`}>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                theme === 'light' ? 'bg-emerald-100 text-emerald-700' : 'bg-teal-500/10 text-teal-400'
              }`}>
                <Shield className="w-4 h-4" />
              </div>
              <h4 className={`text-xs font-semibold ${theme === 'light' ? 'text-slate-900' : 'text-slate-200'}`}>Firebase Hardened</h4>
              <p className={`text-[11px] ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>Attribute-based access control and isolated PII.</p>
            </div>
          </div>

          {/* Quick Trigger Action */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            {onOpenNewChat && (
              <Button
                variant="primary"
                onClick={onOpenNewChat}
                leftIcon={<Sparkles className="w-4 h-4" />}
                className={
                  theme === 'light'
                    ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-800'
                    : theme === 'dark'
                    ? 'bg-blue-600 hover:bg-blue-500 text-white border-blue-500'
                    : 'bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 border-cyan-500/30'
                }
              >
                Start Mindful Conversation
              </Button>
            )}
            <div className={`flex items-center gap-2 text-xs ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile</span>
              <span aria-hidden="true">·</span>
              <Laptop className="w-3.5 h-3.5" />
              <span>Tablet & Desktop</span>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Filter messages for current user (hides messages "deleted for me")
  const visibleMessages = messages.filter(
    (m) => !user || !m.deletedForUsers || !m.deletedForUsers.includes(user.id)
  );

  const counterparty = activeConversation.participants.find(
    (p) =>
      p.id !== user?.id &&
      (!user?.email || p.email?.toLowerCase() !== user.email.toLowerCase())
  ) || activeConversation.participants.find((p) => p.id !== user?.id) || activeConversation.participants[0];
  const presence = activeConversation.isGroup ? undefined : counterparty?.presence;

  return (
    <main className={`flex-1 flex flex-col h-full relative overflow-hidden ${getMainCanvasClass()}`}>
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 bg-cyan-600 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ACTIVE CONVERSATION TOP BAR */}
      <div className={`h-[calc(4rem+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-10 select-none ${getActiveHeaderClass()}`}>
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {isMobile && (
            <button
              onClick={handleBackToSidebar}
              className={`w-10 h-10 -ml-1 rounded-xl flex items-center justify-center transition-colors ${
                theme === 'light'
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              aria-label="Back to conversations"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <Avatar
            src={activeConversation.avatar}
            name={activeConversation.title}
            size="md"
            presence={presence}
            onClick={() => setIsHeaderPhotoViewerOpen(true)}
            title="Click to view full screen profile photo"
          />

          <div className="min-w-0 flex flex-col">
            <div className="flex items-center gap-2">
              <h3 className={`text-sm font-semibold truncate ${getHeaderTitleClass()}`}>
                {activeConversation.title}
              </h3>

              {/* VOICE CALL & VIDEO CALL ICONS BESIDE USERNAME */}
              <div className={`flex items-center gap-1 ml-1 rounded-lg p-0.5 border ${
                theme === 'light'
                  ? 'bg-slate-100 border-slate-200'
                  : theme === 'dark'
                  ? 'bg-zinc-900 border-zinc-800'
                  : 'bg-slate-800/50 border-slate-700/50'
              }`}>
                <button
                  type="button"
                  onClick={() => handleStartCall('voice')}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-all active:scale-95 ${
                    theme === 'light'
                      ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200'
                      : theme === 'dark'
                      ? 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                      : 'text-cyan-400 hover:text-white hover:bg-cyan-600/30'
                  }`}
                  title={`Start voice call with ${activeConversation.title}`}
                  aria-label="Start voice call"
                >
                  <Phone className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCall('video')}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-all active:scale-95 ${
                    theme === 'light'
                      ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200'
                      : theme === 'dark'
                      ? 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                      : 'text-teal-400 hover:text-white hover:bg-teal-600/30'
                  }`}
                  title={`Start video call with ${activeConversation.title}`}
                  aria-label="Start video call"
                >
                  <Video className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeConversation.mindfulPace && (
                <span className="hidden sm:inline-block text-[10px] font-normal text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded-md border border-cyan-500/20">
                  Paced
                </span>
              )}
            </div>

            <span className="text-xs text-slate-400 truncate">
              {activeConversation.isGroup
                ? `${activeConversation.participants.length + 1} minds connecting · ${activeConversation.topic || 'Space'}`
                : formatLastSeen(counterparty?.lastSeen, counterparty?.presence)}
            </span>
          </div>
        </div>

        {/* Right Header Action Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative">
          {/* Live Co-Create Button (Shared Canvas & Synchronized Notes) */}
          <button
            type="button"
            onClick={() => setIsCoCreateOpen(true)}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-all active:scale-95 shadow-sm"
            title="Open Live Co-Create: Shared Drawing Canvas & Collaborative Notes"
            aria-label="Live Co-Create"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden sm:inline">Co-Create</span>
          </button>

          <button
            onClick={async () => {
              try {
                await togglePin(activeConversation.id);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Failed to update pin status');
              }
            }}
            className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center transition-colors ${
              activeConversation.pinned
                ? 'text-cyan-400 bg-cyan-500/10'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title={activeConversation.pinned ? 'Unpin thread' : 'Pin thread'}
            aria-label="Pin thread"
          >
            <Pin className={`w-4 h-4 ${activeConversation.pinned ? 'fill-cyan-400' : ''}`} />
          </button>

          <button
            onClick={async () => {
              try {
                await toggleMute(activeConversation.id);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Failed to update mute status');
              }
            }}
            className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center transition-colors ${
              activeConversation.muted
                ? 'text-amber-400 bg-amber-500/10'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title={activeConversation.muted ? 'Unmute' : 'Mute'}
            aria-label="Mute thread"
          >
            <VolumeX className="w-4 h-4" />
          </button>

          <button
            onClick={toggleProfilePanel}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Thread details & profile"
            aria-label="Thread info"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MESSAGE FEED AREA */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* Mindful Space Group Circle Banner */}
        {activeConversation.isGroup && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-900/90 to-cyan-950/40 border border-cyan-500/20 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm select-none">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2 shrink-0">
                {activeConversation.participants.slice(0, 4).map((p, idx) => (
                  <Avatar
                    key={p.id || idx}
                    src={p.avatar}
                    name={p.name}
                    size="sm"
                    className="ring-2 ring-slate-950"
                  />
                ))}
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Mindful Circle Space</p>
                <p className="text-[11px] text-cyan-300/80">
                  Synchronous reflections with intentional response pacing
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                Quiet Mode: Active
              </span>
            </div>
          </div>
        )}

        {isLoadingMessages ? (
          <div className="flex items-center justify-center h-40">
            <div className="flex items-center gap-2 text-cyan-400 text-xs font-medium animate-pulse">
              <Sparkles className="w-4 h-4" />
              <span>Loading reflections...</span>
            </div>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-56 text-center select-none gap-2">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-white">Quiet Sanctuary</h4>
            <p className="text-xs text-slate-400 max-w-xs">
              No messages here yet. Share a thought, reflection, voice note, or photo to begin.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg: Message) => {
            const isMine = msg.senderId === user?.id;
            const isMenuOpen = activeMenuMessageId === msg.id;

            // WHATSAPP-STYLE CALL HISTORY CARD IN CONVERSATION STREAM
            if (msg.callInfo) {
              const isMyCall = msg.callInfo.callerId === user?.id;
              const isMissed = msg.callInfo.status === 'missed' || msg.callInfo.status === 'declined' || msg.callInfo.status === 'cancelled';
              const isVideo = msg.callInfo.type === 'video';

              return (
                <div key={msg.id} className="w-full my-2.5 flex items-center justify-center select-none animate-in fade-in zoom-in-95 duration-150">
                  <div
                    className={`flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl max-w-sm w-full transition-all border shadow-sm ${
                      theme === 'light'
                        ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-slate-100'
                        : theme === 'dark'
                        ? 'bg-zinc-950 border-zinc-800 text-white shadow-black/60'
                        : 'bg-slate-900/90 dark:bg-zinc-950/90 border-slate-800/80 text-slate-100 shadow-cyan-950/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Call Icon with Status Background */}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isMissed
                            ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                            : theme === 'light'
                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                            : theme === 'dark'
                            ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                            : 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                        }`}
                      >
                        {isVideo ? (
                          isMissed ? <VideoOff className="w-5 h-5 text-rose-500" /> : <Video className="w-5 h-5" />
                        ) : (
                          isMissed ? <PhoneOff className="w-5 h-5 text-rose-500" /> : <Phone className="w-5 h-5" />
                        )}
                      </div>

                      {/* Direction, Status, Timestamp and Duration */}
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isMissed ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          ) : isMyCall ? (
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          )}
                          <span
                            className={`text-xs font-bold truncate ${
                              isMissed
                                ? 'text-rose-500'
                                : theme === 'light'
                                ? 'text-slate-900'
                                : 'text-white'
                            }`}
                          >
                            {isMissed
                              ? isMyCall
                                ? `Cancelled ${msg.callInfo.type} call`
                                : `Missed ${msg.callInfo.type} call`
                              : isMyCall
                              ? `Outgoing ${msg.callInfo.type} call`
                              : `Incoming ${msg.callInfo.type} call`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          <span>
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {msg.callInfo.durationSeconds && msg.callInfo.durationSeconds > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                                {formatCallDuration(msg.callInfo.durationSeconds)}
                              </span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-400/90 font-medium">
                                {isMyCall ? 'No answer' : 'Missed'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* One-Touch Quick Callback Action (WhatsApp Style) */}
                    <button
                      type="button"
                      onClick={() => handleStartCall(msg.callInfo!.type)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer ${
                        theme === 'light'
                          ? 'bg-slate-200 hover:bg-slate-300 text-slate-800 shadow-xs'
                          : theme === 'dark'
                          ? 'bg-zinc-900 hover:bg-zinc-800 text-white'
                          : 'bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 border border-cyan-500/30'
                      }`}
                      title={`Call back with ${msg.callInfo.type}`}
                      aria-label={`Call back with ${msg.callInfo.type}`}
                    >
                      {isVideo ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex gap-3 group relative ${isMine ? 'justify-end' : 'justify-start'}`}
              >
                {!isMine && (
                  <Avatar
                    src={msg.senderAvatar}
                    name={msg.senderName}
                    size="sm"
                    className="mt-1 shrink-0"
                  />
                )}

                <div
                  className={`flex flex-col max-w-[85%] sm:max-w-[70%] relative ${
                    isMine ? 'items-end' : 'items-start'
                  }`}
                >
                  {!isMine && (
                    <span className="text-[11px] font-medium text-slate-400 mb-1 ml-1">
                      {msg.senderName}
                    </span>
                  )}

                  {/* WHATSAPP ACTION BUTTONS (VISIBLE ON MOBILE TOUCH & HOVER ON DESKTOP) */}
                  <div
                    className={`absolute top-1 z-20 flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ${
                      isMine ? '-left-16' : '-right-16'
                    }`}
                  >
                    {/* Quick React Trigger Button (WhatsApp/Instagram style) */}
                    {!msg.isDeletedForEveryone && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuMessageId(null);
                          setPickerForMessageId(null);
                          setReactionBarMessageId(reactionBarMessageId === msg.id ? null : msg.id);
                        }}
                        className="reaction-quick-trigger w-7 h-7 rounded-full bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-cyan-300 flex items-center justify-center shadow-lg border border-slate-700/60 transition-transform hover:scale-105 active:scale-95"
                        title="React to message"
                        aria-label="React to message"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReactionBarMessageId(null);
                        setPickerForMessageId(null);
                        setActiveMenuMessageId(isMenuOpen ? null : msg.id);
                      }}
                      className="message-action-menu-trigger w-7 h-7 rounded-full bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shadow-lg border border-slate-700/60 transition-transform hover:scale-105 active:scale-95"
                      title="Message options"
                      aria-label="Message options"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* FLOATING EMOJI REACTION BAR (WhatsApp / Instagram style on long-press or react trigger) */}
                  {reactionBarMessageId === msg.id && !msg.isDeletedForEveryone && (
                    <div
                      className={`reaction-floating-bar absolute -top-11 z-30 px-2 py-1 rounded-full bg-slate-900/95 dark:bg-zinc-950/95 backdrop-blur-xl border border-slate-700/80 shadow-2xl flex items-center gap-1 animate-in fade-in zoom-in-95 duration-150 select-none ${
                        isMine ? 'right-0' : 'left-0'
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {DEFAULT_REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={async () => {
                            setReactionBarMessageId(null);
                            try {
                              await addReaction(msg.id, emoji);
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Failed to update reaction');
                            }
                          }}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-base sm:text-lg hover:scale-130 active:scale-95 hover:bg-slate-800/80 transition-transform cursor-pointer"
                          title={`React with ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}

                      {/* Plus button at the end to open full emoji keyboard */}
                      <button
                        type="button"
                        onClick={() => {
                          setReactionBarMessageId(null);
                          setPickerForMessageId(msg.id);
                        }}
                        className="w-7 h-7 rounded-full bg-slate-800/90 hover:bg-cyan-600/30 text-slate-300 hover:text-cyan-300 flex items-center justify-center transition-all hover:scale-110 active:scale-95 border border-slate-700/60 ml-0.5"
                        title="Pick any emoji (heart, funny, attitude, angry...)"
                        aria-label="Pick any emoji"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* FULL EMOJI KEYBOARD FOR REACTIONS (Categorical picker with search) */}
                  {pickerForMessageId === msg.id && !msg.isDeletedForEveryone && (
                    <div
                      className={`reaction-picker-popover absolute z-40 ${
                        isMine ? 'right-0 -top-2' : 'left-0 -top-2'
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <EmojiPicker
                        onSelectEmoji={async (emoji) => {
                          setPickerForMessageId(null);
                          try {
                            await addReaction(msg.id, emoji);
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Failed to update reaction');
                          }
                        }}
                        onClose={() => setPickerForMessageId(null)}
                        className="shadow-2xl border-cyan-500/40"
                      />
                    </div>
                  )}

                  {/* WHATSAPP-STYLE CONTEXT DROPDOWN MENU */}
                  {isMenuOpen && (
                    <div
                      className={`message-action-menu-dropdown absolute top-8 z-30 w-44 rounded-2xl bg-slate-900/95 dark:bg-zinc-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-1.5 flex flex-col gap-0.5 text-xs select-none ${
                        isMine ? 'right-0' : 'left-0'
                      } animate-in fade-in zoom-in-95 duration-100`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* 1. Reply */}
                      <button
                        type="button"
                        onClick={() => handleReplyMessage(msg)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                      >
                        <Reply className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Reply</span>
                      </button>

                      {/* 2. Copy */}
                      {msg.text && !msg.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.text)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Copy</span>
                        </button>
                      )}

                      {/* 3. Forward */}
                      {!msg.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => handleOpenForwardModal(msg)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                          <Forward className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Forward</span>
                        </button>
                      )}

                      {/* 4. Star */}
                      {!msg.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => handleToggleStar(msg)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                          <Star className={`w-3.5 h-3.5 ${msg.isStarred ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
                          <span>{msg.isStarred ? 'Unstar' : 'Star'}</span>
                        </button>
                      )}

                      {/* 5. Edit (only for sender) */}
                      {isMine && !msg.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(msg)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                          <span>Edit</span>
                        </button>
                      )}

                      {/* 6. Delete */}
                      <button
                        type="button"
                        onClick={() => handleOpenDeleteModal(msg)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>Delete...</span>
                      </button>
                    </div>
                  )}

                  {/* MESSAGE BUBBLE */}
                  <div
                    onTouchStart={(e) => !msg.isDeletedForEveryone && handleBubbleTouchStart(msg.id, e)}
                    onTouchMove={handleBubbleTouchMove}
                    onTouchEnd={handleBubbleTouchEnd}
                    onTouchCancel={handleBubbleTouchEnd}
                    onContextMenu={(e) => {
                      if (!msg.isDeletedForEveryone) {
                        e.preventDefault();
                        setActiveMenuMessageId(null);
                        setPickerForMessageId(null);
                        setReactionBarMessageId(reactionBarMessageId === msg.id ? null : msg.id);
                      }
                    }}
                    className={`relative px-4 py-2.5 ${bubbleRadiusClass} ${textScaleClass} leading-relaxed transition-all cursor-pointer select-text ${getBubbleThemeClass(
                      isMine,
                      Boolean(msg.isDeletedForEveryone)
                    )}`}
                  >
                    {/* QUOTED REPLY BANNER */}
                    {msg.replyTo && !msg.isDeletedForEveryone && (
                      <div className="mb-2 p-2 rounded-xl bg-black/25 border-l-4 border-cyan-300 text-xs flex flex-col gap-0.5">
                        <span className="font-bold text-cyan-200 text-[11px]">
                          {msg.replyTo.senderName}
                        </span>
                        <p className="text-slate-200 line-clamp-2 text-[11px] opacity-90">
                          {msg.replyTo.text}
                        </p>
                      </div>
                    )}

                    {/* DELETED FOR EVERYONE NOTICE */}
                    {msg.isDeletedForEveryone ? (
                      <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                        <Ban className="w-4 h-4 text-slate-500" />
                        <span>This message was deleted</span>
                      </div>
                    ) : (
                      <>
                        {/* ATTACHMENT RENDERING */}
                        {msg.attachment && (
                          <div className="mb-2">
                            {msg.attachment.type === 'image' && (
                              <div className="relative group/img overflow-hidden rounded-xl bg-black/50 border border-slate-800/80 max-w-sm flex items-center justify-center">
                                <img
                                  src={msg.attachment.url}
                                  alt={msg.attachment.name}
                                  className="max-h-80 sm:max-h-96 w-auto max-w-full object-contain rounded-xl cursor-pointer transition-transform duration-200 hover:scale-[1.01] block mx-auto"
                                  onClick={() =>
                                    setLightboxImage({
                                      url: msg.attachment!.url,
                                      name: msg.attachment!.name,
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImage({
                                      url: msg.attachment!.url,
                                      name: msg.attachment!.name,
                                    })
                                  }
                                  className="absolute bottom-2 right-2 bg-black/75 hover:bg-black/90 backdrop-blur-md px-2 py-1 rounded-md text-[10px] text-white flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover/img:opacity-100 transition-opacity"
                                >
                                  <ZoomIn className="w-3 h-3 text-cyan-300" />
                                  <span>Full view</span>
                                </button>
                              </div>
                            )}

                            {/* VOICE NOTE & AUDIO ATTACHMENT */}
                            {msg.attachment.type === 'audio' && (
                              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/90 flex flex-col gap-2 min-w-[240px] max-w-xs">
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const audioEl = document.getElementById(`audio_${msg.id}`) as HTMLAudioElement;
                                      if (audioEl) {
                                        if (audioEl.paused) {
                                          // Stop any other currently playing audio elements
                                          document.querySelectorAll('audio').forEach((el) => {
                                            if (el.id !== `audio_${msg.id}`) {
                                              el.pause();
                                              el.currentTime = 0;
                                            }
                                          });
                                          audioEl.play().then(() => {
                                            setActivePlayingAudioId(msg.id);
                                          }).catch((err) => {
                                            console.warn('Audio playback error:', err);
                                            setActivePlayingAudioId(null);
                                          });
                                        } else {
                                          audioEl.pause();
                                          setActivePlayingAudioId(null);
                                        }
                                      }
                                    }}
                                    className="w-10 h-10 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-cyan-600/30 transition-transform active:scale-95"
                                  >
                                    {activePlayingAudioId === msg.id ? (
                                      <Pause className="w-4 h-4 fill-white" />
                                    ) : (
                                      <Play className="w-4 h-4 fill-white ml-0.5" />
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between text-[11px] text-slate-300 font-medium">
                                      <span className="flex items-center gap-1">
                                        <Mic className="w-3 h-3 text-cyan-400" />
                                        Voice Note
                                      </span>
                                      <span className="tabular-nums text-slate-400 font-mono">
                                        {msg.attachment.duration
                                          ? formatTimeDuration(msg.attachment.duration)
                                          : '0:08'}
                                      </span>
                                    </div>

                                    {/* Waveform Graphic */}
                                    <div className="flex items-center gap-1 h-5 mt-1">
                                      {[40, 75, 55, 90, 65, 30, 80, 100, 45, 70, 85, 40, 60].map(
                                        (h, idx) => (
                                          <div
                                            key={idx}
                                            className={`flex-1 rounded-full transition-all ${
                                              activePlayingAudioId === msg.id
                                                ? 'bg-cyan-400 animate-pulse'
                                                : 'bg-slate-600'
                                            }`}
                                            style={{ height: `${h}%` }}
                                          />
                                        )
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <audio
                                  id={`audio_${msg.id}`}
                                  src={msg.attachment.url}
                                  preload="auto"
                                  onEnded={() => setActivePlayingAudioId(null)}
                                  onError={() => setActivePlayingAudioId(null)}
                                  className="hidden"
                                />
                              </div>
                            )}

                            {msg.attachment.type === 'file' && (
                              <a
                                href={msg.attachment.url}
                                download={msg.attachment.name}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/90 hover:border-cyan-500/50 flex items-center justify-between gap-3 min-w-[220px] max-w-xs transition-all group/file"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center shrink-0 group-hover/file:bg-cyan-500/20 transition-colors">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-200 truncate group-hover/file:text-cyan-300 transition-colors">
                                      {msg.attachment.name}
                                    </p>
                                    <span className="text-[10px] text-slate-400">
                                      {msg.attachment.size || 'Document'}
                                    </span>
                                  </div>
                                </div>
                                <Download className="w-4 h-4 text-slate-400 group-hover/file:text-white shrink-0" />
                              </a>
                            )}
                          </div>
                        )}

                        {/* MESSAGE TEXT */}
                        {msg.text && (
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        )}
                      </>
                    )}

                    {/* STATUS & TIMESTAMP FOOTER */}
                    <div
                      className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] tabular-nums select-none ${
                        isMine ? 'text-cyan-100' : 'text-slate-400'
                      }`}
                    >
                      {msg.isStarred && (
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      )}

                      {msg.isEdited && (
                        <span className="italic text-[9px] opacity-75">(edited)</span>
                      )}

                      <span>
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      {/* WhatsApp Ticks: Clock for sending, 1 grey for sent, 2 grey for delivered, 2 customized ticks for read */}
                      {isMine && settings.readReceipts && !msg.isDeletedForEveryone && (
                        <MessageStatusTicks
                          status={msg.status}
                          size="xs"
                          className="ml-0.5"
                          tickColor={settings.readReceiptTickColor}
                        />
                      )}
                    </div>
                  </div>

                  {/* REACTIONS DISPLAY DIRECTLY BELOW MESSAGE */}
                  {msg.reactions && msg.reactions.length > 0 && !msg.isDeletedForEveryone && (
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      {msg.reactions.map((reaction, i) => {
                        const hasReacted = Boolean(user && reaction.users?.includes(user.id));
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={async () => {
                              try {
                                await addReaction(msg.id, reaction.emoji);
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Failed to update reaction');
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs transition-all active:scale-95 ${
                              hasReacted
                                ? 'bg-cyan-500/25 border border-cyan-400/70 text-cyan-200 font-semibold shadow-sm shadow-cyan-900/30'
                                : 'bg-slate-900/90 dark:bg-zinc-900/90 border border-slate-800 text-slate-300 hover:border-cyan-500/40'
                            }`}
                            title={`Reacted by ${reaction.users?.length || reaction.count} participant(s). Click to ${hasReacted ? 'remove' : 'react'}`}
                          >
                            {(() => {
                              const reactionFlagCode = getFlagCountryCode(reaction.emoji);
                              return reactionFlagCode ? (
                                <span className="w-4 h-2.5 inline-flex overflow-hidden rounded-[2px] shadow-xs border border-white/20 shrink-0">
                                  <img
                                    src={`https://flagcdn.com/${reactionFlagCode}.svg`}
                                    alt={reaction.emoji}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = 'none';
                                      const fb = e.currentTarget.parentElement?.querySelector('.fallback-pill-flag') as HTMLElement;
                                      if (fb) fb.style.display = 'inline';
                                    }}
                                  />
                                  <span className="fallback-pill-flag hidden text-xs leading-none">{reaction.emoji}</span>
                                </span>
                              ) : (
                                <span className="text-sm leading-none">{reaction.emoji}</span>
                              );
                            })()}
                            <span className={`text-[10px] font-mono font-medium ${hasReacted ? 'text-cyan-300' : 'text-slate-400'}`}>
                              {reaction.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* COMPOSER / INPUT SECTION */}
      <div className={`p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0 ${getComposerSectionClass()}`}>
        <form onSubmit={handleSend} className="relative flex flex-col gap-2 max-w-4xl mx-auto">
          {/* QUOTE REPLY BANNER (WhatsApp style above input) */}
          {replyingToMessage && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border-l-4 border-cyan-400 border border-slate-800 shadow-md animate-in slide-in-from-bottom-2 duration-150">
              <div className="flex flex-col text-xs min-w-0">
                <span className="font-bold text-cyan-300 flex items-center gap-1">
                  <Reply className="w-3.5 h-3.5" />
                  Replying to {replyingToMessage.senderName}
                </span>
                <span className="text-slate-300 truncate text-[11px] mt-0.5">
                  {replyingToMessage.text || 'Attachment'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReplyingToMessage(null)}
                className="w-6 h-6 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Pending File Attachment Preview */}
          {pendingAttachment && (
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/90 border border-slate-800 animate-in fade-in slide-in-from-bottom-2 duration-150">
              <div className="flex items-center gap-3 min-w-0">
                {pendingAttachment.type === 'image' && pendingAttachment.previewUrl ? (
                  <img
                    src={pendingAttachment.previewUrl}
                    alt="Preview"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                  />
                ) : pendingAttachment.type === 'audio' ? (
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                    <Music className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {pendingAttachment.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {pendingAttachment.size} · Ready to share
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={removeAttachment}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
                aria-label="Remove attachment"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
            accept="image/*,audio/*,.pdf,.doc,.docx,.txt"
          />

          {/* Pacing Info & Quick Reactions */}
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="flex items-center gap-1.5 text-[11px] truncate">
              <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="truncate">MINDO: Shift + Enter for new line</span>
            </span>
            <div className="hidden sm:flex items-center gap-1 text-slate-400 text-[11px]">
              {QUICK_EMOJIS.slice(0, 4).map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => handleInsertEmoji(emoji)}
                  className="px-1.5 py-0.5 rounded hover:bg-slate-800 text-slate-300 transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Floating Categorical Emoji Picker */}
          {showInputEmojiPicker && (
            <div className="absolute bottom-20 right-4 sm:right-8 z-40 max-w-[calc(100vw-32px)]">
              <EmojiPicker
                onSelectEmoji={handleInsertEmoji}
                onClose={() => setShowInputEmojiPicker(false)}
              />
            </div>
          )}

          {/* INPUT TOOLBAR WITH MICROPHONE NEXT TO EMOJI */}
          {isRecordingVoice ? (
            /* ACTIVE VOICE RECORDING BAR */
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-cyan-950/40 border border-cyan-500/50 shadow-lg shadow-cyan-950/30 animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping shrink-0" />
                <span className="text-xs font-mono font-bold text-white tracking-wider shrink-0">
                  {formatTimeDuration(recordingSeconds)}
                </span>
                <div className="hidden sm:flex items-center gap-1 h-5">
                  {[20, 50, 80, 40, 100, 60, 30, 90, 70, 40].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 bg-cyan-400 rounded-full animate-pulse"
                      style={{ height: `${h}%`, animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
                <span className="text-xs text-cyan-300 font-medium truncate">Recording voice...</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCancelVoiceRecording}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/30 text-rose-300 hover:text-rose-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendVoiceMessage}
                  className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1 shadow-md shadow-cyan-600/30 transition-all active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          ) : (
            /* STANDARD TEXT INPUT WITH MICROPHONE NEXT TO EMOJI BUTTON */
            <div className={`flex items-end gap-1.5 sm:gap-2 rounded-2xl p-1.5 sm:p-2 transition-all ${getComposerInputBoxClass()}`}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  theme === 'light'
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
                    : 'text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10'
                }`}
                title="Add image, audio, or document"
                aria-label="Add attachment"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder="Understand minds, connect hearts..."
                className={`flex-1 min-w-0 bg-transparent border-0 outline-none text-sm resize-none max-h-32 min-h-[36px] py-1.5 px-1.5 sm:px-2 ${getComposerTextareaClass()}`}
              />

              {/* Emoji Picker Button */}
              <button
                type="button"
                onClick={() => setShowInputEmojiPicker((prev) => !prev)}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  showInputEmojiPicker
                    ? theme === 'light'
                      ? 'text-slate-900 bg-slate-200 border border-slate-300'
                      : 'text-cyan-400 bg-cyan-500/20 border border-cyan-500/40'
                    : theme === 'light'
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
                title="Emoji picker"
                aria-label="Select emoji"
              >
                <Smile className="w-4 h-4" />
              </button>

              {/* MICROPHONE BUTTON NEXT TO EMOJI FOR VOICE MESSAGES */}
              <button
                type="button"
                onClick={handleStartVoiceRecording}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  theme === 'light'
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
                    : 'text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10'
                }`}
                title="Record voice message"
                aria-label="Record voice message"
              >
                <Mic className="w-4 h-4" />
              </button>

              {/* Send Button */}
              <button
                type="submit"
                onClick={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                disabled={(!inputText.trim() && !pendingAttachment) || isSending || isUploading}
                className={`w-9 h-9 sm:min-w-[44px] sm:min-h-[44px] rounded-xl flex items-center justify-center transition-all disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 shrink-0 cursor-pointer ${getSendBtnClass()}`}
                aria-label="Send message"
                title="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          )}
        </form>
      </div>

      {/* WHATSAPP-STYLE DELETE MODAL (Delete for Me & Delete for Everyone) */}
      {deleteModalMessage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setDeleteModalMessage(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-400">
              <Trash2 className="w-5 h-5" />
              <h3 className="text-base font-bold text-white">Delete Message?</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Choose how you would like this message deleted:
            </p>

            <div className="space-y-2 pt-1">
              {/* Option 1: Delete for Everyone (if sender) */}
              {deleteModalMessage.senderId === user?.id && !deleteModalMessage.isDeletedForEveryone && (
                <button
                  type="button"
                  onClick={handleDeleteForEveryone}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center justify-between transition-colors"
                >
                  <span>Delete for Everyone</span>
                  <span className="text-[10px] text-rose-400 font-normal">Replaces with notice</span>
                </button>
              )}

              {/* Option 2: Delete for Me */}
              <button
                type="button"
                onClick={handleDeleteForMe}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-between transition-colors"
              >
                <span>Delete for Me</span>
                <span className="text-[10px] text-slate-400 font-normal">Only hides from your view</span>
              </button>

              {/* Option 3: Cancel */}
              <button
                type="button"
                onClick={() => setDeleteModalMessage(null)}
                className="w-full py-2 px-3 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP-STYLE EDIT MODAL */}
      {editingMessage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingMessage(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-teal-400">
              <Edit3 className="w-5 h-5" />
              <h3 className="text-base font-bold text-white">Edit Message</h3>
            </div>

            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={3}
              className="w-full text-xs p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 outline-none focus:border-cyan-500 resize-none"
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditingMessage(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleSaveEdit}
                className="bg-cyan-600 hover:bg-cyan-500"
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP-STYLE FORWARD MODAL */}
      {forwardModalMessage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setForwardModalMessage(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-cyan-400">
                <Forward className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">Forward Message</h3>
              </div>
              <button
                type="button"
                onClick={() => setForwardModalMessage(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              placeholder="Search conversations..."
              value={forwardSearchQuery}
              onChange={(e) => setForwardSearchQuery(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 outline-none focus:border-cyan-500"
            />

            <div className="flex-1 overflow-y-auto space-y-1.5 max-h-60 pr-1">
              {conversations
                .filter((c) =>
                  !forwardSearchQuery ||
                  c.title.toLowerCase().includes(forwardSearchQuery.toLowerCase())
                )
                .map((conv) => {
                  const isChecked = selectedForwardConvIds.includes(conv.id);
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        setSelectedForwardConvIds((prev) =>
                          isChecked ? prev.filter((id) => id !== conv.id) : [...prev, conv.id]
                        );
                      }}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-cyan-500 bg-cyan-500/10 text-white'
                          : 'border-slate-800 hover:bg-slate-800/60 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={conv.avatar} name={conv.title} size="sm" />
                        <span className="text-xs font-semibold truncate">{conv.title}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="w-4 h-4 accent-cyan-500 rounded"
                      />
                    </div>
                  );
                })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <span className="text-xs text-slate-400">
                {selectedForwardConvIds.length} chat(s) selected
              </span>
              <Button
                type="button"
                variant="primary"
                disabled={selectedForwardConvIds.length === 0}
                onClick={handleConfirmForward}
                className="bg-cyan-600 hover:bg-cyan-500"
              >
                Forward Message
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* CLEAR CHAT CONFIRMATION MODAL */}
      {showClearChatModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150 select-none"
          onClick={() => setShowClearChatModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Clear Messages?</h3>
                <p className="text-xs text-slate-400">This will clear messages from this chat for you.</p>
              </div>
            </div>

            <p className="text-xs text-slate-300">
              Messages will be removed from your view. Other participants will still keep their copies.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowClearChatModal(false)}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleClearAllMessages}
                className="bg-rose-600 hover:bg-rose-500 text-white"
              >
                Clear Messages
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between pb-3 text-slate-300">
              <span className="text-xs font-medium truncate max-w-xs sm:max-w-md">
                {lightboxImage.name}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  download={lightboxImage.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  onClick={() => setLightboxImage(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  aria-label="Close lightbox"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <img
              src={lightboxImage.url}
              alt={lightboxImage.name}
              className="max-h-[80vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl border border-slate-800"
            />
          </div>
        </div>
      )}

      {/* LIVE CO-CREATE MODAL (Shared Drawing Canvas & Collaborative Notes) */}
      {user && activeConversation && isCoCreateOpen && (
        <LiveCoCreateModal
          conversation={activeConversation}
          currentUser={user}
          isOpen={isCoCreateOpen}
          onClose={() => setIsCoCreateOpen(false)}
        />
      )}

      {/* Instagram & WhatsApp Full-Screen Profile Photo Viewer for Active Conversation */}
      {activeConversation && isHeaderPhotoViewerOpen && (
        <ProfilePhotoViewerModal
          isOpen={isHeaderPhotoViewerOpen}
          onClose={() => setIsHeaderPhotoViewerOpen(false)}
          photoUrl={
            activeConversation.avatar ||
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80'
          }
          user={{
            name: activeConversation.title,
            username: activeConversation.isGroup ? 'mindful_circle' : counterparty?.username || activeConversation.title.toLowerCase().replace(/\s+/g, '_'),
            avatar: activeConversation.avatar,
            statusMessage: activeConversation.topic || 'Mindful presence on MINDO',
            presence: activeConversation.isGroup ? undefined : presence,
          }}
          isCurrentUser={false}
        />
      )}
    </main>
  );
};

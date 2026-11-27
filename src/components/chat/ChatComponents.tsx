import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Edit3,
  FileText,
  Forward,
  Info,
  Mic,
  Paperclip,
  Phone,
  Pin,
  Play,
  Pause,
  Reply,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Video,
  Flag,
  Image as ImageIcon,
} from 'lucide-react';
import { Avatar, IconButton } from '@/src/components/common/CoreUI';
import type { Conversation, Message, MessageDeliveryState } from '@/src/types/nova';
import { useTranslation } from 'react-i18next';

export function formatShortTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Message delivery state indicator — NEVER color alone; always renders Icon + explicit Text Label.
 */
export function MessageStatus({
  state,
  onRetry,
}: {
  state: MessageDeliveryState;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();

  if (state === 'failed') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-1.5 py-0.5 text-[11px] font-bold text-red-200 hover:bg-red-500/30 cursor-pointer"
      >
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t('chats.states.failed')}</span>
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
      </button>
    );
  }

  const map: Record<Exclude<MessageDeliveryState, 'failed'>, { icon: React.ReactNode; label: string }> = {
    sending: {
      icon: <Clock className="h-3 w-3 opacity-80" aria-hidden="true" />,
      label: t('chats.states.sending'),
    },
    sent: {
      icon: <Check className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />,
      label: t('chats.states.sent'),
    },
    delivered: {
      icon: <CheckCheck className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />,
      label: t('chats.states.delivered'),
    },
    read: {
      icon: <CheckCheck className="h-3.5 w-3.5 text-[var(--nv-accent)]" aria-hidden="true" />,
      label: t('chats.states.read'),
    },
  };

  const info = map[state];
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium opacity-90">
      {info.icon}
      <span>{info.label}</span>
    </span>
  );
}

export function ChatListItem({
  conversation,
  active,
  online,
  onClick,
}: {
  conversation: Conversation;
  active?: boolean;
  online?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[68px] w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition-colors cursor-pointer ${
        active
          ? 'bg-[var(--nv-surface-container)] ring-1 ring-[var(--nv-primary)]/40'
          : 'hover:bg-[var(--nv-surface-low)]'
      }`}
    >
      <Avatar
        name={conversation.title}
        color={conversation.avatarColor}
        online={online}
        isGroup={conversation.type === 'group'}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold text-[var(--nv-on-surface)]">
            {conversation.title}
          </span>
          <bdi
            dir="ltr"
            className="shrink-0 text-[11px] font-medium text-[var(--nv-on-surface-variant)] tabular-nums"
          >
            {formatShortTime(conversation.lastMessageAt)}
          </bdi>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">
            {conversation.lastMessageText}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {conversation.pinned && (
              <Pin className="h-3.5 w-3.5 text-[var(--nv-outline)]" aria-label="Pinned chat" />
            )}
            {conversation.unreadCount > 0 && (
              <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--nv-primary-container)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {conversation.unreadCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

export function ConversationHeader({
  title,
  subtitle,
  avatarColor,
  online,
  isGroup,
  onBack,
  onVoiceCall,
  onVideoCall,
  onSearch,
  onAskNova,
  onInfo,
}: {
  title: string;
  subtitle: string;
  avatarColor: string;
  online?: boolean;
  isGroup?: boolean;
  onBack?: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onSearch: () => void;
  onAskNova: () => void;
  onInfo: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 flex min-h-[64px] items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)]/95 px-2 sm:px-4 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-2">
        {onBack && (
          <IconButton label="Back to chats" onClick={onBack} className="lg:hidden">
            <Reply className="h-5 w-5 rtl:-scale-x-100" />
          </IconButton>
        )}
        <button
          type="button"
          onClick={onInfo}
          className="flex min-h-[48px] min-w-0 items-center gap-2.5 rounded-xl px-1.5 text-start hover:bg-[var(--nv-surface-low)] cursor-pointer"
        >
          <Avatar name={title} color={avatarColor} online={online} isGroup={isGroup} size="sm" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-[var(--nv-on-surface)]">{title}</h2>
            <p className="truncate text-[11px] font-medium text-[var(--nv-on-surface-variant)]">
              {subtitle}
            </p>
          </div>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <IconButton label="Ask NOVA AI about selected messages" onClick={onAskNova}>
          <Sparkles className="h-5 w-5 text-[var(--nv-tertiary)]" />
        </IconButton>
        <IconButton label="Search messages in chat" onClick={onSearch}>
          <FileText className="h-4 w-4 hidden" />
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </IconButton>
        <IconButton label="NOVA voice call" onClick={onVoiceCall}>
          <Phone className="h-5 w-5" />
        </IconButton>
        <IconButton label="NOVA video call" onClick={onVideoCall}>
          <Video className="h-5 w-5" />
        </IconButton>
      </div>
    </header>
  );
}

export function ReactionBar({
  onSelect,
}: {
  onSelect: (emoji: string) => void;
}) {
  const emojis = ['❤️', '👍', '😂', '🔥', '👏', '😮'];
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-1 shadow-lg">
      {emojis.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React with ${emoji}`}
          onClick={() => onSelect(emoji)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-lg hover:bg-[var(--nv-surface-container)] cursor-pointer"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function MessageBubble({
  message,
  isMine,
  showSenderName,
  selectedForAi,
  onToggleSelectForAi,
  onOpenActions,
  onRetry,
  onQuickReact,
}: {
  message: Message;
  isMine: boolean;
  showSenderName: boolean;
  selectedForAi?: boolean;
  onToggleSelectForAi?: () => void;
  onOpenActions: (msg: Message) => void;
  onRetry: (id: string) => void;
  onQuickReact: (id: string, emoji: string) => void;
}) {
  const { t } = useTranslation();
  const [playingVoice, setPlayingVoice] = useState(false);

  if (message.kind === 'system') {
    return (
      <div className="my-2 flex justify-center">
        <span className="rounded-xl bg-[var(--nv-surface-container)] px-3 py-1.5 text-center text-xs font-medium text-[var(--nv-on-surface-variant)]">
          {message.text}
        </span>
      </div>
    );
  }

  return (
    <div className={`group flex w-full items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
      {onToggleSelectForAi && (
        <button
          type="button"
          aria-label={selectedForAi ? 'Deselect message for NOVA AI' : 'Select message for NOVA AI'}
          onClick={onToggleSelectForAi}
          className={`mb-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs transition-opacity cursor-pointer ${
            selectedForAi
              ? 'border-[var(--nv-primary)] bg-[var(--nv-primary-container)] text-white opacity-100'
              : 'border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] opacity-60 group-hover:opacity-100'
          }`}
        >
          {selectedForAi ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3 w-3" />}
        </button>
      )}

      <div className={`flex max-w-[82%] sm:max-w-[68%] flex-col ${isMine ? 'items-end' : 'items-start'}`}>
        <div
          onClick={() => onOpenActions(message)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpenActions(message);
          }}
          className={`relative cursor-pointer px-3.5 py-2.5 shadow-xs transition-transform active:scale-[0.99] ${
            isMine
              ? 'bubble-sent-radius bg-[var(--nv-bubble-sent)] text-[var(--nv-bubble-sent-text)]'
              : 'bubble-received-radius bg-[var(--nv-bubble-received)] text-[var(--nv-bubble-received-text)]'
          } ${selectedForAi ? 'ring-2 ring-[var(--nv-accent)]' : ''}`}
        >
          {showSenderName && !isMine && (
            <p className="mb-1 text-xs font-bold text-[var(--nv-primary)]">{message.senderName}</p>
          )}

          {message.forwarded && (
            <p className="mb-1 flex items-center gap-1 text-[11px] italic opacity-80">
              <Forward className="h-3 w-3" /> {t('chats.forwarded')}
            </p>
          )}

          {message.replyPreview && (
            <div className="mb-2 rounded-lg border-s-2 border-[var(--nv-accent)] bg-black/15 px-2.5 py-1.5 text-xs">
              <p className="font-bold opacity-90">{message.replyPreview.senderName}</p>
              <p className="line-clamp-1 opacity-80">{message.replyPreview.text}</p>
            </div>
          )}

          {message.deletedForAllAt ? (
            <p className="text-sm italic opacity-75">{t('chats.deletedMessage')}</p>
          ) : (
            <>
              {message.kind === 'image' && message.mediaUrl && (
                <img
                  src={message.mediaUrl}
                  alt={message.mediaName || 'Shared attachment'}
                  className="mb-2 max-h-60 w-full rounded-xl object-cover"
                />
              )}

              {message.kind === 'document' && (
                <div className="mb-1.5 flex items-center gap-2.5 rounded-xl bg-black/15 px-3 py-2">
                  <FileText className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{message.mediaName || message.text}</p>
                    <p className="text-[10px] opacity-80">{message.mediaSize || 'Encrypted Doc'}</p>
                  </div>
                </div>
              )}

              {message.kind === 'voice' && (
                <div className="flex items-center gap-2.5 py-0.5">
                  <button
                    type="button"
                    aria-label={playingVoice ? 'Pause voice note' : 'Play voice note'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlayingVoice((p) => !p);
                    }}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
                  >
                    {playingVoice ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <div className="flex items-center gap-0.5">
                    {[4, 8, 12, 7, 14, 9, 5, 11, 13, 6, 8, 10].map((h, idx) => (
                      <span
                        key={idx}
                        className={`w-1 rounded-full ${playingVoice ? 'bg-[var(--nv-accent)]' : 'bg-current opacity-65'}`}
                        style={{ height: `${h + 4}px` }}
                      />
                    ))}
                  </div>
                  <bdi dir="ltr" className="text-xs font-mono-code opacity-90">
                    0:{String(message.durationSec ?? 12).padStart(2, '0')}
                  </bdi>
                </div>
              )}

              {message.kind !== 'voice' && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.text}</p>
              )}
            </>
          )}

          <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 text-[10px] opacity-85">
            {message.editedAt && <span>{t('chats.edited')}</span>}
            <bdi dir="ltr" className="tabular-nums">
              {formatShortTime(message.createdAt)}
            </bdi>
            {isMine && <MessageStatus state={message.deliveryState} onRetry={() => onRetry(message.id)} />}
          </div>
        </div>

        {message.reactions.length > 0 && (
          <div className="-mt-2 z-10 flex flex-wrap gap-1 px-2">
            {message.reactions.map((r, i) => (
              <button
                key={`${r.userId}-${i}`}
                type="button"
                onClick={() => onQuickReact(message.id, r.emoji)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-2 py-0.5 text-xs shadow-xs cursor-pointer"
              >
                <span>{r.emoji}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ActionSheet({
  message,
  isMine,
  onClose,
  onReact,
  onReply,
  onForward,
  onCopy,
  onEdit,
  onInfo,
  onDelete,
  onReport,
  onAskNova,
}: {
  message: Message | null;
  isMine: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onForward: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onInfo: () => void;
  onDelete: (forEveryone: boolean) => void;
  onReport: () => void;
  onAskNova: () => void;
}) {
  const { t } = useTranslation();
  if (!message) return null;

  const actions = [
    { icon: <Reply className="h-4 w-4" />, label: t('chats.actions.reply'), onClick: onReply },
    { icon: <Sparkles className="h-4 w-4 text-[var(--nv-tertiary)]" />, label: t('chats.askNova'), onClick: onAskNova },
    { icon: <Forward className="h-4 w-4" />, label: t('chats.actions.forward'), onClick: onForward },
    { icon: <Copy className="h-4 w-4" />, label: t('chats.actions.copy'), onClick: onCopy },
    ...(isMine && message.kind === 'text' && !message.deletedForAllAt
      ? [{ icon: <Edit3 className="h-4 w-4" />, label: t('chats.actions.edit'), onClick: onEdit }]
      : []),
    { icon: <Info className="h-4 w-4" />, label: t('chats.actions.info'), onClick: onInfo },
    {
      icon: <Trash2 className="h-4 w-4 text-[var(--nv-danger)]" />,
      label: isMine ? 'Delete for Everyone' : t('chats.actions.delete'),
      onClick: () => onDelete(isMine),
      danger: true,
    },
    ...(!isMine
      ? [
          {
            icon: <Flag className="h-4 w-4 text-[var(--nv-danger)]" />,
            label: t('chats.actions.report'),
            onClick: onReport,
            danger: true,
          },
        ]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex justify-center">
          <ReactionBar onSelect={onReact} />
        </div>
        <div className="mb-3 rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs text-[var(--nv-on-surface-variant)] line-clamp-2">
          {message.text}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              className={`flex min-h-[48px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors cursor-pointer ${
                act.danger
                  ? 'text-[var(--nv-danger)] hover:bg-red-500/10'
                  : 'text-[var(--nv-on-surface)] hover:bg-[var(--nv-surface-container)]'
              }`}
            >
              {act.icon}
              <span className="truncate">{act.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AttachmentMenu({
  open,
  onPick,
  onClose,
}: {
  open: boolean;
  onPick: (kind: 'image' | 'document' | 'voice' | 'simulate_fail') => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const items = [
    { id: 'image' as const, label: 'Photo / Media', icon: <ImageIcon className="h-5 w-5 text-blue-500" /> },
    { id: 'document' as const, label: 'Encrypted Document', icon: <FileText className="h-5 w-5 text-emerald-500" /> },
    { id: 'voice' as const, label: 'Voice Sample (0:12)', icon: <Mic className="h-5 w-5 text-amber-500" /> },
    { id: 'simulate_fail' as const, label: 'Simulate Failed Send', icon: <AlertCircle className="h-5 w-5 text-red-500" /> },
  ];
  return (
    <div className="absolute bottom-20 start-3 z-30 w-64 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-2 shadow-xl">
      <div className="mb-1 flex items-center justify-between px-2 py-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
          Attach Encrypted File
        </span>
        <button type="button" onClick={onClose} className="text-xs text-[var(--nv-outline)] cursor-pointer">
          Close
        </button>
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onPick(item.id);
            onClose();
          }}
          className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[var(--nv-on-surface)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Composer({
  value,
  onChange,
  onSend,
  onAttach,
  onVoiceRecord,
  replyingTo,
  editingMessage,
  onCancelContext,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onAttach: (kind: 'image' | 'document' | 'voice' | 'simulate_fail') => void;
  onVoiceRecord: () => void;
  replyingTo?: Message | null;
  editingMessage?: Message | null;
  onCancelContext: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [attachOpen, setAttachOpen] = useState(false);
  const [recording, setRecording] = useState(false);

  return (
    <div className="relative border-t border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-2.5 sm:px-4">
      <AttachmentMenu open={attachOpen} onPick={onAttach} onClose={() => setAttachOpen(false)} />

      {(replyingTo || editingMessage) && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border-s-4 border-[var(--nv-primary)] bg-[var(--nv-surface-low)] px-3 py-2 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-[var(--nv-primary)]">
              {editingMessage ? t('chats.editingMessage') : `${t('chats.replyingTo')} ${replyingTo?.senderName}`}
            </p>
            <p className="truncate text-[var(--nv-on-surface-variant)]">
              {(editingMessage || replyingTo)?.text}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelContext}
            aria-label="Cancel reply or edit"
            className="min-h-[36px] min-w-[36px] rounded-lg text-xs font-semibold text-[var(--nv-outline)] hover:text-[var(--nv-on-surface)] cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() && !disabled) onSend();
        }}
        className="flex items-center gap-1.5"
      >
        <IconButton label="Attach file" onClick={() => setAttachOpen((p) => !p)}>
          <Paperclip className="h-5 w-5" />
        </IconButton>

        <input
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={disabled ? 'Only group admins can send messages' : t('chats.typeMessage')}
          aria-label={t('chats.typeMessage')}
          className="min-h-[48px] flex-1 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-4 text-sm text-[var(--nv-on-surface)] placeholder:text-[var(--nv-outline)] focus:border-[var(--nv-primary)] focus:outline-none disabled:opacity-60"
        />

        {value.trim() ? (
          <button
            type="submit"
            disabled={disabled}
            aria-label={t('chats.send')}
            className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl bg-[var(--nv-primary-container)] text-[var(--nv-on-primary-container)] shadow-sm hover:opacity-95 cursor-pointer"
          >
            <Send className="h-5 w-5 rtl:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled}
            aria-label={recording ? 'Stop and send voice note' : 'Record voice note'}
            onClick={() => {
              if (recording) {
                setRecording(false);
                onVoiceRecord();
              } else {
                setRecording(true);
              }
            }}
            className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl transition-colors cursor-pointer ${
              recording
                ? 'bg-[var(--nv-danger)] text-white animate-pulse'
                : 'bg-[var(--nv-surface-container)] text-[var(--nv-primary)] hover:bg-[var(--nv-surface-high)]'
            }`}
          >
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
          </button>
        )}
      </form>
    </div>
  );
}

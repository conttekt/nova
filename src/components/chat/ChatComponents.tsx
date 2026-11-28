import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Flag,
  Forward,
  Image as ImageIcon,
  Info,
  Link2,
  MapPin,
  Mic,
  Pause,
  Phone,
  Pin,
  Play,
  Reply,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  Video,
  VolumeX,
} from 'lucide-react';
import { Avatar, IconButton } from '@/src/components/common/CoreUI';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { extractUrls, sanitizeFileName, type MediaCategory } from '@/src/lib/media/mediaUtils';
import type { Conversation, Message, MessageDeliveryState, Profile } from '@/src/types/nova';
import { useTranslation } from 'react-i18next';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { VoiceRecorderBar } from './MediaAndVoiceModals';

export function formatShortTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderMessageTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[a-z0-9_]{3,30})/gi);
  return parts.map((part, i) =>
    /^@[a-z0-9_]{3,30}$/i.test(part) ? (
      <span key={i} className="font-bold underline decoration-dotted underline-offset-2">
        {part}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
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
        onClick={(e) => {
          e.stopPropagation();
          onRetry?.();
        }}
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
  avatarUrl,
  active,
  online,
  onClick,
}: {
  conversation: Conversation;
  avatarUrl?: string;
  active?: boolean;
  online?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const isMuted = Boolean(
    conversation.mutedUntil && new Date(conversation.mutedUntil).getTime() > Date.now()
  );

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
        imageUrl={avatarUrl}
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
            {isMuted && (
              <VolumeX className="h-3.5 w-3.5 text-[var(--nv-outline)]" aria-label={t('chats.mutedBadge')} />
            )}
            {conversation.pinned && (
              <Pin className="h-3.5 w-3.5 text-[var(--nv-outline)]" aria-label={t('chats.pinned')} />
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
  avatarUrl,
  online,
  isGroup,
  muted,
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
  avatarUrl?: string;
  online?: boolean;
  isGroup?: boolean;
  muted?: boolean;
  onBack?: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onSearch: () => void;
  onAskNova: () => void;
  onInfo: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-20 flex min-h-[64px] items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)]/95 px-2 sm:px-4 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-2">
        {onBack && (
          <IconButton label={t('chats.backToChats')} onClick={onBack} className="lg:hidden">
            <Reply className="h-5 w-5 rtl:-scale-x-100" />
          </IconButton>
        )}
        <button
          type="button"
          onClick={onInfo}
          className="flex min-h-[48px] min-w-0 items-center gap-2.5 rounded-xl px-1.5 text-start hover:bg-[var(--nv-surface-low)] cursor-pointer"
        >
          <Avatar
            name={title}
            color={avatarColor}
            imageUrl={avatarUrl}
            online={online}
            isGroup={isGroup}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-bold text-[var(--nv-on-surface)]">{title}</h2>
              {muted && (
                <VolumeX
                  className="h-3.5 w-3.5 shrink-0 text-[var(--nv-on-surface-variant)]"
                  aria-label={t('chats.mutedBadge')}
                />
              )}
            </div>
            <p className="truncate text-[11px] font-medium text-[var(--nv-on-surface-variant)]">
              {subtitle}
            </p>
          </div>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <IconButton label={t('chats.askNova')} onClick={onAskNova}>
          <Sparkles className="h-5 w-5 text-[var(--nv-tertiary)]" />
        </IconButton>
        <IconButton label={t('nav.search')} onClick={onSearch}>
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </IconButton>
        <IconButton label={t('calls.voiceCall')} onClick={onVoiceCall}>
          <Phone className="h-5 w-5" />
        </IconButton>
        <IconButton label={t('calls.videoCall')} onClick={onVideoCall}>
          <Video className="h-5 w-5" />
        </IconButton>
      </div>
    </header>
  );
}

export function ReactionBar({ onSelect }: { onSelect: (emoji: string) => void }) {
  const { t } = useTranslation();
  const emojis = ['❤️', '👍', '😂', '🔥', '👏', '😮'];
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-1 shadow-lg">
      {emojis.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={t('chats.reactWith', { emoji })}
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
  highlighted,
  onToggleSelectForAi,
  onOpenActions,
  onRetry,
  onCancelUpload,
  onQuickReact,
  onOpenMedia,
  onOpenContactCard,
}: {
  message: Message;
  isMine: boolean;
  showSenderName: boolean;
  selectedForAi?: boolean;
  highlighted?: boolean;
  onToggleSelectForAi?: () => void;
  onOpenActions: (msg: Message) => void;
  onRetry: (id: string) => void;
  onCancelUpload?: (id: string) => void;
  onQuickReact: (id: string, emoji: string) => void;
  onOpenMedia?: (msg: Message) => void;
  onOpenContactCard?: (contact: NonNullable<Message['contactCard']>) => void;
}) {
  const { t } = useTranslation();
  const [playingVoice, setPlayingVoice] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resolvedMediaUrl = useResolvedMediaUrl(message.mediaId, message.mediaUrl);

  if (message.kind === 'system') {
    return (
      <div className="my-2 flex justify-center">
        <span className="rounded-xl bg-[var(--nv-surface-container)] px-3 py-1.5 text-center text-xs font-medium text-[var(--nv-on-surface-variant)]">
          {message.text}
        </span>
      </div>
    );
  }

  const urls = !message.deletedForAllAt ? extractUrls(message.text) : [];
  const isUploading = typeof message.uploadProgress === 'number' && message.uploadProgress < 100;

  const toggleVoicePlayback = (e: React.MouseEvent) => {
    e.stopPropagation();
    setAudioError(null);
    if (!resolvedMediaUrl || !audioRef.current) {
      setAudioError(t('chats.voiceUnavailable'));
      setPlayingVoice(false);
      return;
    }
    if (playingVoice) {
      audioRef.current.pause();
      setPlayingVoice(false);
    } else {
      audioRef.current.playbackRate = playbackRate;
      void audioRef.current.play().catch(() => {
        setPlayingVoice(false);
        setAudioError(t('chats.voiceCodecError'));
      });
      setPlayingVoice(true);
    }
  };

  const cycleRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  return (
    <div
      id={`msg-${message.id}`}
      className={`group flex w-full items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
    >
      {onToggleSelectForAi && (
        <button
          type="button"
          aria-label={selectedForAi ? t('chats.deselectForAi') : t('chats.selectForAi')}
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
          } ${selectedForAi || highlighted ? 'ring-2 ring-[var(--nv-accent)]' : ''}`}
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
              {message.kind === 'image' && resolvedMediaUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMedia?.(message);
                  }}
                  aria-label={message.mediaName || t('chats.photoMedia')}
                  className="mb-2 block w-full overflow-hidden rounded-xl cursor-zoom-in"
                >
                  <img
                    src={resolvedMediaUrl}
                    alt={message.mediaName || t('chats.sharedAttachment')}
                    className="max-h-60 w-full rounded-xl object-cover"
                  />
                </button>
              )}

              {message.kind === 'video' && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMedia?.(message);
                  }}
                  className="relative mb-2 overflow-hidden rounded-xl bg-black/40 cursor-pointer"
                >
                  {resolvedMediaUrl ? (
                    <video
                      src={resolvedMediaUrl}
                      poster={message.thumbnailUrl}
                      controls
                      onClick={(e) => e.stopPropagation()}
                      className="max-h-60 w-full rounded-xl"
                    />
                  ) : (
                    <div className="flex h-40 w-56 items-center justify-center">
                      <Play className="h-10 w-10 text-white" />
                    </div>
                  )}
                  {message.durationSec && (
                    <span className="pointer-events-none absolute top-2 end-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white">
                      <bdi dir="ltr">
                        {Math.floor(message.durationSec / 60)}:
                        {String(message.durationSec % 60).padStart(2, '0')}
                      </bdi>
                    </span>
                  )}
                </div>
              )}

              {message.kind === 'document' && (
                <div className="mb-1.5 flex items-center justify-between gap-2.5 rounded-xl bg-black/15 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-5 w-5 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{sanitizeFileName(message.mediaName || message.text)}</p>
                      <p className="text-[10px] opacity-80">
                        {message.mediaSize ||
                          (FEATURE_FLAGS.ENABLE_REAL_E2EE
                            ? t('chats.encryptedDocLabel')
                            : t('chats.docLabel'))}
                      </p>
                    </div>
                  </div>
                  {resolvedMediaUrl && (
                    <a
                      href={resolvedMediaUrl}
                      download={sanitizeFileName(message.mediaName || 'document')}
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={t('chats.downloadDoc')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  )}
                </div>
              )}

              {message.kind === 'voice' && (
                <div className="space-y-1 py-0.5">
                  <div className="flex items-center gap-2">
                    {resolvedMediaUrl && (
                      <audio
                        ref={audioRef}
                        src={resolvedMediaUrl}
                        onEnded={() => setPlayingVoice(false)}
                        onError={() => {
                          setPlayingVoice(false);
                          setAudioError(t('chats.voiceCodecError'));
                        }}
                        className="hidden"
                      />
                    )}
                    <button
                      type="button"
                      aria-label={playingVoice ? t('chats.pauseVoice') : t('chats.playVoice')}
                      onClick={toggleVoicePlayback}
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
                    <button
                      type="button"
                      onClick={cycleRate}
                      aria-label={t('chats.playbackSpeed')}
                      className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/25 cursor-pointer"
                    >
                      {playbackRate}x
                    </button>
                  </div>
                  {audioError && (
                    <p className="text-[10px] font-semibold text-amber-200">{audioError}</p>
                  )}
                </div>
              )}

              {message.kind === 'location' && message.location && (
                <div className="mb-1.5 rounded-xl bg-black/15 p-2.5 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>{message.location.label}</span>
                  </div>
                  <bdi dir="ltr" className="block font-mono-code text-[11px] opacity-80">
                    {message.location.lat}, {message.location.lng}
                  </bdi>
                </div>
              )}

              {message.kind === 'contact' && message.contactCard && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenContactCard?.(message.contactCard!);
                  }}
                  className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl bg-black/15 px-3 py-2 text-start hover:bg-black/25 cursor-pointer"
                >
                  <UserCheck className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{message.contactCard.displayName}</p>
                    {message.contactCard.username && (
                      <bdi dir="ltr" className="text-[11px] font-mono-code opacity-80">
                        @{message.contactCard.username}
                      </bdi>
                    )}
                  </div>
                </button>
              )}

              {isUploading && (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    <span>{t('chats.uploadingProgress', { pct: message.uploadProgress })}</span>
                    {onCancelUpload && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCancelUpload(message.id);
                        }}
                        className="underline cursor-pointer"
                      >
                        {t('app.cancel')}
                      </button>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/20">
                    <div
                      className="h-full rounded-full bg-[var(--nv-accent)] transition-all"
                      style={{ width: `${message.uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {message.kind !== 'voice' && message.kind !== 'location' && message.kind !== 'contact' && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {renderMessageTextWithMentions(message.text)}
                </p>
              )}

              {urls.length > 0 && (
                <a
                  href={urls[0]}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-black/15 px-2.5 py-2 text-xs hover:bg-black/25"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Link2 className="h-3.5 w-3.5 shrink-0" />
                    <bdi dir="ltr" className="truncate font-mono-code text-[11px]">
                      {urls[0].replace(/^https?:\/\//i, '')}
                    </bdi>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
                </a>
              )}
            </>
          )}

          <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 text-[10px] opacity-85">
            {message.isStarred && (
              <Star className="h-3 w-3 fill-current text-[var(--nv-accent)]" aria-label={t('chats.starred')} />
            )}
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
  isPinnedMessage,
  onClose,
  onReact,
  onReply,
  onForward,
  onCopy,
  onEdit,
  onInfo,
  onStar,
  onPinMessage,
  onDelete,
  onReport,
  onAskNova,
}: {
  message: Message | null;
  isMine: boolean;
  isPinnedMessage?: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onForward: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onInfo: () => void;
  onStar: () => void;
  onPinMessage: () => void;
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
    {
      icon: <Star className={`h-4 w-4 ${message.isStarred ? 'fill-current text-[var(--nv-tertiary)]' : ''}`} />,
      label: message.isStarred ? t('chats.unstar') : t('chats.star'),
      onClick: onStar,
    },
    {
      icon: <Pin className="h-4 w-4" />,
      label: isPinnedMessage ? t('chats.unpinMessage') : t('chats.pinMessage'),
      onClick: onPinMessage,
    },
    ...(isMine && message.kind === 'text' && !message.deletedForAllAt
      ? [{ icon: <Edit3 className="h-4 w-4" />, label: t('chats.actions.edit'), onClick: onEdit }]
      : []),
    { icon: <Info className="h-4 w-4" />, label: t('chats.actions.info'), onClick: onInfo },
    {
      icon: <Trash2 className="h-4 w-4 text-[var(--nv-danger)]" />,
      label: t('chats.deleteForMe'),
      onClick: () => onDelete(false),
      danger: true,
    },
    ...(isMine && !message.deletedForAllAt
      ? [
          {
            icon: <Trash2 className="h-4 w-4 text-[var(--nv-danger)]" />,
            label: t('chats.deleteForEveryone'),
            onClick: () => onDelete(true),
            danger: true,
          },
        ]
      : []),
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

export type AttachmentActionKind =
  | 'photo'
  | 'video'
  | 'camera'
  | 'document'
  | 'voice'
  | 'location'
  | 'contact'
  | 'simulate_fail';

export function AttachmentMenu({
  open,
  onPick,
  onClose,
}: {
  open: boolean;
  onPick: (kind: AttachmentActionKind) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (!open) return null;
  const items: Array<{ id: AttachmentActionKind; label: string; icon: React.ReactNode }> = [
    { id: 'photo', label: t('chats.photoMedia'), icon: <ImageIcon className="h-5 w-5 text-blue-500" /> },
    { id: 'video', label: t('chats.videoMedia'), icon: <Video className="h-5 w-5 text-indigo-500" /> },
    { id: 'camera', label: t('chats.cameraItem'), icon: <Camera className="h-5 w-5 text-sky-500" /> },
    {
      id: 'document',
      label: FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('chats.encryptedDocItem') : t('chats.documentItem'),
      icon: <FileText className="h-5 w-5 text-emerald-500" />,
    },
    { id: 'voice', label: t('chats.recordVoice'), icon: <Mic className="h-5 w-5 text-amber-500" /> },
    { id: 'location', label: t('chats.locationItem'), icon: <MapPin className="h-5 w-5 text-rose-500" /> },
    { id: 'contact', label: t('chats.contactItem'), icon: <UserCheck className="h-5 w-5 text-teal-500" /> },
    ...(FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS
      ? [
          {
            id: 'simulate_fail' as const,
            label: t('chats.simulateFail'),
            icon: <AlertCircle className="h-5 w-5 text-red-500" />,
          },
        ]
      : []),
  ];

  return (
    <div className="absolute bottom-20 start-3 z-30 w-72 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-2 shadow-xl">
      <div className="mb-1 flex items-center justify-between px-2 py-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
          {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('chats.attachHeader') : t('chats.attachDemoHeader')}
        </span>
        <button type="button" onClick={onClose} className="text-xs text-[var(--nv-outline)] cursor-pointer">
          {t('app.close')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onPick(item.id);
              onClose();
            }}
            className="flex min-h-[48px] items-center gap-2.5 rounded-xl px-2.5 text-xs font-semibold text-[var(--nv-on-surface)] hover:bg-[var(--nv-surface-container)] cursor-pointer text-start"
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>
      {!FEATURE_FLAGS.ENABLE_REAL_E2EE && (
        <p className="mt-1.5 rounded-xl bg-[var(--nv-surface-low)] px-2.5 py-2 text-[10px] leading-snug text-[var(--nv-on-surface-variant)]">
          {t('chats.mediaDemoEncryptionNote')}
        </p>
      )}
    </div>
  );
}

const QUICK_EMOJIS = [
  '😀', '😂', '😍', '🔥', '👏', '👍', '❤️', '🙏',
  '🎉', '🔐', '✨', '🤝', '😮', '😢', '🙌', '🚀',
];

export function Composer({
  value,
  onChange,
  onSend,
  onFileSelected,
  onOpenLocation,
  onOpenContact,
  onSimulateFail,
  onSendVoiceBlob,
  mentionCandidates = [],
  replyingTo,
  editingMessage,
  onCancelContext,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onFileSelected: (file: File, preferredCategory: Exclude<MediaCategory, 'avatar'>) => void;
  onOpenLocation: () => void;
  onOpenContact: () => void;
  onSimulateFail: () => void;
  onSendVoiceBlob: (blob: Blob, durationSec: number) => void;
  mentionCandidates?: Profile[];
  replyingTo?: Message | null;
  editingMessage?: Message | null;
  onCancelContext: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recording, setRecording] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const mentionMatch = value.match(/(?:^|\s)@([a-z0-9_]*)$/i);
  const filteredMentions =
    mentionMatch && mentionCandidates.length > 0
      ? mentionCandidates
          .filter((p) => p.username.toLowerCase().includes(mentionMatch[1].toLowerCase()))
          .slice(0, 4)
      : [];

  const handleAttachmentAction = (kind: AttachmentActionKind) => {
    if (kind === 'photo') photoInputRef.current?.click();
    else if (kind === 'video') videoInputRef.current?.click();
    else if (kind === 'camera') cameraInputRef.current?.click();
    else if (kind === 'document') docInputRef.current?.click();
    else if (kind === 'voice') setRecording(true);
    else if (kind === 'location') onOpenLocation();
    else if (kind === 'contact') onOpenContact();
    else if (kind === 'simulate_fail') onSimulateFail();
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    cat: Exclude<MediaCategory, 'avatar'>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFileSelected(file, cat);
  };

  return (
    <div className="relative border-t border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-2.5 sm:px-4">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleInputChange(e, 'image')}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => handleInputChange(e, 'video')}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleInputChange(e, 'image')}
      />
      <input
        ref={docInputRef}
        type="file"
        accept="*/*"
        className="hidden"
        onChange={(e) => handleInputChange(e, 'document')}
      />

      <AttachmentMenu open={attachOpen} onPick={handleAttachmentAction} onClose={() => setAttachOpen(false)} />

      {emojiOpen && (
        <div className="absolute bottom-20 end-4 z-30 grid w-64 grid-cols-8 gap-1 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-2 shadow-xl">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                onChange(`${value}${em}`);
                setEmojiOpen(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-[var(--nv-surface-container)] cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {filteredMentions.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-2">
          {filteredMentions.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                const replaced = value.replace(/@[a-z0-9_]*$/i, `@${m.username} `);
                onChange(replaced);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--nv-surface-lowest)] px-2.5 text-xs font-semibold hover:bg-[var(--nv-surface-container)] cursor-pointer"
            >
              <span>{m.displayName}</span>
              <bdi dir="ltr" className="font-mono-code text-[var(--nv-primary)]">@{m.username}</bdi>
            </button>
          ))}
        </div>
      )}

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
            aria-label={t('chats.cancelContext')}
            className="min-h-[36px] min-w-[36px] rounded-lg text-xs font-semibold text-[var(--nv-outline)] hover:text-[var(--nv-on-surface)] cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {recording ? (
        <VoiceRecorderBar
          onCancel={() => setRecording(false)}
          onSend={(blob, dur) => {
            setRecording(false);
            onSendVoiceBlob(blob, dur);
          }}
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim() && !disabled) onSend();
          }}
          className="flex items-center gap-1.5"
        >
          <IconButton
            label={t('chats.attachFile')}
            disabled={disabled}
            onClick={() => {
              setEmojiOpen(false);
              setAttachOpen((p) => !p);
            }}
          >
            <PaperclipPlaceholder />
          </IconButton>

          <IconButton
            label={t('chats.emojiPicker')}
            disabled={disabled}
            onClick={() => {
              setAttachOpen(false);
              setEmojiOpen((p) => !p);
            }}
          >
            <Smile className="h-5 w-5" />
          </IconButton>

          <input
            type="text"
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items ?? []);
              const fileItem = items.find((it) => it.kind === 'file');
              const pastedFile = fileItem?.getAsFile();
              if (pastedFile) {
                e.preventDefault();
                onFileSelected(
                  pastedFile,
                  pastedFile.type.startsWith('image/')
                    ? 'image'
                    : pastedFile.type.startsWith('video/')
                    ? 'video'
                    : 'document'
                );
              }
            }}
            placeholder={disabled ? t('chats.adminsOnlyPlaceholder') : t('chats.typeMessage')}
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
              aria-label={t('chats.recordVoice')}
              onClick={() => setRecording(true)}
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)] hover:bg-[var(--nv-surface-high)] transition-colors cursor-pointer"
            >
              <Mic className="h-5 w-5" />
            </button>
          )}
        </form>
      )}
    </div>
  );
}

function PaperclipPlaceholder() {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

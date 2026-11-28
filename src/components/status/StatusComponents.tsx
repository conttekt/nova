import React from 'react';
import { Avatar } from '@/src/components/common/CoreUI';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { Eye, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { StatusItem } from '@/src/types/nova';

function isVideoMediaUrl(mediaUrl?: string, kind?: string): boolean {
  if (!mediaUrl) return false;
  return kind === 'video' && !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(mediaUrl);
}

export function StatusRing({
  name,
  avatarColor,
  avatarUrl,
  unread,
  muted,
  size = 'md',
}: {
  name: string;
  avatarColor: string;
  avatarUrl?: string;
  unread: boolean;
  muted?: boolean;
  size?: 'md' | 'lg';
}) {
  return (
    <div
      className={`rounded-full p-[2.5px] ${
        muted
          ? 'ring-2 ring-[var(--nv-outline-variant)] opacity-70'
          : unread
          ? 'bg-gradient-to-tr from-[var(--nv-primary-container)] to-[var(--nv-accent)]'
          : 'ring-2 ring-[var(--nv-outline-variant)]'
      }`}
    >
      <div className="rounded-full bg-[var(--nv-surface-lowest)] p-0.5">
        <Avatar name={name} color={avatarColor} imageUrl={avatarUrl} size={size} />
      </div>
    </div>
  );
}

export function StatusCard({
  status,
  avatarUrl,
  onClick,
}: {
  status: StatusItem;
  avatarUrl?: string;
  onClick: () => void;
}) {
  const resolvedMediaUrl = useResolvedMediaUrl(undefined, status.mediaUrl);
  const showVideo = isVideoMediaUrl(resolvedMediaUrl, status.kind);
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex h-44 w-32 shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[var(--nv-outline-variant)]/60 p-2.5 text-start shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
      style={{ backgroundColor: status.bgColor || '#131B2E' }}
    >
      {resolvedMediaUrl && (
        showVideo ? (
          <video
            src={resolvedMediaUrl}
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <img
            src={resolvedMediaUrl}
            alt={status.caption || status.userName}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

      <div className="relative z-10 flex items-center justify-between">
        <StatusRing
          name={status.userName}
          avatarColor={status.userAvatarColor}
          avatarUrl={avatarUrl}
          unread={!status.viewedByMe}
          muted={status.muted}
          size="md"
        />
      </div>

      <div className="relative z-10">
        <p className="truncate text-xs font-bold text-white">{status.userName}</p>
        <p className="text-[10px] text-slate-200">
          <bdi dir="ltr">
            {new Date(status.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </bdi>
        </p>
      </div>
    </button>
  );
}

export function ProgressBars({
  total,
  currentIndex,
  progressPct,
}: {
  total: number;
  currentIndex: number;
  progressPct: number;
}) {
  return (
    <div className="flex w-full gap-1.5" dir="ltr">
      {Array.from({ length: total }).map((_, idx) => {
        const width =
          idx < currentIndex ? 100 : idx === currentIndex ? progressPct : 0;
        return (
          <div key={idx} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
            <div
              className="h-full rounded-full bg-white transition-all duration-100"
              style={{ width: `${width}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function StoryViewer({
  stories,
  currentIndex,
  progressPct,
  resolveAvatarUrl,
  onPrev,
  onNext,
  onClose,
  onReact,
  onReply,
  onOpenViewers,
  isMine,
}: {
  stories: StatusItem[];
  currentIndex: number;
  progressPct: number;
  resolveAvatarUrl?: (userId: string) => string | undefined;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: (text: string) => void;
  onOpenViewers: (id: string) => void;
  isMine: boolean;
}) {
  const { t } = useTranslation();
  const [replyText, setReplyText] = React.useState('');
  const current = stories[currentIndex];
  const resolvedMediaUrl = useResolvedMediaUrl(undefined, current?.mediaUrl);
  if (!current) return null;
  const showVideo = isVideoMediaUrl(resolvedMediaUrl, current.kind);
  const currentAvatarUrl = resolveAvatarUrl?.(current.userId);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950 text-white">
      {resolvedMediaUrl && (
        showVideo ? (
          <video
            src={resolvedMediaUrl}
            controls
            autoPlay
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-contain bg-black"
          />
        ) : (
          <img
            src={resolvedMediaUrl}
            alt={current.caption || current.userName}
            className="absolute inset-0 h-full w-full object-cover opacity-85"
          />
        )
      )}
      {!resolvedMediaUrl && (
        <div
          className="absolute inset-0"
          style={{ backgroundColor: current.bgColor || '#1E40AF' }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/85" />

      {/* Top HUD */}
      <div className="relative z-10 mx-auto w-full max-w-xl p-4">
        <ProgressBars total={stories.length} currentIndex={currentIndex} progressPct={progressPct} />
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Avatar name={current.userName} color={current.userAvatarColor} imageUrl={currentAvatarUrl} size="sm" />
            <div>
              <p className="text-sm font-bold text-white">{current.userName}</p>
              <p className="text-xs text-slate-300">
                <bdi dir="ltr">
                  {new Date(current.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </bdi>{' '}
                • {t('status.ephemeral24h')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isMine && (
              <button
                type="button"
                onClick={() => onOpenViewers(current.id)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold hover:bg-white/25 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                <span>{current.views.length}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('status.closeViewer')}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-lg font-bold hover:bg-white/25 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      {/* Tap zones + Story body */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-6">
        <button
          type="button"
          aria-label={t('status.prevStatus')}
          onClick={onPrev}
          className="absolute inset-y-0 start-0 w-1/3 cursor-pointer"
        />
        <button
          type="button"
          aria-label={t('status.nextStatus')}
          onClick={onNext}
          className="absolute inset-y-0 end-0 w-1/3 cursor-pointer"
        />
        {current.text && !current.mediaUrl && (
          <p className="max-w-lg text-center text-2xl font-bold leading-relaxed drop-shadow-md">
            {current.text}
          </p>
        )}
      </div>

      {/* Bottom caption & reactions */}
      <div className="relative z-10 mx-auto w-full max-w-xl space-y-3 p-4 pb-safe">
        {current.caption && (
          <div className="rounded-2xl bg-black/55 px-4 py-2.5 text-center text-sm backdrop-blur-md">
            {current.caption}
          </div>
        )}
        <div className="flex justify-center gap-2">
          {['❤️', '🔥', '👏', '🎉', '😂'].map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => onReact(em)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-xl hover:bg-white/25 cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!replyText.trim()) return;
            onReply(replyText.trim());
            setReplyText('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={t('status.replyPrivately', { name: current.userName })}
            className="min-h-[48px] flex-1 rounded-xl border border-white/20 bg-white/10 px-4 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[var(--nv-accent)]"
          />
          <button
            type="submit"
            className="min-h-[48px] rounded-xl bg-[var(--nv-primary-container)] px-4 text-sm font-semibold text-white cursor-pointer"
          >
            {t('chats.send')}
          </button>
        </form>
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-300">
          <Lock className="h-3 w-3" />{' '}
          {FEATURE_FLAGS.ENABLE_REAL_E2EE
            ? t('status.e2eeReplyNotice')
            : t('status.demoReplyNotice')}
        </p>
      </div>
    </div>
  );
}

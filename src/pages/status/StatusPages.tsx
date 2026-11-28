import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Camera,
  CheckCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  PenLine,
  Shield,
  Trash2,
  Upload,
  VolumeX,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Avatar,
  Button,
  EncryptionBanner,
  IconButton,
  PageTopBar,
  SearchField,
} from '@/src/components/common/CoreUI';
import { EmptyState, OfflineBanner } from '@/src/components/common/StatesAndModals';
import {
  StatusCard,
  StatusRing,
  StoryViewer,
} from '@/src/components/status/StatusComponents';
import { statusCitySunsetImg, statusWorkspaceStudioImg } from '@/src/assets/images';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { formatBytes, validateMediaFileWithBytes } from '@/src/lib/media/mediaUtils';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { useAppStore } from '@/src/store/useAppStore';

export function StatusUpdatesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const statuses = novaService.getActiveStatuses();

  const resolveStatusAvatar = (userId: string) => {
    if (userId === db.me.id) return db.me.avatarUrl;
    const prof = db.profiles.find((p) => p.id === userId);
    return novaService.resolveVisibleAvatarUrl(prof);
  };

  const myStatuses = statuses.filter((s) => s.userId === db.me.id);
  const recent = statuses.filter((s) => s.userId !== db.me.id && !s.muted && !s.viewedByMe);
  const viewed = statuses.filter((s) => s.userId !== db.me.id && !s.muted && s.viewedByMe);
  const mutedCount = statuses.filter((s) => s.muted).length;

  return (
    <AppShell>
      <OfflineBanner />
      <PageTopBar
        title={t('status.title')}
        subtitle={t('status.subtitle24h')}
        rightSlot={
          <div className="flex items-center gap-1">
            <IconButton label={t('status.privacySettings')} onClick={() => navigate('/status/privacy')}>
              <Shield className="h-5 w-5" />
            </IconButton>
            <IconButton label={t('status.createStatus')} onClick={() => navigate('/status/create')}>
              <Camera className="h-5 w-5 text-[var(--nv-primary)]" />
            </IconButton>
          </div>
        }
      />

      <main className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-12">
        {/* Left Feed Column */}
        <div className="lg:col-span-7 space-y-5">
          <EncryptionBanner compact />

          {/* My Status */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 shadow-xs">
            <button
              type="button"
              onClick={() =>
                myStatuses.length > 0
                  ? navigate(`/status/view/${db.me.id}`)
                  : navigate('/status/create')
              }
              className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
            >
              <StatusRing
                name={db.me.displayName}
                avatarColor={db.me.avatarColor}
                avatarUrl={db.me.avatarUrl}
                unread={myStatuses.length > 0}
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--nv-on-surface)]">{t('status.myStatus')}</p>
                <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">
                  {myStatuses.length > 0
                    ? t('status.activeUpdatesTap', { count: myStatuses.length })
                    : t('status.tapToAdd')}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-1">
              {myStatuses.length > 0 && (
                <IconButton
                  label={t('status.viewersTitle')}
                  onClick={() => navigate(`/status/viewers/${myStatuses[0].id}`)}
                >
                  <Eye className="h-5 w-5" />
                </IconButton>
              )}
              <IconButton label={t('status.createStatus')} onClick={() => navigate('/status/create')}>
                <PenLine className="h-5 w-5 text-[var(--nv-primary)]" />
              </IconButton>
            </div>
          </div>

          {/* Horizontal LIVE STORIES */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-primary)]">
                {t('status.liveStories')}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/status/muted')}
                className="text-xs font-semibold text-[var(--nv-on-surface-variant)] hover:underline cursor-pointer"
              >
                {t('status.mutedCount', { count: mutedCount })}
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {statuses
                .filter((s) => !s.muted)
                .map((st) => (
                  <StatusCard
                    key={st.id}
                    status={st}
                    avatarUrl={resolveStatusAvatar(st.userId)}
                    onClick={() => navigate(`/status/view/${st.userId}`)}
                  />
                ))}
            </div>
          </div>

          {/* Recent Updates */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
                {t('status.recentUpdates')} ({recent.length})
              </h2>
              <span className="text-[11px] text-[var(--nv-on-surface-variant)]">
                {t('status.expiresIn24h')}
              </span>
            </div>
            {recent.length === 0 ? (
              <p className="rounded-2xl bg-[var(--nv-surface-low)] p-4 text-xs text-[var(--nv-on-surface-variant)]">
                {t('status.allRecentViewed')}
              </p>
            ) : (
              recent.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-3"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/status/view/${st.userId}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
                  >
                    <StatusRing
                      name={st.userName}
                      avatarColor={st.userAvatarColor}
                      avatarUrl={resolveStatusAvatar(st.userId)}
                      unread
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-[var(--nv-on-surface)]">
                          {st.userName}
                        </p>
                        {st.userRoleBadge && (
                          <span className="rounded-md bg-[var(--nv-surface-container)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--nv-primary)]">
                            {st.userRoleBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--nv-on-surface-variant)]">
                        <bdi dir="ltr">
                          {new Date(st.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </bdi>{' '}
                        • {st.caption || st.text}
                      </p>
                    </div>
                  </button>
                  <IconButton
                    label={st.userName}
                    onClick={() => novaService.toggleMuteStatusUser(st.userId)}
                  >
                    <VolumeX className="h-4 w-4" />
                  </IconButton>
                </div>
              ))
            )}
          </div>

          {/* Viewed Updates */}
          {viewed.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
                {t('status.viewedUpdates')} ({viewed.length})
              </h2>
              {viewed.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => navigate(`/status/view/${st.userId}`)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-low)] p-3 text-start opacity-85 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <StatusRing
                      name={st.userName}
                      avatarColor={st.userAvatarColor}
                      avatarUrl={resolveStatusAvatar(st.userId)}
                      unread={false}
                    />
                    <div>
                      <p className="text-sm font-semibold">{st.userName}</p>
                      <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('status.viewed')}</p>
                    </div>
                  </div>
                  <CheckCheck className="h-4 w-4 text-[var(--nv-outline)]" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Desktop Right Stage */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-6 space-y-4">
            <h2 className="text-base font-bold">{t('status.broadcastTitle')}</h2>
            <p className="text-sm text-[var(--nv-on-surface-variant)]">
              {t('status.disappears24h')} {t('status.broadcastSubtitle')}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Button onClick={() => navigate('/status/create')}>
                <PenLine className="h-4 w-4" />
                <span>{t('status.createStatus')}</span>
              </Button>
              <Button variant="secondary" onClick={() => navigate('/status/privacy')}>
                <Shield className="h-4 w-4" />
                <span>{t('status.privacySettings')}</span>
              </Button>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] p-5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-[var(--nv-on-surface)]">
              <Clock className="h-4 w-4 text-[var(--nv-primary)]" />
              <span>{t('status.purgeTitle')}</span>
            </div>
            <p className="text-[var(--nv-on-surface-variant)] leading-relaxed">
              {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('status.purgeE2eeDesc') : t('status.purgeDemoDesc')}
            </p>
          </div>
        </aside>
      </main>
    </AppShell>
  );
}

export function CreateStatusPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);

  const [kind, setKind] = useState<'text' | 'photo' | 'video'>('text');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [bgColor, setBgColor] = useState('#1E40AF');
  const [audience, setAudience] = useState<'contacts' | 'selected' | 'hidden_from'>('contacts');
  const [selectedMedia, setSelectedMedia] = useState(statusCitySunsetImg);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [pickedObjectUrl, setPickedObjectUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const colors = ['#1E40AF', '#0F766E', '#4338CA', '#B45309', '#0B1326'];

  useEffect(() => {
    return () => {
      if (pickedObjectUrl) URL.revokeObjectURL(pickedObjectUrl);
    };
  }, [pickedObjectUrl]);

  const kindLabel = (k: 'text' | 'photo' | 'video') => {
    if (k === 'text') return t('status.kindText');
    if (k === 'photo') return t('status.kindPhoto');
    return t('status.kindVideo');
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    const cat = kind === 'video' ? 'video' : 'image';
    const val = await validateMediaFileWithBytes(file, cat);
    if (!val.ok) {
      const msg =
        val.errorCode === 'blocked_executable'
          ? t('chats.blockedExecutableError')
          : val.errorCode === 'empty_file'
          ? t('chats.emptyFileError')
          : val.errorCode === 'file_too_large'
          ? cat === 'video'
            ? t('chats.fileTooLargeVideo')
            : t('chats.fileTooLargeImage')
          : t('chats.unsupportedFileType');
      setFileError(msg);
      pushToast(msg, 'danger');
      return;
    }
    setFileError(null);
    if (pickedObjectUrl) URL.revokeObjectURL(pickedObjectUrl);
    const nextUrl = URL.createObjectURL(file);
    setPickedFile(file);
    setPickedObjectUrl(nextUrl);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await novaService.createStatusWithMedia({
        kind,
        text: kind === 'text' ? text.trim() || 'Hello from NOVA Status!' : undefined,
        caption: caption.trim() || (kind !== 'text' ? 'Shared via NOVA Status' : undefined),
        bgColor,
        mediaUrl: kind !== 'text' ? pickedObjectUrl || selectedMedia : undefined,
        file: kind !== 'text' ? pickedFile ?? undefined : undefined,
        audience,
      });
      if (!res.ok) {
        pushToast(t('chats.unsupportedFileType'), 'danger');
        return;
      }
      pushToast(t('status.publishedToast'), 'success');
      navigate('/status');
    } finally {
      setSubmitting(false);
    }
  };

  const activePreviewUrl = pickedObjectUrl || selectedMedia;
  const showingRealVideo = Boolean(pickedFile && kind === 'video' && pickedObjectUrl);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('status.createStatus')} onBack={() => navigate('/status')} />
      <main className="mx-auto max-w-2xl p-4">
        <form onSubmit={handlePublish} className="space-y-5">
          <div className="grid grid-cols-3 gap-2">
            {(['text', 'photo', 'video'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setPickedFile(null);
                  setFileError(null);
                  if (pickedObjectUrl) {
                    URL.revokeObjectURL(pickedObjectUrl);
                    setPickedObjectUrl(null);
                  }
                }}
                className={`min-h-[48px] rounded-xl border text-xs font-bold uppercase cursor-pointer ${
                  kind === k
                    ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)] text-[var(--nv-primary)]'
                    : 'border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)]'
                }`}
              >
                {kindLabel(k)}
              </button>
            ))}
          </div>

          {kind === 'text' ? (
            <div className="space-y-3">
              <div
                className="flex min-h-[240px] items-center justify-center rounded-3xl p-6 shadow-md"
                style={{ backgroundColor: bgColor }}
              >
                <textarea
                  rows={4}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('status.statusPlaceholder')}
                  className="w-full resize-none bg-transparent text-center text-2xl font-bold text-white placeholder:text-white/60 focus:outline-none"
                />
              </div>
              <div className="flex justify-center gap-2">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={() => setBgColor(c)}
                    className={`h-9 w-9 rounded-full border-2 cursor-pointer ${
                      bgColor === c ? 'border-[var(--nv-on-surface)] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-3xl border border-[var(--nv-outline-variant)] bg-black">
                {showingRealVideo ? (
                  <video
                    src={activePreviewUrl}
                    controls
                    playsInline
                    className="h-64 w-full object-contain"
                  />
                ) : (
                  <img src={activePreviewUrl} alt={t('status.createStatus')} className="h-64 w-full object-cover" />
                )}
                {kind === 'video' && !showingRealVideo && (
                  <span className="absolute top-3 end-3 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-bold text-white">
                    {t('status.videoClipBadge')}
                  </span>
                )}
                {pickedFile && (
                  <span className="absolute bottom-3 start-3 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {t('status.selectedFileBadge', { name: pickedFile.name, size: formatBytes(pickedFile.size) })}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={kind === 'video' ? 'video/*' : 'image/*'}
                className="hidden"
                onChange={(e) => {
                  handleFilePick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  <span>{kind === 'video' ? t('status.uploadVideoBtn') : t('status.uploadPhotoBtn')}</span>
                </Button>
                {[
                  { label: t('status.presetSunset'), url: statusCitySunsetImg },
                  { label: t('status.presetStudio'), url: statusWorkspaceStudioImg },
                ].map((preset) => (
                  <Button
                    key={preset.url}
                    size="sm"
                    variant={!pickedFile && selectedMedia === preset.url ? 'tertiary' : 'secondary'}
                    onClick={() => {
                      setPickedFile(null);
                      setFileError(null);
                      if (pickedObjectUrl) {
                        URL.revokeObjectURL(pickedObjectUrl);
                        setPickedObjectUrl(null);
                      }
                      setSelectedMedia(preset.url);
                    }}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>

              {fileError && (
                <p className="text-xs font-semibold text-[var(--nv-danger)]">{fileError}</p>
              )}

              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('status.captionPlaceholder')}
                className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-3.5 text-sm"
              />
            </div>
          )}

          <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
            <label className="block text-xs font-bold uppercase text-[var(--nv-on-surface-variant)]">
              {t('status.audience')}
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as typeof audience)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-semibold"
            >
              <option value="contacts">{t('status.audienceContacts')}</option>
              <option value="selected">{t('status.audienceSelected')}</option>
              <option value="hidden_from">{t('status.audienceHidden')}</option>
            </select>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? t('chats.uploadingLabel') : t('status.publish')}
          </Button>
        </form>
      </main>
    </AppShell>
  );
}

export function StatusStoryViewerPage() {
  const { t } = useTranslation();
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const all = novaService.getActiveStatuses();
  const userStories = all.filter((s) => s.userId === userId);
  const stories = userStories.length > 0 ? userStories : all;

  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const current = stories[index];

  useEffect(() => {
    if (current) {
      novaService.markStatusViewed(current.id);
    }
  }, [current?.id]);

  useEffect(() => {
    setProgress(0);
    const id = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
            return 0;
          }
          navigate('/status');
          return 100;
        }
        return p + 4;
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [index, stories.length, navigate]);

  if (!current) {
    return (
      <AppShell hideBottomNav>
        <EmptyState
          title={t('status.noActiveStories')}
          description={t('status.noActiveStoriesDesc')}
          actionLabel={t('status.backToStatus')}
          onAction={() => navigate('/status')}
        />
      </AppShell>
    );
  }

  return (
    <StoryViewer
      stories={stories}
      currentIndex={index}
      progressPct={progress}
      resolveAvatarUrl={(uid) =>
        uid === db.me.id
          ? db.me.avatarUrl
          : novaService.resolveVisibleAvatarUrl(db.profiles.find((p) => p.id === uid))
      }
      isMine={current.userId === db.me.id}
      onPrev={() => setIndex((i) => Math.max(0, i - 1))}
      onNext={() => {
        if (index < stories.length - 1) setIndex((i) => i + 1);
        else navigate('/status');
      }}
      onClose={() => navigate('/status')}
      onReact={(emoji) => {
        novaService.reactToStatus(current.id, emoji);
        pushToast(t('status.reactedToast', { emoji, name: current.userName }), 'success');
      }}
      onReply={async (replyText) => {
        if (current.userId !== db.me.id) {
          const conv = novaService.startOrOpenDirectChat(current.userId);
          await novaService.sendMessage({
            conversationId: conv.id,
            text: `Replied to status: "${replyText}"`,
          });
        }
        pushToast(t('status.replySentToast'), 'success');
      }}
      onOpenViewers={(id) => navigate(`/status/viewers/${id}`)}
    />
  );
}

export function StatusPrivacyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const options = [
    { id: 'contacts' as const, label: t('status.audienceContacts'), desc: t('status.audienceContactsDesc') },
    { id: 'selected' as const, label: t('status.audienceSelectedShort'), desc: t('status.audienceSelectedDesc') },
    { id: 'hidden_from' as const, label: t('status.audienceHidden'), desc: t('status.audienceHiddenDesc') },
  ];

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('status.privacySettings')} onBack={() => navigate('/status')} />
      <main className="mx-auto max-w-xl space-y-3 p-4">
        <p className="text-sm text-[var(--nv-on-surface-variant)]">
          {t('status.privacyDesc')}
        </p>
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              novaService.updatePrivacy({ statusAudience: opt.id });
              pushToast(t('status.audienceUpdatedToast', { label: opt.label }), 'success');
            }}
            className={`flex w-full items-center justify-between rounded-2xl border p-4 text-start cursor-pointer ${
              db.privacy.statusAudience === opt.id
                ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)]'
                : 'border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)]'
            }`}
          >
            <div>
              <p className="text-sm font-bold">{opt.label}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">{opt.desc}</p>
            </div>
            <span className="h-4 w-4 rounded-full border-2 border-[var(--nv-primary)] flex items-center justify-center">
              {db.privacy.statusAudience === opt.id && (
                <span className="h-2 w-2 rounded-full bg-[var(--nv-primary)]" />
              )}
            </span>
          </button>
        ))}
      </main>
    </AppShell>
  );
}

export function MutedStatusesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const muted = db.statuses.filter((s) => s.muted);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('status.mutedStatuses')} onBack={() => navigate('/status')} />
      <main className="mx-auto max-w-xl space-y-3 p-4">
        {muted.length === 0 ? (
          <EmptyState
            icon={<EyeOff className="h-7 w-7" />}
            title={t('status.noMuted')}
            description={t('status.noMutedDesc')}
          />
        ) : (
          muted.map((st) => (
            <div
              key={st.id}
              className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-3.5"
            >
              <div className="flex items-center gap-3">
                <Avatar
                  name={st.userName}
                  color={st.userAvatarColor}
                  imageUrl={novaService.resolveVisibleAvatarUrl(
                    db.profiles.find((p) => p.id === st.userId)
                  )}
                />
                <div>
                  <p className="text-sm font-bold">{st.userName}</p>
                  <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('status.mutedFromFeed')}</p>
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => novaService.toggleMuteStatusUser(st.userId)}>
                {t('status.unmute')}
              </Button>
            </div>
          ))
        )}
      </main>
    </AppShell>
  );
}

export function StatusViewersPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);
  const [search, setSearch] = useState('');

  const status = db.statuses.find((s) => s.id === id) ?? db.statuses[0];
  const resolvedMediaUrl = useResolvedMediaUrl(undefined, status?.mediaUrl);
  if (!status) {
    return (
      <AppShell hideBottomNav>
        <PageTopBar title={t('status.viewersTitle')} onBack={() => navigate('/status')} />
        <EmptyState title={t('status.notFound')} description={t('status.notFoundDesc')} />
      </AppShell>
    );
  }

  const filteredViewers = status.views.filter((v) =>
    v.displayName.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('status.viewersInsightsTitle')}
        onBack={() => navigate('/status')}
        rightSlot={
          <IconButton
            label={t('chats.actions.delete')}
            onClick={() => {
              novaService.deleteStatus(status.id);
              pushToast(t('status.deletedToast'), 'info');
              navigate('/status');
            }}
          >
            <Trash2 className="h-5 w-5 text-[var(--nv-danger)]" />
          </IconButton>
        }
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="flex items-center gap-4 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4">
          {resolvedMediaUrl ? (
            status.kind === 'video' && !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(resolvedMediaUrl) ? (
              <video src={resolvedMediaUrl} muted playsInline className="h-16 w-16 rounded-xl object-cover shrink-0 bg-black" />
            ) : (
              <img src={resolvedMediaUrl} alt={status.caption || t('status.title')} className="h-16 w-16 rounded-xl object-cover shrink-0" />
            )
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl text-xs font-bold text-white shrink-0" style={{ backgroundColor: status.bgColor || '#1E40AF' }}>
              {t('status.kindText')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{status.caption || status.text || t('status.title')}</p>
            <p className="mt-1 text-xs text-[var(--nv-on-surface-variant)]">
              <bdi dir="ltr">{new Date(status.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</bdi> • {t('status.expiresIn24h')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[var(--nv-on-surface-variant)]">{t('status.viewsLabel')}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{status.views.length}</p>
          </div>
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[var(--nv-on-surface-variant)]">{t('status.reactionsLabel')}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {status.views.filter((v) => v.reaction).length}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[var(--nv-on-surface-variant)]">{t('status.repliesLabel')}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {status.views.filter((v) => v.replyText).length}
            </p>
          </div>
        </div>

        <SearchField value={search} onChange={setSearch} placeholder={t('status.searchViewers')} />

        <div className="space-y-2">
          {filteredViewers.map((viewer) => (
            <div
              key={viewer.userId}
              className="rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={viewer.displayName}
                    color={viewer.avatarColor}
                    imageUrl={novaService.resolveVisibleAvatarUrl(
                      db.profiles.find((p) => p.id === viewer.userId)
                    )}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-bold">
                      {viewer.displayName} {viewer.reaction || ''}
                    </p>
                    <p className="text-xs text-[var(--nv-on-surface-variant)]">
                      {t('status.viewed')} <bdi dir="ltr">{new Date(viewer.viewedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</bdi>
                    </p>
                  </div>
                </div>
              </div>
              {viewer.replyText && (
                <p className="mt-2 rounded-xl bg-[var(--nv-surface-low)] px-3 py-2 text-xs text-[var(--nv-on-surface)]">
                  "{viewer.replyText}"
                </p>
              )}
            </div>
          ))}
          {filteredViewers.length === 0 && (
            <p className="text-center text-xs text-[var(--nv-on-surface-variant)] py-4">
              {t('status.noViewersMatch')}
            </p>
          )}
        </div>

        <p className="flex items-center gap-2 rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs text-[var(--nv-on-surface-variant)]">
          <Lock className="h-4 w-4 shrink-0 text-[var(--nv-primary)]" />
          <span>{t('status.readReceiptsNotice')}</span>
        </p>
      </main>
    </AppShell>
  );
}

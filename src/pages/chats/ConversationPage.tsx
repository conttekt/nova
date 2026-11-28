import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Check,
  FileText,
  Lock,
  MailOpen,
  Pin,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import { Button, EncryptionBanner } from '@/src/components/common/CoreUI';
import { ConfirmDialog, OfflineBanner } from '@/src/components/common/StatesAndModals';
import {
  ActionSheet,
  Composer,
  ConversationHeader,
  MessageBubble,
} from '@/src/components/chat/ChatComponents';
import {
  ContactProfileSheet,
  ContactSharePickerModal,
  LocationPickerModal,
  MediaLightboxModal,
  MediaPreviewModal,
} from '@/src/components/chat/MediaAndVoiceModals';
import { AiBadge } from '@/src/components/ai/AiComponents';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import {
  extensionForAudioMime,
  validateMediaFileWithBytes,
  type MediaCategory,
} from '@/src/lib/media/mediaUtils';
import { canPerformGroupAction, novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import type { Message, Profile } from '@/src/types/nova';

export function ConversationViewContent({
  conversationId,
  embedded = false,
}: {
  conversationId: string;
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const db = useNovaDb();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const pushToast = useAppStore((s) => s.pushToast);
  const startCallSession = useAppStore((s) => s.startCallSession);
  const offline = useAppStore((s) => s.offlineSimulated);

  const conversation = db.conversations.find((c) => c.id === conversationId);
  const messages = novaService.getMessages(conversationId);
  const peer = conversation?.peerUserId
    ? db.profiles.find((p) => p.id === conversation.peerUserId)
    : undefined;

  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [actionMsg, setActionMsg] = useState<Message | null>(null);
  const [infoMsg, setInfoMsg] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [reportMsg, setReportMsg] = useState<Message | null>(null);
  const [profileSheetTarget, setProfileSheetTarget] = useState<Profile | null>(null);
  const [pendingMedia, setPendingMedia] = useState<{
    file: File;
    category: Exclude<MediaCategory, 'avatar'>;
  } | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [muteMenuOpen, setMuteMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [selectedAiIds, setSelectedAiIds] = useState<string[]>([]);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState<{
    summary?: string;
    translation?: string;
    suggestions: string[];
    isDemoFallback?: boolean;
  } | null>(null);

  useEffect(() => {
    novaService.markConversationRead(conversationId);
  }, [conversationId, messages.length]);

  useEffect(() => {
    const unsubscribe = novaService.subscribeToConversationRealtime(conversationId);
    return () => {
      unsubscribe();
    };
  }, [conversationId]);

  useEffect(() => {
    if (!highlightId) return;
    const el = document.getElementById(`msg-${highlightId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightId, conversationId]);

  if (!conversation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <p className="text-lg font-bold">{t('chats.notFound')}</p>
        <Button className="mt-4" onClick={() => navigate('/chats')}>
          {t('chats.backToChats')}
        </Button>
      </div>
    );
  }

  const composerDisabled =
    conversation.type === 'group' &&
    !canPerformGroupAction(conversation, db.me.id, 'send_message');

  const isMuted = Boolean(
    conversation.mutedUntil && new Date(conversation.mutedUntil).getTime() > Date.now()
  );

  const peerTyping = (conversation.typingUserIds?.length ?? 0) > 0;
  const encryptionLabel = FEATURE_FLAGS.ENABLE_REAL_E2EE
    ? t('app.e2eeActive')
    : t('app.demoEncryptionActive');

  const subtitle = peerTyping
    ? t('chats.typing')
    : conversation.type === 'group'
    ? `${t('chats.membersCount', { count: conversation.members.length })} • ${encryptionLabel}`
    : peer?.online
    ? t('chats.online')
    : t('chats.lastSeenAt', {
        time: new Date(peer?.lastSeen || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });

  const mediaGalleryItems = messages.filter(
    (m) => (m.kind === 'image' || m.kind === 'video') && Boolean(m.mediaUrl) && !m.deletedForAllAt
  );

  const pinnedMessage = conversation.pinnedMessageId
    ? messages.find((m) => m.id === conversation.pinnedMessageId)
    : undefined;

  const groupMemberProfiles =
    conversation.type === 'group'
      ? db.profiles.filter(
          (p) => p.id !== db.me.id && conversation.members.some((m) => m.userId === p.id)
        )
      : [];

  const handleDraftChange = (next: string) => {
    setDraft(next);
    novaService.sendTypingIndicator(conversation.id, next.trim().length > 0);
  };

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean) return;
    novaService.sendTypingIndicator(conversation.id, false);
    if (editingMsg) {
      novaService.editMessage(editingMsg.id, clean);
      setEditingMsg(null);
      setDraft('');
      pushToast(t('chats.messageEdited'), 'success');
      return;
    }
    setDraft('');
    const replyId = replyingTo?.id;
    setReplyingTo(null);
    await novaService.sendMessage({
      conversationId: conversation.id,
      text: clean,
      replyToId: replyId,
      simulateFail: offline,
    });
  };

  const handleFileCandidate = async (
    file: File,
    preferredCategory: Exclude<MediaCategory, 'avatar'>
  ) => {
    const check = await validateMediaFileWithBytes(file, preferredCategory);
    if (!check.ok) {
      const msg =
        check.errorCode === 'blocked_executable'
          ? t('chats.blockedExecutableError')
          : check.errorCode === 'unsupported_type' || check.errorCode === 'mime_magic_mismatch'
          ? t('chats.unsupportedFileType')
          : check.errorCode === 'empty_file'
          ? t('chats.emptyFileError')
          : check.category === 'video'
          ? t('chats.fileTooLargeVideo')
          : check.category === 'image'
          ? t('chats.fileTooLargeImage')
          : t('chats.fileTooLargeDoc');
      pushToast(msg, 'danger');
      return;
    }
    setPendingMedia({
      file,
      category: check.category === 'avatar' ? 'image' : check.category,
    });
  };

  const triggerAiOnSelection = async (explicitIds?: string[]) => {
    const activeIds = explicitIds ?? selectedAiIds;
    const pool =
      activeIds.length > 0
        ? messages.filter((m) => activeIds.includes(m.id))
        : messages.slice(-3);
    setAiDrawerOpen(true);
    setAiLoading(true);
    try {
      const [summaryRes, transRes, smartRes] = await Promise.all([
        novaService.askNovaAi({
          prompt: 'Summarize selected messages',
          selectedMessages: pool,
          mode: 'summarize',
          targetConversationId: conversation.id,
        }),
        novaService.askNovaAi({
          prompt: 'Translate selected messages',
          selectedMessages: pool,
          mode: 'translate',
          targetConversationId: conversation.id,
        }),
        novaService.askNovaAi({
          prompt: 'Suggest 3 short editable replies for the selected messages',
          selectedMessages: pool,
          mode: 'smart_reply',
          targetConversationId: conversation.id,
        }),
      ]);
      const suggestions =
        smartRes.suggestions && smartRes.suggestions.length > 0
          ? smartRes.suggestions
          : [
              'Thanks for sharing — reviewed and looks solid!',
              'جی بالکل، میں نے تفصیلات دیکھ لی ہیں۔ ابھی جواب دیتا ہوں۔',
              'Can we confirm the Safety Number on our quick call?',
            ];
      setAiOutput({
        summary: summaryRes.text,
        translation: transRes.text,
        suggestions,
        isDemoFallback: Boolean(
          summaryRes.isDemoFallback || transRes.isDemoFallback || smartRes.isDemoFallback
        ),
      });
    } finally {
      setAiLoading(false);
    }
  };

  const startCall = (kind: 'voice' | 'video') => {
    startCallSession({
      id: `call-${Date.now()}`,
      conversationId: conversation.id,
      peerName: conversation.title,
      avatarColor: conversation.avatarColor,
      kind,
      isGroup: conversation.type === 'group',
      phase: 'outgoing',
      startedAt: Date.now(),
    });
    if (conversation.type === 'group') {
      navigate(`/call/group/${kind}/${conversation.id}`);
    } else {
      navigate(`/call/out/${kind}`);
    }
  };

  const headerAvatarUrl =
    conversation.type === 'group'
      ? conversation.avatarUrl
      : novaService.resolveVisibleAvatarUrl(peer);

  return (
    <div
      className="relative flex h-full flex-col bg-[var(--nv-surface)]"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) {
          handleFileCandidate(
            dropped,
            dropped.type.startsWith('image/')
              ? 'image'
              : dropped.type.startsWith('video/')
              ? 'video'
              : 'document'
          );
        }
      }}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[var(--nv-primary-container)]/20 backdrop-blur-xs border-2 border-dashed border-[var(--nv-primary)] m-2 rounded-3xl">
          <Upload className="h-10 w-10 text-[var(--nv-primary)]" />
          <p className="mt-2 text-sm font-bold text-[var(--nv-on-surface)]">
            {t('chats.dropFilePrompt')}
          </p>
        </div>
      )}

      <ConversationHeader
        title={conversation.title}
        subtitle={subtitle}
        avatarColor={conversation.avatarColor}
        avatarUrl={headerAvatarUrl}
        online={peer?.online}
        isGroup={conversation.type === 'group'}
        muted={isMuted}
        onBack={embedded ? undefined : () => navigate('/chats')}
        onVoiceCall={() => startCall('voice')}
        onVideoCall={() => startCall('video')}
        onSearch={() => navigate(`/chats/${conversation.id}/search`)}
        onAskNova={() => void triggerAiOnSelection()}
        onInfo={() => {
          if (conversation.type === 'group') {
            navigate(`/groups/${conversation.id}/info`);
          } else if (peer) {
            setProfileSheetTarget(peer);
          } else {
            navigate(`/chats/${conversation.id}/media`);
          }
        }}
      />

      {/* Quick Conversation Utilities Bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-low)] px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-[var(--nv-primary)]" />
          <span className="font-medium text-[var(--nv-on-surface-variant)]">
            {selectedAiIds.length > 0
              ? t('chats.selectedForAi', { count: selectedAiIds.length })
              : t('chats.selectForAiHint')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => navigate(`/chats/${conversation.id}/media`)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-primary)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t('chats.media')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMuteMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            {isMuted ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{isMuted ? t('status.unmute') : t('chats.muteChat')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              novaService.markConversationUnread(conversation.id);
              pushToast(t('chats.markedUnreadToast'), 'info');
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <MailOpen className="h-3.5 w-3.5" />
            <span>{t('chats.markUnread')}</span>
          </button>
          <button
            type="button"
            onClick={() => novaService.togglePinConversation(conversation.id)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5" />
            <span>{conversation.pinned ? t('chats.unpin') : t('chats.pin')}</span>
          </button>
          <button
            type="button"
            onClick={() => novaService.toggleArchiveConversation(conversation.id)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{conversation.archived ? t('chats.unarchive') : t('chats.archive')}</span>
          </button>
        </div>

        {muteMenuOpen && (
          <div className="absolute end-3 top-10 z-30 flex gap-1 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-1.5 shadow-lg">
            {[
              { label: t('chats.mute8h'), hours: 8 },
              { label: t('chats.mute1w'), hours: 24 * 7 },
              { label: t('chats.muteAlways'), hours: -1 },
              { label: t('status.unmute'), hours: null },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  novaService.muteConversation(conversation.id, opt.hours);
                  setMuteMenuOpen(false);
                  pushToast(
                    opt.hours === null ? t('chats.unmutedToast') : t('chats.mutedToast', { duration: opt.label }),
                    'info'
                  );
                }}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--nv-surface-container)] cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pinned Message Banner */}
      {pinnedMessage && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-container)]/70 px-4 py-2 text-xs">
          <button
            type="button"
            onClick={() =>
              document.getElementById(`msg-${pinnedMessage.id}`)?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              })
            }
            className="flex min-w-0 flex-1 items-center gap-2 text-start cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--nv-primary)]" />
            <span className="font-bold text-[var(--nv-primary)]">{t('chats.pinnedLabel')}:</span>
            <span className="truncate text-[var(--nv-on-surface)]">{pinnedMessage.text}</span>
          </button>
          <button
            type="button"
            aria-label={t('chats.unpinMessage')}
            onClick={() => novaService.pinMessageInConversation(conversation.id, null)}
            className="rounded-lg p-1 text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-low)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Messages Feed */}
      <div className="chat-wallpaper flex-1 overflow-y-auto px-3 py-4 sm:px-6 space-y-3">
        <div className="mx-auto max-w-lg">
          <EncryptionBanner compact />
        </div>

        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            isMine={msg.senderId === db.me.id}
            showSenderName={conversation.type === 'group'}
            selectedForAi={selectedAiIds.includes(msg.id)}
            highlighted={highlightId === msg.id}
            onToggleSelectForAi={() =>
              setSelectedAiIds((prev) =>
                prev.includes(msg.id) ? prev.filter((x) => x !== msg.id) : [...prev, msg.id]
              )
            }
            onOpenActions={setActionMsg}
            onRetry={(id) => novaService.retryFailedMessage(id)}
            onCancelUpload={(id) => novaService.cancelMediaUpload(id)}
            onQuickReact={(id, emoji) => novaService.toggleReaction(id, emoji)}
            onOpenMedia={(clickedMsg) => {
              const idx = mediaGalleryItems.findIndex((x) => x.id === clickedMsg.id);
              if (idx >= 0) setLightboxIdx(idx);
            }}
            onOpenContactCard={(card) => {
              const existing = card.userId
                ? db.profiles.find((p) => p.id === card.userId)
                : db.profiles.find((p) => p.username === card.username);
              if (existing) {
                setProfileSheetTarget(existing);
              } else {
                pushToast(card.displayName, 'info');
              }
            }}
          />
        ))}
      </div>

      {/* AI Summary & Editable Smart Replies Drawer */}
      {aiDrawerOpen && (aiOutput || aiLoading) && (
        <div className="border-t border-[var(--nv-primary)]/40 bg-[var(--nv-surface-lowest)] p-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--nv-tertiary)]" />
              <span className="text-xs font-bold text-[var(--nv-on-surface)]">
                {t('ai.onlySelectedNotice')}
              </span>
              <AiBadge demoFallback={aiOutput?.isDemoFallback} />
            </div>
            <button
              type="button"
              onClick={() => setAiDrawerOpen(false)}
              aria-label={t('app.close')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--nv-surface-low)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {aiLoading && !aiOutput ? (
            <p className="mt-3 text-xs font-medium text-[var(--nv-on-surface-variant)]">
              {t('ai.generatingText')}
            </p>
          ) : (
            aiOutput && (
              <>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs whitespace-pre-wrap text-[var(--nv-on-surface)]">
                    <p className="mb-1 font-bold text-[var(--nv-primary)]">{t('chats.threadSummary')}</p>
                    {aiOutput.summary}
                  </div>
                  <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs whitespace-pre-wrap text-[var(--nv-on-surface)]">
                    <p className="mb-1 font-bold text-[var(--nv-primary)]">{t('ai.translateUrEn')}</p>
                    {aiOutput.translation}
                  </div>
                </div>
                <div className="mt-3">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
                    {t('ai.smartReplies')} ({t('chats.tapToEditComposer')})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {aiOutput.suggestions.map((sug, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setDraft(sug);
                          setAiDrawerOpen(false);
                        }}
                        className="min-h-[40px] rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 py-1.5 text-xs font-medium text-[var(--nv-on-surface)] hover:border-[var(--nv-primary)] cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* Composer */}
      <Composer
        value={draft}
        onChange={handleDraftChange}
        onSend={handleSend}
        onFileSelected={handleFileCandidate}
        onOpenLocation={() => setLocationOpen(true)}
        onOpenContact={() => setContactPickerOpen(true)}
        onSimulateFail={() =>
          void novaService.sendMessage({
            conversationId: conversation.id,
            text: 'Queued message test',
            simulateFail: true,
          })
        }
        onSendVoiceBlob={async (blob, durationSec) => {
          const ext = extensionForAudioMime(blob.type);
          const res = await novaService.sendEncryptedMediaMessage({
            conversationId: conversation.id,
            file: blob,
            fileName: `voice-${Date.now()}.${ext}`,
            mimeType: blob.type || 'audio/webm',
            category: 'voice',
            durationSec,
            simulateFail: offline,
          });
          if (!res.ok) {
            pushToast(res.errorMessage || t('chats.uploadFailedToast'), 'danger');
          }
        }}
        mentionCandidates={groupMemberProfiles}
        replyingTo={replyingTo}
        editingMessage={editingMsg}
        onCancelContext={() => {
          setReplyingTo(null);
          setEditingMsg(null);
        }}
        disabled={composerDisabled}
      />

      {/* Media Preview + Crop/Rotate Modal */}
      <MediaPreviewModal
        file={pendingMedia?.file ?? null}
        category={pendingMedia?.category ?? 'image'}
        onCancel={() => setPendingMedia(null)}
        onSend={async (payload) => {
          const res = await novaService.sendEncryptedMediaMessage({
            conversationId: conversation.id,
            file: payload.file,
            fileName: payload.file.name,
            mimeType: payload.file.type || 'application/octet-stream',
            category: payload.category,
            caption: payload.caption,
            thumbnailUrl: payload.thumbnailUrl,
            durationSec: payload.durationSec,
            simulateFail: offline,
          });
          setPendingMedia(null);
          if (!res.ok && res.errorCode === 'upload_cancelled') {
            pushToast(t('chats.uploadCancelledToast'), 'info');
          } else if (!res.ok) {
            pushToast(res.errorMessage || t('chats.uploadFailedToast'), 'danger');
          }
        }}
      />

      {/* Lightbox Viewer */}
      <MediaLightboxModal
        items={mediaGalleryItems}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onSelectIndex={setLightboxIdx}
      />

      {/* Location & Contact Pickers */}
      <LocationPickerModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        onSendLocation={(loc) => {
          void novaService.sendMessage({
            conversationId: conversation.id,
            kind: 'location',
            text: `${loc.label} (${loc.lat}, ${loc.lng})`,
            location: loc,
            simulateFail: offline,
          });
        }}
      />

      <ContactSharePickerModal
        open={contactPickerOpen}
        profiles={db.profiles.filter((p) => p.id !== db.me.id)}
        onClose={() => setContactPickerOpen(false)}
        onSelectContact={(p) => {
          void novaService.sendMessage({
            conversationId: conversation.id,
            kind: 'contact',
            text: `${p.displayName} (@${p.username})`,
            contactCard: {
              userId: p.id,
              displayName: p.displayName,
              username: p.username,
              phone: p.phone,
            },
            simulateFail: offline,
          });
        }}
      />

      {/* Contact Profile Sheet */}
      <ContactProfileSheet
        profile={profileSheetTarget}
        avatarUrl={novaService.resolveVisibleAvatarUrl(profileSheetTarget ?? undefined)}
        isBlocked={
          profileSheetTarget ? db.blockedUserIds.includes(profileSheetTarget.id) : false
        }
        isMuted={isMuted}
        onClose={() => setProfileSheetTarget(null)}
        onStartChat={
          profileSheetTarget && profileSheetTarget.id !== peer?.id
            ? () => {
                const c = novaService.startOrOpenDirectChat(profileSheetTarget.id);
                setProfileSheetTarget(null);
                navigate(`/chats/${c.id}`);
              }
            : undefined
        }
        onOpenMedia={() => {
          setProfileSheetTarget(null);
          navigate(`/chats/${conversation.id}/media`);
        }}
        onToggleMute={() => {
          novaService.muteConversation(conversation.id, isMuted ? null : 8);
          pushToast(isMuted ? t('chats.unmutedToast') : t('chats.muted8hToast'), 'info');
        }}
        onToggleBlock={() => {
          if (!profileSheetTarget) return;
          const blocked = db.blockedUserIds.includes(profileSheetTarget.id);
          if (blocked) {
            novaService.unblockUser(profileSheetTarget.id);
            pushToast(t('settings.userUnblockedToast'), 'info');
          } else {
            novaService.blockUser(profileSheetTarget.id);
            pushToast(t('chats.userBlockedToast'), 'info');
          }
        }}
        onReport={() => {
          if (!profileSheetTarget) return;
          setProfileSheetTarget(null);
          setReportMsg({
            id: `rep-prof-${Date.now()}`,
            conversationId: conversation.id,
            senderId: profileSheetTarget.id,
            senderName: profileSheetTarget.displayName,
            kind: 'text',
            text: `Profile report (@${profileSheetTarget.username})`,
            deliveryState: 'read',
            reactions: [],
            createdAt: new Date().toISOString(),
          });
        }}
      />

      {/* Message Action Sheet */}
      <ActionSheet
        message={actionMsg}
        isMine={actionMsg?.senderId === db.me.id}
        isPinnedMessage={actionMsg ? conversation.pinnedMessageId === actionMsg.id : false}
        onClose={() => setActionMsg(null)}
        onReact={(emoji) => {
          if (actionMsg) novaService.toggleReaction(actionMsg.id, emoji);
          setActionMsg(null);
        }}
        onReply={() => {
          setReplyingTo(actionMsg);
          setActionMsg(null);
        }}
        onForward={() => {
          setForwardMsg(actionMsg);
          setActionMsg(null);
        }}
        onCopy={() => {
          if (actionMsg) navigator.clipboard?.writeText(actionMsg.text);
          pushToast(t('chats.messageCopied'), 'success');
          setActionMsg(null);
        }}
        onEdit={() => {
          if (actionMsg) {
            setEditingMsg(actionMsg);
            setDraft(actionMsg.text);
          }
          setActionMsg(null);
        }}
        onInfo={() => {
          setInfoMsg(actionMsg);
          setActionMsg(null);
        }}
        onStar={() => {
          if (actionMsg) {
            const starred = novaService.toggleStarMessage(actionMsg.id);
            pushToast(starred ? t('chats.starredToast') : t('chats.unstarredToast'), 'info');
          }
          setActionMsg(null);
        }}
        onPinMessage={() => {
          if (actionMsg) {
            const nextPin = conversation.pinnedMessageId === actionMsg.id ? null : actionMsg.id;
            novaService.pinMessageInConversation(conversation.id, nextPin);
            pushToast(nextPin ? t('chats.pinnedMsgToast') : t('chats.unpinnedMsgToast'), 'info');
          }
          setActionMsg(null);
        }}
        onDelete={(forEveryone) => {
          if (actionMsg) novaService.deleteMessage(actionMsg.id, forEveryone);
          pushToast(
            forEveryone ? t('chats.deletedForEveryoneToast') : t('chats.deletedLocallyToast'),
            'info'
          );
          setActionMsg(null);
        }}
        onReport={() => {
          setReportMsg(actionMsg);
          setActionMsg(null);
        }}
        onAskNova={() => {
          const nextId = actionMsg?.id;
          if (nextId) setSelectedAiIds([nextId]);
          setActionMsg(null);
          void triggerAiOnSelection(nextId ? [nextId] : undefined);
        }}
      />

      {/* Message Info Modal */}
      {infoMsg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setInfoMsg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold">{t('chats.messageInfoTitle')}</h3>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-sm">{infoMsg.text}</div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">{t('chats.deliveryState')}</span>
                <span className="font-bold uppercase">{t(`chats.states.${infoMsg.deliveryState}`)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">{t('chats.sentAt')}</span>
                <bdi dir="ltr" className="font-mono-code">
                  {new Date(infoMsg.createdAt).toLocaleString()}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">{t('chats.deliveredAt')}</span>
                <bdi dir="ltr" className="font-mono-code">
                  {infoMsg.deliveredAt ? new Date(infoMsg.deliveredAt).toLocaleString() : t('chats.pending')}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">{t('chats.readAt')}</span>
                <bdi dir="ltr" className="font-mono-code">
                  {infoMsg.readAt ? new Date(infoMsg.readAt).toLocaleString() : t('chats.notReadYet')}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">{t('chats.cipherEnvelope')}</span>
                <bdi dir="ltr" className="font-mono-code">
                  {infoMsg.envelope?.cipherVersion ?? 'placeholder-v1'}
                </bdi>
              </div>
            </div>
            <Button className="w-full" onClick={() => setInfoMsg(null)}>
              {t('app.close')}
            </Button>
          </div>
        </div>
      )}

      {/* Forward Picker Modal */}
      {forwardMsg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setForwardMsg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold">{t('chats.forwardTo')}</h3>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {db.conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await novaService.sendMessage({
                      conversationId: c.id,
                      text: forwardMsg.text,
                      kind: forwardMsg.kind === 'system' ? 'text' : forwardMsg.kind,
                      mediaId: forwardMsg.mediaId,
                      mediaUrl: forwardMsg.mediaUrl,
                      thumbnailUrl: forwardMsg.thumbnailUrl,
                      mediaMime: forwardMsg.mediaMime,
                      mediaName: forwardMsg.mediaName,
                      mediaSize: forwardMsg.mediaSize,
                      durationSec: forwardMsg.durationSec,
                      forwarded: true,
                    });
                    pushToast(t('chats.forwardedToToast', { title: c.title }), 'success');
                    setForwardMsg(null);
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-[var(--nv-surface-low)] px-3 text-sm font-semibold hover:bg-[var(--nv-surface-container)] cursor-pointer"
                >
                  <span>{c.title}</span>
                  <Check className="h-4 w-4 text-[var(--nv-primary)]" />
                </button>
              ))}
            </div>
            <Button variant="secondary" className="w-full" onClick={() => setForwardMsg(null)}>
              {t('app.cancel')}
            </Button>
          </div>
        </div>
      )}

      {/* Consented User Report Dialog */}
      <ConfirmDialog
        open={Boolean(reportMsg)}
        title={t('chats.reportUserTitle', { name: reportMsg?.senderName || 'User' })}
        description={
          FEATURE_FLAGS.ENABLE_REAL_E2EE
            ? t('chats.reportConsentE2ee')
            : t('chats.reportConsentDemo')
        }
        confirmLabel={t('chats.submitReportEvidence')}
        destructive
        requireReason
        onCancel={() => setReportMsg(null)}
        onConfirm={({ reason }) => {
          if (reportMsg) {
            novaService.submitUserReport({
              targetUserId: reportMsg.senderId,
              reason,
              excerpt: reportMsg.text,
              conversationId: conversation.id,
            });
            pushToast(t('chats.reportSubmittedToast'), 'success');
          }
          setReportMsg(null);
        }}
      />
    </div>
  );
}

export function ConversationPage() {
  const { id = 'conv-elena' } = useParams<{ id: string }>();
  return (
    <AppShell hideBottomNav>
      <OfflineBanner />
      <div className="h-[100dvh] md:h-[calc(100vh-3.25rem)] overflow-hidden">
        <ConversationViewContent conversationId={id} />
      </div>
    </AppShell>
  );
}

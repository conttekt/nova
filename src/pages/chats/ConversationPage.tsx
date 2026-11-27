import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  Check,
  FileText,
  Lock,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Button,
  EncryptionBanner,
} from '@/src/components/common/CoreUI';
import { ConfirmDialog, OfflineBanner } from '@/src/components/common/StatesAndModals';
import {
  ActionSheet,
  Composer,
  ConversationHeader,
  MessageBubble,
} from '@/src/components/chat/ChatComponents';
import { AiBadge } from '@/src/components/ai/AiComponents';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import type { Message } from '@/src/types/nova';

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
  const [selectedAiIds, setSelectedAiIds] = useState<string[]>([]);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiOutput, setAiOutput] = useState<{
    summary?: string;
    translation?: string;
    suggestions: string[];
  } | null>(null);

  useEffect(() => {
    novaService.markConversationRead(conversationId);
  }, [conversationId, messages.length]);

  if (!conversation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <p className="text-lg font-bold">Conversation not found</p>
        <Button className="mt-4" onClick={() => navigate('/chats')}>
          Back to Chats
        </Button>
      </div>
    );
  }

  const myRole = conversation.members.find((m) => m.userId === db.me.id)?.role ?? 'member';
  const composerDisabled =
    conversation.type === 'group' &&
    Boolean(conversation.onlyAdminsCanSend) &&
    myRole === 'member';

  const subtitle =
    conversation.type === 'group'
      ? `${conversation.members.length} members • End-to-end encrypted`
      : peer?.online
      ? 'Online'
      : `Last seen ${new Date(peer?.lastSeen || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean) return;
    if (editingMsg) {
      novaService.editMessage(editingMsg.id, clean);
      setEditingMsg(null);
      setDraft('');
      pushToast('Message edited', 'success');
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

  const handleAttach = async (kind: 'image' | 'document' | 'voice' | 'simulate_fail') => {
    if (kind === 'image') {
      await novaService.sendMessage({
        conversationId: conversation.id,
        kind: 'image',
        text: 'Shared encrypted photo attachment',
        mediaUrl: '/src/assets/images/status_city_sunset_1795808495506.jpg',
        mediaName: 'terrace-sunset.jpg',
      });
    } else if (kind === 'document') {
      await novaService.sendMessage({
        conversationId: conversation.id,
        kind: 'document',
        text: 'security-audit-checklist.pdf',
        mediaName: 'security-audit-checklist.pdf',
        mediaSize: '420 KB',
      });
    } else if (kind === 'voice') {
      await novaService.sendMessage({
        conversationId: conversation.id,
        kind: 'voice',
        text: 'Voice note (0:12)',
        durationSec: 12,
      });
    } else {
      await novaService.sendMessage({
        conversationId: conversation.id,
        text: 'Queued message test (tap retry to deliver)',
        simulateFail: true,
      });
    }
  };

  const triggerAiOnSelection = async () => {
    const pool =
      selectedAiIds.length > 0
        ? messages.filter((m) => selectedAiIds.includes(m.id))
        : messages.slice(-3);
    setAiDrawerOpen(true);
    const summaryRes = await novaService.askNovaAi({
      prompt: 'Summarize selected messages',
      selectedMessages: pool,
      mode: 'summarize',
    });
    const transRes = await novaService.askNovaAi({
      prompt: 'Translate selected messages',
      selectedMessages: pool,
      mode: 'translate',
    });
    setAiOutput({
      summary: summaryRes.text,
      translation: transRes.text,
      suggestions: [
        'Thanks for sharing — reviewed and looks solid!',
        'جی بالکل، میں نے تفصیلات دیکھ لی ہیں۔ ابھی جواب دیتا ہوں۔',
        'Can we confirm the Safety Number on our quick call?',
      ],
    });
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

  return (
    <div className="flex h-full flex-col bg-[var(--nv-surface)]">
      <ConversationHeader
        title={conversation.title}
        subtitle={subtitle}
        avatarColor={conversation.avatarColor}
        online={peer?.online}
        isGroup={conversation.type === 'group'}
        onBack={embedded ? undefined : () => navigate('/chats')}
        onVoiceCall={() => startCall('voice')}
        onVideoCall={() => startCall('video')}
        onSearch={() => navigate(`/chats/${conversation.id}/search`)}
        onAskNova={triggerAiOnSelection}
        onInfo={() =>
          navigate(
            conversation.type === 'group'
              ? `/groups/${conversation.id}/info`
              : `/chats/${conversation.id}/media`
          )
        }
      />

      {/* Quick Conversation Utilities Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-low)] px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-[var(--nv-primary)]" />
          <span className="font-medium text-[var(--nv-on-surface-variant)]">
            {selectedAiIds.length > 0
              ? `${selectedAiIds.length} message(s) selected for NOVA AI`
              : 'Tap any message for actions, or select messages for NOVA AI'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate(`/chats/${conversation.id}/media`)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-primary)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Media</span>
          </button>
          <button
            type="button"
            onClick={() => novaService.togglePinConversation(conversation.id)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5" />
            <span>{conversation.pinned ? 'Unpin' : 'Pin'}</span>
          </button>
          <button
            type="button"
            onClick={() => novaService.toggleArchiveConversation(conversation.id)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{conversation.archived ? 'Unarchive' : 'Archive'}</span>
          </button>
        </div>
      </div>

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
            onToggleSelectForAi={() =>
              setSelectedAiIds((prev) =>
                prev.includes(msg.id) ? prev.filter((x) => x !== msg.id) : [...prev, msg.id]
              )
            }
            onOpenActions={setActionMsg}
            onRetry={(id) => novaService.retryFailedMessage(id)}
            onQuickReact={(id, emoji) => novaService.toggleReaction(id, emoji)}
          />
        ))}
      </div>

      {/* AI Summary & Editable Smart Replies Drawer */}
      {aiDrawerOpen && aiOutput && (
        <div className="border-t border-[var(--nv-primary)]/40 bg-[var(--nv-surface-lowest)] p-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--nv-tertiary)]" />
              <span className="text-xs font-bold text-[var(--nv-on-surface)]">
                {t('ai.onlySelectedNotice')}
              </span>
              <AiBadge />
            </div>
            <button
              type="button"
              onClick={() => setAiDrawerOpen(false)}
              aria-label="Close AI drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--nv-surface-low)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs whitespace-pre-wrap text-[var(--nv-on-surface)]">
              <p className="mb-1 font-bold text-[var(--nv-primary)]">Thread Summary</p>
              {aiOutput.summary}
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-xs whitespace-pre-wrap text-[var(--nv-on-surface)]">
              <p className="mb-1 font-bold text-[var(--nv-primary)]">{t('ai.translateUrEn')}</p>
              {aiOutput.translation}
            </div>
          </div>
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('ai.smartReplies')} (Tap to edit in composer before sending)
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
        </div>
      )}

      {/* Composer */}
      <Composer
        value={draft}
        onChange={setDraft}
        onSend={handleSend}
        onAttach={handleAttach}
        onVoiceRecord={() => handleAttach('voice')}
        replyingTo={replyingTo}
        editingMessage={editingMsg}
        onCancelContext={() => {
          setReplyingTo(null);
          setEditingMsg(null);
        }}
        disabled={composerDisabled}
      />

      {/* Message Action Sheet */}
      <ActionSheet
        message={actionMsg}
        isMine={actionMsg?.senderId === db.me.id}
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
          pushToast('Message copied', 'success');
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
        onDelete={(forEveryone) => {
          if (actionMsg) novaService.deleteMessage(actionMsg.id, forEveryone);
          pushToast(forEveryone ? 'Deleted for everyone' : 'Deleted locally', 'info');
          setActionMsg(null);
        }}
        onReport={() => {
          setReportMsg(actionMsg);
          setActionMsg(null);
        }}
        onAskNova={() => {
          if (actionMsg) setSelectedAiIds([actionMsg.id]);
          setActionMsg(null);
          triggerAiOnSelection();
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
            <h3 className="text-lg font-bold">Message Info</h3>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 text-sm">{infoMsg.text}</div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">Delivery State</span>
                <span className="font-bold uppercase">{infoMsg.deliveryState}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">Sent At</span>
                <bdi dir="ltr" className="font-mono-code">
                  {new Date(infoMsg.createdAt).toLocaleString()}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">Delivered At</span>
                <bdi dir="ltr" className="font-mono-code">
                  {infoMsg.deliveredAt ? new Date(infoMsg.deliveredAt).toLocaleString() : 'Pending'}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">Read At</span>
                <bdi dir="ltr" className="font-mono-code">
                  {infoMsg.readAt ? new Date(infoMsg.readAt).toLocaleString() : 'Not read yet'}
                </bdi>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--nv-on-surface-variant)]">Cipher Envelope</span>
                <span className="font-mono-code">
                  {infoMsg.envelope?.cipherVersion ?? 'placeholder-v1'}
                </span>
              </div>
            </div>
            <Button className="w-full" onClick={() => setInfoMsg(null)}>
              Close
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
            <h3 className="text-lg font-bold">Forward Message To</h3>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {db.conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await novaService.sendMessage({
                      conversationId: c.id,
                      text: forwardMsg.text,
                      forwarded: true,
                    });
                    pushToast(`Forwarded to ${c.title}`, 'success');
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
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Consented User Report Dialog */}
      <ConfirmDialog
        open={Boolean(reportMsg)}
        title={`Report ${reportMsg?.senderName || 'User'}`}
        description="End-to-end encrypted messages cannot be read by NOVA Admins. By submitting this report, you explicitly consent to attach ONLY this selected message excerpt for moderation review."
        confirmLabel="Submit Report with Evidence"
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
            pushToast('Report submitted with explicit user consent', 'success');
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

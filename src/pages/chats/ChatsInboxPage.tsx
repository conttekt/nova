import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  Lock,
  MailOpen,
  MessageSquarePlus,
  Search,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Button,
  EncryptionBanner,
  IconButton,
  LanguageSwitcher,
  Logo,
  SearchField,
  Tabs,
  ThemeToggle,
} from '@/src/components/common/CoreUI';
import { ChatListSkeleton, EmptyState, OfflineBanner } from '@/src/components/common/StatesAndModals';
import { ChatListItem } from '@/src/components/chat/ChatComponents';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import { ConversationViewContent } from './ConversationPage';

export function ChatsInboxPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);
  const { id: activeRouteId } = useParams<{ id?: string }>();

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'unread' | 'archived'>('all');
  const [simulateLoading, setSimulateLoading] = useState(false);

  const conversations = novaService.getConversations(tab, search);
  const unreadTotal = db.conversations
    .filter((c) => !c.archived)
    .reduce((acc, c) => acc + c.unreadCount, 0);

  const selectedDesktopConv =
    activeRouteId || conversations[0]?.id || db.conversations[0]?.id;

  const openChat = (convId: string, type: 'direct' | 'group') => {
    novaService.markConversationRead(convId);
    navigate(type === 'group' ? `/groups/${convId}` : `/chats/${convId}`);
  };

  return (
    <AppShell>
      <OfflineBanner />
      <div className="flex h-[calc(100dvh-4rem)] md:h-[calc(100vh-3.65rem)] overflow-hidden">
        {/* Inbox List Column */}
        <section
          aria-label={t('chats.inboxAria')}
          className={`flex w-full flex-col border-e border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] md:w-88 lg:w-96 ${
            activeRouteId ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
            <div className="flex items-center gap-2 md:hidden">
              <Logo compact />
              <h1 className="text-xl font-extrabold text-[var(--nv-on-surface)]">
                {t('chats.title')}
              </h1>
            </div>
            <h1 className="hidden md:block text-xl font-extrabold text-[var(--nv-on-surface)]">
              {t('chats.title')}
            </h1>

            <div className="flex items-center gap-1">
              <div className="md:hidden flex items-center gap-1">
                <LanguageSwitcher compact />
                <ThemeToggle compact />
              </div>
              <IconButton
                label={t('chats.createGroup')}
                onClick={() => navigate('/groups/new')}
              >
                <Users className="h-5 w-5 text-[var(--nv-primary)]" />
              </IconButton>
              <IconButton
                label={t('chats.newChat')}
                onClick={() => navigate('/chats/new')}
              >
                <MessageSquarePlus className="h-5 w-5 text-[var(--nv-primary)]" />
              </IconButton>
            </div>
          </div>

          {/* Search & Filter Tabs */}
          <div className="space-y-2.5 px-4 pb-3">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder={t('chats.searchPlaceholder')}
            />
            <Tabs
              active={tab}
              onChange={setTab}
              items={[
                { id: 'all', label: t('chats.all') },
                { id: 'unread', label: t('chats.unread'), count: unreadTotal },
                { id: 'archived', label: t('chats.archived') },
              ]}
            />
          </div>

          {/* List Body */}
          <div className="flex-1 overflow-y-auto px-2 pb-4">
            {simulateLoading ? (
              <ChatListSkeleton />
            ) : conversations.length === 0 ? (
              <EmptyState
                icon={tab === 'archived' ? <Archive className="h-7 w-7" /> : <Search className="h-7 w-7" />}
                title={t('chats.emptyTitle')}
                description={t('chats.emptyDesc')}
                actionLabel={t('chats.startFirstChat')}
                onAction={() => navigate('/chats/new')}
              />
            ) : (
              <div className="space-y-1">
                {conversations.map((conv) => {
                  const peer = conv.peerUserId
                    ? db.profiles.find((p) => p.id === conv.peerUserId)
                    : undefined;
                  const avatarUrl =
                    conv.type === 'group'
                      ? conv.avatarUrl
                      : novaService.resolveVisibleAvatarUrl(peer);
                  const isMuted = Boolean(
                    conv.mutedUntil && new Date(conv.mutedUntil).getTime() > Date.now()
                  );
                  return (
                    <div key={conv.id} className="group flex items-center gap-1">
                      <div className="min-w-0 flex-1">
                        <ChatListItem
                          conversation={conv}
                          avatarUrl={avatarUrl}
                          active={selectedDesktopConv === conv.id && Boolean(activeRouteId)}
                          online={peer?.online}
                          onClick={() => openChat(conv.id, conv.type)}
                        />
                      </div>
                      <div className="hidden group-hover:flex shrink-0 flex-col gap-0.5 pe-1">
                        <button
                          type="button"
                          aria-label={isMuted ? t('status.unmute') : t('chats.muteChat')}
                          onClick={() => {
                            novaService.muteConversation(conv.id, isMuted ? null : 8);
                            pushToast(
                              isMuted ? t('chats.unmutedToast') : t('chats.muted8hToast'),
                              'info'
                            );
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
                        >
                          {isMuted ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          aria-label={t('chats.markUnread')}
                          onClick={() => {
                            novaService.markConversationUnread(conv.id);
                            pushToast(t('chats.markedUnreadToast'), 'info');
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] cursor-pointer"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom quick links & skeleton demo trigger */}
          <div className="border-t border-[var(--nv-outline-variant)]/40 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigate('/groups/new')}
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              <span>{t('chats.createGroup')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSimulateLoading(true);
                window.setTimeout(() => setSimulateLoading(false), 900);
              }}
              className="text-[11px] text-[var(--nv-on-surface-variant)] hover:underline cursor-pointer"
            >
              {t('chats.previewSkeleton')}
            </button>
          </div>
        </section>

        {/* Desktop Right Conversation Stage */}
        <section className="hidden flex-1 flex-col bg-[var(--nv-surface)] md:flex">
          {selectedDesktopConv ? (
            <ConversationViewContent conversationId={selectedDesktopConv} embedded />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                <Lock className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-bold text-[var(--nv-on-surface)]">{t('chats.desktopTitle')}</h2>
              <p className="mt-2 max-w-md text-sm text-[var(--nv-on-surface-variant)]">
                {t('chats.desktopSubtitle')}
              </p>
              <div className="mt-5 flex gap-2">
                <Button onClick={() => navigate('/chats/new')}>
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>{t('chats.newChat')}</span>
                </Button>
                <Button variant="secondary" onClick={() => navigate('/ai')}>
                  <Sparkles className="h-4 w-4 text-[var(--nv-tertiary)]" />
                  <span>{t('nav.ai')}</span>
                </Button>
              </div>
              <div className="mt-6 max-w-md">
                <EncryptionBanner />
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

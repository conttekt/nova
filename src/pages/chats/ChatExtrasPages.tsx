import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Link2,
  Mic,
  QrCode,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Avatar,
  Button,
  EncryptionBanner,
  PageTopBar,
  SearchField,
  Tabs,
  TextField,
} from '@/src/components/common/CoreUI';
import { ConfirmDialog, EmptyState } from '@/src/components/common/StatesAndModals';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export function NewChatDiscoverPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [groupMode, setGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const people = novaService.searchPeople(query);

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim() || selectedIds.length === 0) return;
    const grp = novaService.createGroupConversation(groupTitle, selectedIds);
    pushToast(`Created group "${grp.title}"`, 'success');
    navigate(`/groups/${grp.id}`);
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={groupMode ? t('chats.createGroup') : t('chats.discoverTitle')}
        onBack={() => (groupMode ? setGroupMode(false) : navigate('/chats'))}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={t('chats.searchPeoplePlaceholder')}
        />

        {!groupMode ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => setGroupMode(true)}>
              <Users className="h-4 w-4 text-[var(--nv-primary)]" />
              <span>{t('chats.createGroup')}</span>
            </Button>
            <Button variant="secondary" onClick={() => navigate('/chats/new/contacts')}>
              <UserPlus className="h-4 w-4 text-[var(--nv-primary)]" />
              <span>{t('chats.contactSyncLink')}</span>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleCreateGroup}
            className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3"
          >
            <TextField
              label="Group Name"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="e.g. Security Architecture Team"
              required
            />
            <p className="text-xs text-[var(--nv-on-surface-variant)]">
              Selected members: {selectedIds.length}
            </p>
            <Button type="submit" disabled={!groupTitle.trim() || selectedIds.length === 0} className="w-full">
              Create Encrypted Group
            </Button>
          </form>
        )}

        <div className="space-y-1.5">
          {people.map((person) => {
            const isSelected = selectedIds.includes(person.id);
            return (
              <button
                key={person.id}
                type="button"
                onClick={() => {
                  if (groupMode) {
                    setSelectedIds((prev) =>
                      prev.includes(person.id)
                        ? prev.filter((id) => id !== person.id)
                        : [...prev, person.id]
                    );
                  } else {
                    const conv = novaService.startOrOpenDirectChat(person.id);
                    navigate(`/chats/${conv.id}`);
                  }
                }}
                className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border p-3 text-start transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)]'
                    : 'border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] hover:bg-[var(--nv-surface-low)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={person.displayName} color={person.avatarColor} online={person.online} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--nv-on-surface)]">
                      {person.displayName}
                    </p>
                    <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">
                      <bdi dir="ltr" className="font-mono-code">@{person.username}</bdi> • {person.about}
                    </p>
                  </div>
                </div>
                {groupMode && isSelected && (
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--nv-primary-container)] text-white">
                    <Check className="h-4 w-4" />
                  </span>
                )}
              </button>
            );
          })}
          {people.length === 0 && (
            <EmptyState
              title="No matching people found"
              description="Try another @username or phone number, or enable Optional Contact Sync."
            />
          )}
        </div>
        {db.contactSync.enabled && (
          <p className="text-center text-xs text-[var(--nv-success)]">
            Optional contact sync is active ({db.contactSync.matchedUserIds.length} matches).
          </p>
        )}
      </main>
    </AppShell>
  );
}

export function ContactSyncPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const matched = db.profiles.filter((p) => db.contactSync.matchedUserIds.includes(p.id));

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Optional Contact Sync" onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Contact Sync Privacy</h2>
            <span className="rounded-md bg-[var(--nv-tertiary-fixed)] px-2.5 py-0.5 text-xs font-bold uppercase text-[var(--nv-on-tertiary-fixed)]">
              Optional
            </span>
          </div>
          <p className="text-sm text-[var(--nv-on-surface-variant)]">
            When enabled, NOVA hashes phone numbers locally on your device before matching. Your raw address book is never uploaded. You can change, revoke, or delete uploaded hashes anytime.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {!db.contactSync.enabled ? (
              <Button
                onClick={() => {
                  novaService.enableContactSync();
                  pushToast('Contact sync enabled (24 hashed contacts matched)', 'success');
                }}
              >
                Enable Optional Contact Sync
              </Button>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" />
                <span>Stop Syncing & Delete Uploaded Data</span>
              </Button>
            )}
            <Button variant="secondary" onClick={() => navigate('/chats/new')}>
              Not now / Discover by @username
            </Button>
          </div>
        </div>

        {db.contactSync.enabled && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              Matched Contacts ({matched.length})
            </h3>
            {matched.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-3"
              >
                <div className="flex items-center gap-3">
                  <Avatar name={p.displayName} color={p.avatarColor} online={p.online} />
                  <div>
                    <p className="text-sm font-bold">{p.displayName}</p>
                    <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                      @{p.username}
                    </bdi>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    const c = novaService.startOrOpenDirectChat(p.id);
                    navigate(`/chats/${c.id}`);
                  }}
                >
                  Message
                </Button>
              </div>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={confirmDelete}
          title="Stop Syncing & Delete Contact Hashes?"
          description="This permanently deletes all synced contact hashes from your account immediately."
          confirmLabel="Delete Uploaded Data"
          destructive
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            novaService.revokeAndDeleteContactSync();
            setConfirmDelete(false);
            pushToast('Contact sync revoked and uploaded hashes deleted', 'success');
          }}
        />
      </main>
    </AppShell>
  );
}

export function MessageSearchPage() {
  const { id = 'conv-elena' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const conv = novaService.getConversation(id);
  const results = novaService.searchMessagesInConversation(id, query);

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={`Search in ${conv?.title || 'Chat'}`}
        onBack={() => navigate(`/chats/${id}`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search decrypted messages locally..."
        />
        {!query.trim() ? (
          <p className="text-center text-sm text-[var(--nv-on-surface-variant)] py-8">
            Type a keyword to search local messages in this thread.
          </p>
        ) : results.length === 0 ? (
          <EmptyState
            title="No matching messages"
            description={`No messages in "${conv?.title}" matched "${query}".`}
          />
        ) : (
          <div className="space-y-2">
            {results.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => navigate(`/chats/${id}`)}
                className="w-full rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 text-start hover:bg-[var(--nv-surface-low)] cursor-pointer"
              >
                <div className="flex justify-between text-xs font-bold text-[var(--nv-primary)]">
                  <span>{m.senderName}</span>
                  <bdi dir="ltr" className="font-mono-code text-[var(--nv-on-surface-variant)]">
                    {new Date(m.createdAt).toLocaleString()}
                  </bdi>
                </div>
                <p className="mt-1 text-sm text-[var(--nv-on-surface)]">{m.text}</p>
              </button>
            ))}
          </div>
        )}
      </main>
    </AppShell>
  );
}

export function MediaLinksDocsPage() {
  const { id = 'conv-elena' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'media' | 'docs' | 'voice'>('media');
  const conv = novaService.getConversation(id);
  const messages = novaService.getMessages(id);

  const media = messages.filter((m) => m.kind === 'image' || m.kind === 'video');
  const docs = messages.filter((m) => m.kind === 'document');
  const voice = messages.filter((m) => m.kind === 'voice');

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={`Media, Docs & Voice • ${conv?.title || 'Chat'}`}
        onBack={() => navigate(-1)}
      />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Tabs
          active={tab}
          onChange={setTab}
          items={[
            { id: 'media', label: `Media (${media.length})` },
            { id: 'docs', label: `Docs (${docs.length})` },
            { id: 'voice', label: `Voice (${voice.length})` },
          ]}
        />

        {tab === 'media' && (
          media.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((m) => (
                <div key={m.id} className="overflow-hidden rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)]">
                  {m.mediaUrl ? (
                    <img src={m.mediaUrl} alt={m.mediaName || 'Media'} className="h-36 w-full object-cover" />
                  ) : (
                    <div className="flex h-36 items-center justify-center bg-[var(--nv-surface-low)]">
                      <ImageIcon className="h-8 w-8 text-[var(--nv-outline)]" />
                    </div>
                  )}
                  <p className="truncate p-2 text-xs font-medium">{m.mediaName || m.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No shared media yet" description="Photos and videos shared in this conversation appear here." />
          )
        )}

        {tab === 'docs' && (
          docs.length ? (
            <div className="space-y-2">
              {docs.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-[var(--nv-primary)]" />
                    <div>
                      <p className="text-sm font-bold">{m.mediaName || m.text}</p>
                      <p className="text-xs text-[var(--nv-on-surface-variant)]">{m.mediaSize || 'Encrypted file'}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--nv-primary)]">Encrypted</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No shared documents" description="Documents sent in this chat appear here." />
          )
        )}

        {tab === 'voice' && (
          voice.length ? (
            <div className="space-y-2">
              {voice.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5">
                  <div className="flex items-center gap-3">
                    <Mic className="h-5 w-5 text-[var(--nv-tertiary)]" />
                    <div>
                      <p className="text-sm font-bold">{m.senderName}</p>
                      <p className="text-xs text-[var(--nv-on-surface-variant)]">Duration 0:{String(m.durationSec ?? 12).padStart(2, '0')}</p>
                    </div>
                  </div>
                  <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </bdi>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No voice notes" description="Voice recordings from this thread appear here." />
          )
        )}
      </main>
    </AppShell>
  );
}

export function GroupInfoPage() {
  const { id = 'conv-design-team' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const conv = db.conversations.find((c) => c.id === id);
  const [title, setTitle] = useState(conv?.title || '');

  if (!conv) {
    return (
      <AppShell hideBottomNav>
        <PageTopBar title="Group Info" onBack={() => navigate('/chats')} />
        <EmptyState title="Group not found" description="Return to inbox to select an active group." />
      </AppShell>
    );
  }

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title="Group Info & Settings"
        onBack={() => navigate(`/groups/${conv.id}`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 text-center space-y-3">
          <div className="flex justify-center">
            <Avatar name={conv.title} color={conv.avatarColor} isGroup size="xl" />
          </div>
          <div className="flex gap-2 max-w-md mx-auto">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-bold"
            />
            <Button
              size="sm"
              onClick={() => {
                novaService.updateGroupInfo(conv.id, { title });
                pushToast('Group title updated', 'success');
              }}
            >
              Save
            </Button>
          </div>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            Group • {conv.members.length} participants
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Button size="sm" onClick={() => navigate(`/groups/${conv.id}/invite`)}>
              <Link2 className="h-4 w-4" />
              <span>Invite Link & QR</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate(`/chats/${conv.id}/media`)}>
              Media & Docs
            </Button>
          </div>
        </div>

        <EncryptionBanner />

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--nv-primary)]" /> Group Permissions
          </h2>
          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm font-medium">Only admins can send messages</span>
            <input
              type="checkbox"
              checked={Boolean(conv.onlyAdminsCanSend)}
              onChange={(e) =>
                novaService.updateGroupInfo(conv.id, { onlyAdminsCanSend: e.target.checked })
              }
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Members ({conv.members.length})</h2>
            <button
              type="button"
              onClick={() => navigate(`/groups/${conv.id}/invite`)}
              className="text-xs font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              + Add Member
            </button>
          </div>
          {conv.members.map((m) => {
            const p = db.profiles.find((u) => u.id === m.userId);
            if (!p) return null;
            return (
              <div key={m.userId} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.displayName} color={p.avatarColor} size="sm" />
                  <div>
                    <p className="text-sm font-bold">{p.displayName}</p>
                    <p className="text-[11px] uppercase font-semibold text-[var(--nv-primary)]">
                      {m.role}
                    </p>
                  </div>
                </div>
                {m.userId !== db.me.id && (
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        novaService.setGroupMemberRole(
                          conv.id,
                          m.userId,
                          m.role === 'admin' ? 'member' : 'admin'
                        )
                      }
                    >
                      {m.role === 'admin' ? 'Demote' : 'Make Admin'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => novaService.removeGroupMember(conv.id, m.userId)}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </AppShell>
  );
}

export function GroupInvitePage() {
  const { id = 'conv-design-team' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const conv = db.conversations.find((c) => c.id === id);
  if (!conv) return null;

  const inviteUrl = `https://novachat.app/join/${conv.inviteCode || 'NOVA-GROUP'}`;
  const candidates = db.profiles.filter(
    (p) => !conv.members.some((m) => m.userId === p.id)
  );

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title="Group Invite Link & Members"
        onBack={() => navigate(`/groups/${conv.id}/info`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 text-center space-y-4">
          <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-2xl border-2 border-dashed border-[var(--nv-primary)] bg-[var(--nv-surface-low)]">
            <QrCode className="h-20 w-20 text-[var(--nv-primary)]" />
          </div>
          <div>
            <p className="text-sm font-bold">{conv.title}</p>
            <bdi dir="ltr" className="mt-1 block font-mono-code text-xs text-[var(--nv-primary)]">
              {inviteUrl}
            </bdi>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(inviteUrl);
                pushToast('Invite link copied', 'success');
              }}
            >
              <Copy className="h-4 w-4" />
              <span>Copy Link</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                novaService.resetGroupInviteCode(conv.id);
                pushToast('Previous invite link revoked & regenerated', 'info');
              }}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reset Link</span>
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <h2 className="text-sm font-bold">Add People to {conv.title}</h2>
          {candidates.length === 0 ? (
            <p className="text-xs text-[var(--nv-on-surface-variant)]">All available contacts are already in this group.</p>
          ) : (
            candidates.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.displayName} color={p.avatarColor} size="sm" />
                  <div>
                    <p className="text-sm font-bold">{p.displayName}</p>
                    <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                      @{p.username}
                    </bdi>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    novaService.addGroupMember(conv.id, p.id);
                    pushToast(`${p.displayName} added to group`, 'success');
                  }}
                >
                  Add
                </Button>
              </div>
            ))
          )}
        </div>
      </main>
    </AppShell>
  );
}

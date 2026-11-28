import React, { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  LogOut,
  MessageSquare,
  Mic,
  Pause,
  Phone,
  Play,
  RefreshCw,
  RotateCcw,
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
  PhoneInput,
  SearchField,
  Tabs,
  TextField,
} from '@/src/components/common/CoreUI';
import { ConfirmDialog, EmptyState } from '@/src/components/common/StatesAndModals';
import {
  AvatarCropModal,
  ContactProfileSheet,
  MediaLightboxModal,
  QrMatrixSvg,
} from '@/src/components/chat/MediaAndVoiceModals';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import {
  extractUrls,
  normalizeE164Phone,
  sanitizeFileName,
  validateUsernameInput,
} from '@/src/lib/media/mediaUtils';
import { canPerformGroupAction, novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { useAppStore } from '@/src/store/useAppStore';
import type { Message, Profile } from '@/src/types/nova';

export function NewChatDiscoverPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [mode, setMode] = useState<'directory' | 'phone' | 'username'>('directory');
  const [query, setQuery] = useState('');
  const [countryCode, setCountryCode] = useState('+92');
  const [phoneInput, setPhoneInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    searched: boolean;
    found?: Profile;
    notFoundTarget?: string;
    error?: string;
    detail?: string;
    retryMode?: 'phone' | 'username';
  }>({ searched: false });
  const [sheetProfile, setSheetProfile] = useState<Profile | null>(null);
  const [reportTarget, setReportTarget] = useState<Profile | null>(null);

  const people = novaService.searchPeople(query);

  const runPhoneLookup = async () => {
    const res = await novaService.lookupByPhone(countryCode, phoneInput);
    if (!res.valid) {
      setLookupResult({ searched: false, error: t('chats.invalidE164Error') });
      return;
    }
    if (!res.ok) {
      const msg = res.rateLimited ? t('chats.rateLimitedError') : res.error || t('chats.lookupFailedToast');
      pushToast(msg, 'danger');
      setLookupResult({
        searched: false,
        error: msg,
        detail: res.detail,
        retryMode: 'phone',
      });
      return;
    }
    setLookupResult({
      searched: true,
      found: res.profile,
      notFoundTarget: res.e164,
    });
  };

  const handlePhoneLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPhoneLookup();
  };

  const runUsernameLookup = async () => {
    const res = await novaService.lookupByUsername(usernameInput);
    if (!res.valid) {
      setLookupResult({ searched: false, error: t('auth.usernameHint') });
      return;
    }
    if (!res.ok) {
      const msg = res.rateLimited ? t('chats.rateLimitedError') : res.error || t('chats.lookupFailedToast');
      pushToast(msg, 'danger');
      setLookupResult({
        searched: false,
        error: msg,
        detail: res.detail,
        retryMode: 'username',
      });
      return;
    }
    setLookupResult({
      searched: true,
      found: res.profile,
      notFoundTarget: `@${res.username}`,
    });
  };

  const handleUsernameLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await runUsernameLookup();
  };

  const inviteText = `Join me on NOVA Chat: https://novachat.app/invite/${db.me.username}`;

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('chats.discoverTitle')} onBack={() => navigate('/chats')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={() => navigate('/groups/new')}>
            <Users className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>{t('chats.createGroup')}</span>
          </Button>
          <Button variant="secondary" onClick={() => navigate('/chats/new/contacts')}>
            <UserPlus className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>{t('chats.contactSyncLink')}</span>
          </Button>
        </div>

        <Tabs
          active={mode}
          onChange={(next) => {
            setMode(next);
            setLookupResult({ searched: false });
          }}
          items={[
            { id: 'directory', label: t('chats.tabDirectory') },
            { id: 'phone', label: t('chats.tabByPhone') },
            { id: 'username', label: t('chats.tabByUsername') },
          ]}
        />

        {mode === 'directory' && (
          <>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder={t('chats.searchPeoplePlaceholder')}
            />
            <div className="space-y-1.5">
              {people.map((person) => (
                <div
                  key={person.id}
                  className="flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-3"
                >
                  <button
                    type="button"
                    onClick={() => setSheetProfile(person)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
                  >
                    <Avatar
                      name={person.displayName}
                      color={person.avatarColor}
                      imageUrl={novaService.resolveVisibleAvatarUrl(person)}
                      online={person.online}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--nv-on-surface)]">
                        {person.displayName}
                      </p>
                      <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">
                        <bdi dir="ltr" className="font-mono-code">@{person.username}</bdi> • {person.about}
                      </p>
                    </div>
                  </button>
                  <Button
                    size="sm"
                    onClick={() => {
                      const conv = novaService.startOrOpenDirectChat(person.id);
                      navigate(`/chats/${conv.id}`);
                    }}
                  >
                    {t('chats.messageBtn')}
                  </Button>
                </div>
              ))}
              {people.length === 0 && (
                <EmptyState
                  title={t('chats.noPeopleFound')}
                  description={t('chats.noPeopleFoundDesc')}
                />
              )}
            </div>
          </>
        )}

        {mode === 'phone' && (
          <form
            onSubmit={handlePhoneLookup}
            className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3"
          >
            <PhoneInput
              label={t('chats.lookupPhoneLabel')}
              countryCode={countryCode}
              onCountryCodeChange={setCountryCode}
              phone={phoneInput}
              onPhoneChange={setPhoneInput}
              error={lookupResult.error}
            />
            <p className="text-[11px] text-[var(--nv-on-surface-variant)]">
              {t('chats.lookupE164Hint')}
            </p>
            <Button type="submit" className="w-full">
              <Phone className="h-4 w-4" />
              <span>{t('chats.lookupNumberBtn')}</span>
            </Button>
          </form>
        )}

        {mode === 'username' && (
          <form
            onSubmit={handleUsernameLookup}
            className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3"
          >
            <TextField
              label={t('chats.lookupUsernameLabel')}
              dir="ltr"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="@elena_rostova"
              error={lookupResult.error}
            />
            <Button type="submit" className="w-full">
              <UserPlus className="h-4 w-4" />
              <span>{t('chats.lookupUsernameBtn')}</span>
            </Button>
          </form>
        )}

        {mode !== 'directory' && lookupResult.error && lookupResult.retryMode && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 space-y-2.5 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--nv-danger)] mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-bold text-[var(--nv-danger)]">{lookupResult.error}</p>
                {lookupResult.detail && (
                  <p className="break-all rounded-lg bg-black/10 px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--nv-on-surface-variant)]">
                    {t('chats.technicalDetail')}: {lookupResult.detail}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  lookupResult.retryMode === 'phone' ? void runPhoneLookup() : void runUsernameLookup()
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('ai.retry')}</span>
              </Button>
              <Link
                to="/settings/system-status"
                className="inline-flex min-h-[36px] items-center rounded-xl px-3 text-xs font-bold text-[var(--nv-primary)] underline"
              >
                {t('settings.systemStatusTitle')}
              </Link>
            </div>
          </div>
        )}

        {mode !== 'directory' && lookupResult.searched && (
          <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3">
            {lookupResult.found ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSheetProfile(lookupResult.found!)}
                  className="flex items-center gap-3 text-start cursor-pointer"
                >
                  <Avatar
                    name={lookupResult.found.displayName}
                    color={lookupResult.found.avatarColor}
                    imageUrl={novaService.resolveVisibleAvatarUrl(lookupResult.found)}
                    online={lookupResult.found.online}
                    size="lg"
                  />
                  <div>
                    <p className="text-base font-bold">{lookupResult.found.displayName}</p>
                    <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-primary)]">
                      @{lookupResult.found.username}
                    </bdi>
                    <p className="text-xs text-[var(--nv-on-surface-variant)]">
                      {lookupResult.found.about}
                    </p>
                  </div>
                </button>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSheetProfile(lookupResult.found!)}
                  >
                    {t('chats.viewProfile')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      const c = novaService.startOrOpenDirectChat(lookupResult.found!.id);
                      navigate(`/chats/${c.id}`);
                    }}
                  >
                    {t('chats.startChatBtn')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-center">
                <p className="text-sm font-bold text-[var(--nv-on-surface)]">
                  {t('chats.userNotOnNova', { target: lookupResult.notFoundTarget })}
                </p>
                <p className="text-xs text-[var(--nv-on-surface-variant)]">
                  {t('chats.inviteToNovaDesc')}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteText);
                      pushToast(t('chats.inviteCopied'), 'success');
                    }}
                  >
                    <Copy className="h-4 w-4" />
                    <span>{t('chats.copyInviteLink')}</span>
                  </Button>
                  {mode === 'phone' && lookupResult.notFoundTarget && (
                    <a
                      href={`sms:${lookupResult.notFoundTarget}?body=${encodeURIComponent(inviteText)}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-container)] px-3.5 text-xs font-semibold text-[var(--nv-on-surface)]"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>{t('chats.inviteViaSms')}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {db.contactSync.enabled && (
          <p className="text-center text-xs text-[var(--nv-success)]">
            {t('chats.syncActiveMatches', { count: db.contactSync.matchedUserIds.length })}
          </p>
        )}

        <ContactProfileSheet
          profile={sheetProfile}
          avatarUrl={novaService.resolveVisibleAvatarUrl(sheetProfile ?? undefined)}
          isBlocked={sheetProfile ? db.blockedUserIds.includes(sheetProfile.id) : false}
          onClose={() => setSheetProfile(null)}
          onStartChat={() => {
            if (!sheetProfile) return;
            const conv = novaService.startOrOpenDirectChat(sheetProfile.id);
            navigate(`/chats/${conv.id}`);
          }}
          onToggleBlock={() => {
            if (!sheetProfile) return;
            const blocked = db.blockedUserIds.includes(sheetProfile.id);
            if (blocked) {
              novaService.unblockUser(sheetProfile.id);
              pushToast(t('settings.userUnblockedToast'), 'info');
            } else {
              novaService.blockUser(sheetProfile.id);
              pushToast(t('chats.userBlockedToast'), 'info');
            }
          }}
          onReport={() => {
            setReportTarget(sheetProfile);
            setSheetProfile(null);
          }}
        />

        <ConfirmDialog
          open={Boolean(reportTarget)}
          title={t('chats.reportUserTitle', { name: reportTarget?.displayName || 'User' })}
          description={t('chats.reportConsentDemo')}
          confirmLabel={t('chats.submitReportEvidence')}
          destructive
          requireReason
          onCancel={() => setReportTarget(null)}
          onConfirm={({ reason }) => {
            if (reportTarget) {
              novaService.submitUserReport({
                targetUserId: reportTarget.id,
                reason,
                excerpt: `Reported profile @${reportTarget.username}`,
              });
              pushToast(t('chats.reportSubmittedToast'), 'success');
            }
            setReportTarget(null);
          }}
        />
      </main>
    </AppShell>
  );
}

export function NewGroupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);

  const [step, setStep] = useState<1 | 2>(1);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [cropSrcFile, setCropSrcFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | undefined>(undefined);

  const people = novaService.searchPeople(query);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || selectedIds.length === 0) return;
    const grp = novaService.createGroupConversation(title, selectedIds, {
      description,
      avatarUrl: avatarPreviewUrl,
    });
    if (avatarFile) {
      await novaService.uploadEncryptedAvatar(avatarFile, { groupId: grp.id });
    }
    pushToast(t('chats.createdGroupToast', { title: grp.title }), 'success');
    navigate(`/groups/${grp.id}`);
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('chats.createGroup')}
        subtitle={step === 1 ? t('chats.newGroupStep1') : t('chats.newGroupStep2')}
        onBack={() => (step === 2 ? setStep(1) : navigate(-1))}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {step === 1 ? (
          <>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder={t('chats.searchPeoplePlaceholder')}
            />
            <div className="flex items-center justify-between rounded-2xl bg-[var(--nv-surface-low)] px-4 py-2.5 text-xs font-semibold">
              <span>{t('chats.selectedMembersCount', { count: selectedIds.length })}</span>
              <Button
                size="sm"
                disabled={selectedIds.length === 0}
                onClick={() => setStep(2)}
              >
                {t('chats.nextStep')}
              </Button>
            </div>
            <div className="space-y-1.5">
              {people.map((person) => {
                const isSelected = selectedIds.includes(person.id);
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() =>
                      setSelectedIds((prev) =>
                        prev.includes(person.id)
                          ? prev.filter((id) => id !== person.id)
                          : [...prev, person.id]
                      )
                    }
                    className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border p-3 text-start transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)]'
                        : 'border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] hover:bg-[var(--nv-surface-low)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        name={person.displayName}
                        color={person.avatarColor}
                        imageUrl={novaService.resolveVisibleAvatarUrl(person)}
                        online={person.online}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{person.displayName}</p>
                        <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                          @{person.username}
                        </bdi>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--nv-primary-container)] text-white">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <form
            onSubmit={handleCreate}
            className="rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4"
          >
            <div className="flex flex-col items-center gap-2">
              <Avatar
                name={title || 'Group'}
                color="#1E40AF"
                imageUrl={avatarPreviewUrl}
                isGroup
                size="xl"
              />
              <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-xs font-semibold cursor-pointer hover:bg-[var(--nv-surface-container)]">
                <Camera className="h-4 w-4 text-[var(--nv-primary)]" />
                <span>{t('chats.uploadGroupPhoto')}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setCropSrcFile(f);
                  }}
                />
              </label>
            </div>

            <TextField
              label={t('chats.groupNameLabel')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('chats.groupNamePlaceholder')}
              required
            />

            <TextField
              label={t('chats.groupDescLabel')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('chats.groupDescPlaceholder')}
            />

            <p className="text-xs text-[var(--nv-on-surface-variant)]">
              {t('chats.selectedMembersCount', { count: selectedIds.length })}
            </p>

            <Button type="submit" disabled={!title.trim()} className="w-full">
              {FEATURE_FLAGS.ENABLE_REAL_E2EE
                ? t('chats.createEncryptedGroup')
                : t('chats.createGroupSubmit')}
            </Button>
          </form>
        )}

        <AvatarCropModal
          file={cropSrcFile}
          onCancel={() => setCropSrcFile(null)}
          onSave={(cropped, preview) => {
            setAvatarFile(cropped);
            setAvatarPreviewUrl(preview);
            setCropSrcFile(null);
          }}
        />
      </main>
    </AppShell>
  );
}

export function ContactSyncPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const matched = db.profiles.filter((p) => db.contactSync.matchedUserIds.includes(p.id));

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('chats.contactSyncPageTitle')} onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">{t('chats.contactSyncPrivacy')}</h2>
            <span className="rounded-md bg-[var(--nv-tertiary-fixed)] px-2.5 py-0.5 text-xs font-bold uppercase text-[var(--nv-on-tertiary-fixed)]">
              {t('auth.optionalBadge')}
            </span>
          </div>
          <p className="text-sm text-[var(--nv-on-surface-variant)]">
            {t('chats.contactSyncPrivacyDesc')}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {!db.contactSync.enabled ? (
              <Button
                onClick={() => {
                  novaService.enableContactSync();
                  pushToast(t('auth.contactSyncEnabledToast'), 'success');
                }}
              >
                {t('chats.enableContactSync')}
              </Button>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" />
                <span>{t('chats.stopSyncDelete')}</span>
              </Button>
            )}
            <Button variant="secondary" onClick={() => navigate('/chats/new')}>
              {t('chats.discoverUsernameInstead')}
            </Button>
          </div>
        </div>

        {db.contactSync.enabled && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('chats.matchedContacts', { count: matched.length })}
            </h3>
            {matched.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-3"
              >
                <div className="flex items-center gap-3">
                  <Avatar
                    name={p.displayName}
                    color={p.avatarColor}
                    imageUrl={novaService.resolveVisibleAvatarUrl(p)}
                    online={p.online}
                  />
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
                  {t('chats.messageBtn')}
                </Button>
              </div>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={confirmDelete}
          title={t('chats.confirmRevokeSyncTitle')}
          description={t('chats.confirmRevokeSyncDesc')}
          confirmLabel={t('chats.deleteUploadedData')}
          destructive
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            novaService.revokeAndDeleteContactSync();
            setConfirmDelete(false);
            pushToast(t('chats.contactSyncRevokedToast'), 'success');
          }}
        />
      </main>
    </AppShell>
  );
}

export function MessageSearchPage() {
  const { t } = useTranslation();
  const { id = 'conv-elena' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const conv = novaService.getConversation(id);
  const results = novaService.searchMessagesInConversation(id, query);

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('chats.searchInChatTitle', { title: conv?.title || t('chats.title') })}
        onBack={() => navigate(`/chats/${id}`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={t('chats.searchMessagesPlaceholder')}
        />
        {!query.trim() ? (
          <p className="text-center text-sm text-[var(--nv-on-surface-variant)] py-8">
            {t('chats.typeKeywordHint')}
          </p>
        ) : results.length === 0 ? (
          <EmptyState
            title={t('chats.noMatchingMessages')}
            description={t('chats.noMatchingMessagesDesc', {
              title: conv?.title || '',
              query,
            })}
          />
        ) : (
          <div className="space-y-2">
            {results.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => navigate(`/chats/${id}?highlight=${m.id}`)}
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

function MediaGridTile({
  message,
  onOpen,
}: {
  message: Message;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const resolvedMediaUrl = useResolvedMediaUrl(message.mediaId, message.mediaUrl);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="overflow-hidden rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] text-start cursor-pointer"
    >
      {message.kind === 'video' ? (
        <div className="relative flex h-36 items-center justify-center bg-slate-900">
          {message.thumbnailUrl ? (
            <img
              src={message.thumbnailUrl}
              alt={message.mediaName || t('chats.media')}
              className="h-36 w-full object-cover opacity-80"
            />
          ) : resolvedMediaUrl ? (
            <video
              src={resolvedMediaUrl}
              muted
              playsInline
              preload="metadata"
              className="h-36 w-full object-cover opacity-80"
            />
          ) : null}
          <Play className="absolute h-8 w-8 text-white drop-shadow" />
        </div>
      ) : resolvedMediaUrl ? (
        <img
          src={resolvedMediaUrl}
          alt={message.mediaName || t('chats.media')}
          className="h-36 w-full object-cover"
        />
      ) : (
        <div className="flex h-36 items-center justify-center bg-[var(--nv-surface-low)]">
          <ImageIcon className="h-8 w-8 text-[var(--nv-outline)]" />
        </div>
      )}
      <p className="truncate p-2 text-xs font-medium">{message.mediaName || message.text}</p>
    </button>
  );
}

function SharedDocRow({ message }: { message: Message }) {
  const { t } = useTranslation();
  const resolvedMediaUrl = useResolvedMediaUrl(message.mediaId, message.mediaUrl);

  return (
    <div className="flex items-center justify-between rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <FileText className="h-5 w-5 shrink-0 text-[var(--nv-primary)]" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{sanitizeFileName(message.mediaName || message.text)}</p>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {message.mediaSize ||
              (FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('chats.encryptedDocLabel') : t('chats.docLabel'))}
          </p>
        </div>
      </div>
      {resolvedMediaUrl ? (
        <a
          href={resolvedMediaUrl}
          download={sanitizeFileName(message.mediaName || 'document')}
          rel="noopener noreferrer"
          aria-label={t('chats.downloadDoc')}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--nv-surface-container)] px-3 text-xs font-semibold text-[var(--nv-primary)]"
        >
          <Download className="h-4 w-4" />
          <span>{t('chats.downloadDoc')}</span>
        </a>
      ) : (
        <span className="text-xs font-semibold text-[var(--nv-primary)]">
          {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('chats.encryptedDocLabel') : t('chats.docLabel')}
        </span>
      )}
    </div>
  );
}

function SharedVoiceRow({ message }: { message: Message }) {
  const { t } = useTranslation();
  const resolvedMediaUrl = useResolvedMediaUrl(message.mediaId, message.mediaUrl);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlay = () => {
    if (!resolvedMediaUrl || !audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      void audioRef.current.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5">
      <div className="flex items-center gap-3 min-w-0">
        {resolvedMediaUrl && (
          <audio
            ref={audioRef}
            src={resolvedMediaUrl}
            onEnded={() => setPlaying(false)}
            onError={() => setPlaying(false)}
            className="hidden"
          />
        )}
        <button
          type="button"
          onClick={togglePlay}
          disabled={!resolvedMediaUrl}
          aria-label={playing ? t('chats.pauseVoice') : t('chats.playVoice')}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--nv-surface-container)] text-[var(--nv-primary)] disabled:opacity-50 cursor-pointer"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{message.senderName}</p>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {t('chats.durationLabel', {
              duration: `0:${String(message.durationSec ?? 12).padStart(2, '0')}`,
            })}
          </p>
        </div>
      </div>
      <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
        {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </bdi>
    </div>
  );
}

export function MediaLinksDocsPage() {
  const { t } = useTranslation();
  const { id = 'conv-elena' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'media' | 'links' | 'docs' | 'voice'>('media');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const conv = novaService.getConversation(id);
  const messages = novaService.getMessages(id);

  const media = messages.filter((m) => (m.kind === 'image' || m.kind === 'video') && !m.deletedForAllAt);
  const docs = messages.filter((m) => m.kind === 'document' && !m.deletedForAllAt);
  const voice = messages.filter((m) => m.kind === 'voice' && !m.deletedForAllAt);
  const links = messages
    .filter((m) => !m.deletedForAllAt)
    .flatMap((m) => extractUrls(m.text).map((url) => ({ id: `${m.id}-${url}`, url, senderName: m.senderName, createdAt: m.createdAt })));

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('chats.mediaDocsVoiceTitle', { title: conv?.title || t('chats.title') })}
        onBack={() => navigate(-1)}
      />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Tabs
          active={tab}
          onChange={setTab}
          items={[
            { id: 'media', label: t('chats.mediaTab', { count: media.length }) },
            { id: 'links', label: t('chats.linksTab', { count: links.length }) },
            { id: 'docs', label: t('chats.docsTab', { count: docs.length }) },
            { id: 'voice', label: t('chats.voiceTab', { count: voice.length }) },
          ]}
        />

        {!FEATURE_FLAGS.ENABLE_REAL_E2EE && (
          <p className="rounded-xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] px-3.5 py-2.5 text-xs text-[var(--nv-on-surface-variant)]">
            {t('chats.mediaDemoEncryptionNote')}
          </p>
        )}

        {tab === 'media' &&
          (media.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((m, idx) => (
                <MediaGridTile key={m.id} message={m} onOpen={() => setLightboxIdx(idx)} />
              ))}
            </div>
          ) : (
            <EmptyState title={t('chats.noSharedMedia')} description={t('chats.noSharedMediaDesc')} />
          ))}

        {tab === 'links' &&
          (links.length ? (
            <div className="space-y-2">
              {links.map((lk) => (
                <a
                  key={lk.id}
                  href={lk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5 hover:bg-[var(--nv-surface-low)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Link2 className="h-5 w-5 shrink-0 text-[var(--nv-primary)]" />
                    <div className="min-w-0">
                      <bdi dir="ltr" className="block truncate font-mono-code text-xs font-bold text-[var(--nv-primary)]">
                        {lk.url}
                      </bdi>
                      <p className="text-[11px] text-[var(--nv-on-surface-variant)]">{lk.senderName}</p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-[var(--nv-outline)]" />
                </a>
              ))}
            </div>
          ) : (
            <EmptyState title={t('chats.noSharedLinks')} description={t('chats.noSharedLinksDesc')} />
          ))}

        {tab === 'docs' &&
          (docs.length ? (
            <div className="space-y-2">
              {docs.map((m) => (
                <SharedDocRow key={m.id} message={m} />
              ))}
            </div>
          ) : (
            <EmptyState title={t('chats.noSharedDocs')} description={t('chats.noSharedDocsDesc')} />
          ))}

        {tab === 'voice' &&
          (voice.length ? (
            <div className="space-y-2">
              {voice.map((m) => (
                <SharedVoiceRow key={m.id} message={m} />
              ))}
            </div>
          ) : (
            <EmptyState title={t('chats.noVoiceNotes')} description={t('chats.noVoiceNotesDesc')} />
          ))}

        <MediaLightboxModal
          items={media}
          activeIndex={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onSelectIndex={setLightboxIdx}
        />
      </main>
    </AppShell>
  );
}

export function GroupInfoPage() {
  const { t } = useTranslation();
  const { id = 'conv-design-team' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const conv = db.conversations.find((c) => c.id === id);
  const [title, setTitle] = useState(conv?.title || '');
  const [description, setDescription] = useState(conv?.description || '');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!conv) {
    return (
      <AppShell hideBottomNav>
        <PageTopBar title={t('chats.groupInfoTitle')} onBack={() => navigate('/chats')} />
        <EmptyState title={t('chats.groupNotFound')} description={t('chats.groupNotFoundDesc')} />
      </AppShell>
    );
  }

  const canEditInfo = canPerformGroupAction(conv, db.me.id, 'edit_info');
  const canAddMember = canPerformGroupAction(conv, db.me.id, 'add_member');
  const canDeleteGroup = canPerformGroupAction(conv, db.me.id, 'delete_group');
  const myRole = conv.members.find((m) => m.userId === db.me.id)?.role ?? 'member';
  const isOwnerOrAdmin = myRole === 'owner' || myRole === 'admin';

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('chats.groupInfoTitle')}
        onBack={() => navigate(`/groups/${conv.id}`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 text-center space-y-3">
          <div className="flex justify-center">
            <Avatar
              name={conv.title}
              color={conv.avatarColor}
              imageUrl={conv.avatarUrl}
              isGroup
              size="xl"
            />
          </div>

          {canEditInfo && (
            <div className="flex justify-center gap-2">
              <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-xs font-semibold cursor-pointer hover:bg-[var(--nv-surface-container)]">
                <Camera className="h-4 w-4 text-[var(--nv-primary)]" />
                <span>{t('chats.changePhoto')}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setCropFile(f);
                  }}
                />
              </label>
              {conv.avatarUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    novaService.removeGroupAvatar(conv.id);
                    pushToast(t('chats.photoRemovedToast'), 'info');
                  }}
                >
                  {t('chats.removePhoto')}
                </Button>
              )}
            </div>
          )}

          <div className="mx-auto max-w-md space-y-2 text-start">
            <input
              type="text"
              disabled={!canEditInfo}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label={t('chats.groupNameLabel')}
              className="min-h-[44px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-bold disabled:opacity-60"
            />
            <textarea
              rows={2}
              disabled={!canEditInfo}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('chats.groupDescPlaceholder')}
              aria-label={t('chats.groupDescLabel')}
              className="w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3 text-xs disabled:opacity-60"
            />
            {canEditInfo && (
              <Button
                size="sm"
                className="w-full"
                onClick={() => {
                  const res = novaService.updateGroupInfo(conv.id, { title, description });
                  pushToast(
                    res.ok ? t('chats.groupTitleUpdated') : res.error || 'Error',
                    res.ok ? 'success' : 'danger'
                  );
                }}
              >
                {t('app.save')}
              </Button>
            )}
          </div>

          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {t('chats.groupParticipants', { count: conv.members.length })}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {canAddMember && (
              <Button size="sm" onClick={() => navigate(`/groups/${conv.id}/invite`)}>
                <Link2 className="h-4 w-4" />
                <span>{t('chats.inviteLinkQr')}</span>
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => navigate(`/chats/${conv.id}/media`)}>
              {t('chats.mediaDocsBtn')}
            </Button>
          </div>
        </div>

        <EncryptionBanner />

        {isOwnerOrAdmin && (
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Shield className="h-4 w-4 text-[var(--nv-primary)]" /> {t('chats.groupPermissions')}
            </h2>
            <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-medium">{t('chats.onlyAdminsSend')}</span>
              <input
                type="checkbox"
                checked={Boolean(conv.onlyAdminsCanSend)}
                onChange={(e) =>
                  novaService.updateGroupInfo(conv.id, { onlyAdminsCanSend: e.target.checked })
                }
                className="h-5 w-5 accent-[var(--nv-primary)]"
              />
            </label>
            <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-medium">{t('chats.onlyAdminsAdd')}</span>
              <input
                type="checkbox"
                checked={Boolean(conv.onlyAdminsCanAdd ?? true)}
                onChange={(e) =>
                  novaService.updateGroupInfo(conv.id, { onlyAdminsCanAdd: e.target.checked })
                }
                className="h-5 w-5 accent-[var(--nv-primary)]"
              />
            </label>
            <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-medium">{t('chats.onlyAdminsEdit')}</span>
              <input
                type="checkbox"
                checked={Boolean(conv.onlyAdminsCanEditInfo ?? true)}
                onChange={(e) =>
                  novaService.updateGroupInfo(conv.id, { onlyAdminsCanEditInfo: e.target.checked })
                }
                className="h-5 w-5 accent-[var(--nv-primary)]"
              />
            </label>
          </div>
        )}

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{t('chats.membersTitle', { count: conv.members.length })}</h2>
            {canAddMember && (
              <button
                type="button"
                onClick={() => navigate(`/groups/${conv.id}/invite`)}
                className="text-xs font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
              >
                {t('chats.addMember')}
              </button>
            )}
          </div>
          {conv.members.map((m) => {
            const p = db.profiles.find((u) => u.id === m.userId);
            if (!p) return null;
            const canPromoteDemote = canPerformGroupAction(conv, db.me.id, 'change_role', m.userId);
            const canRemove =
              m.userId !== db.me.id && canPerformGroupAction(conv, db.me.id, 'remove_member', m.userId);
            return (
              <div key={m.userId} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    name={p.displayName}
                    color={p.avatarColor}
                    imageUrl={novaService.resolveVisibleAvatarUrl(p)}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-bold">{p.displayName}</p>
                    <p className="text-[11px] uppercase font-semibold text-[var(--nv-primary)]">
                      {m.role}
                    </p>
                  </div>
                </div>
                {(canPromoteDemote || canRemove) && (
                  <div className="flex gap-1">
                    {canPromoteDemote && (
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
                        {m.role === 'admin' ? t('chats.demote') : t('chats.makeAdmin')}
                      </Button>
                    )}
                    {canRemove && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => novaService.removeGroupMember(conv.id, m.userId)}
                      >
                        {t('app.remove')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="flex-1 text-[var(--nv-danger)]"
            onClick={() => setConfirmLeave(true)}
          >
            <LogOut className="h-4 w-4" />
            <span>{t('chats.leaveGroup')}</span>
          </Button>
          {canDeleteGroup && (
            <Button
              variant="destructive"
              className="flex-1"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-4 w-4" />
              <span>{t('chats.deleteGroup')}</span>
            </Button>
          )}
        </div>

        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onSave={async (cropped) => {
            const res = await novaService.uploadEncryptedAvatar(cropped, { groupId: conv.id });
            setCropFile(null);
            pushToast(
              res.ok ? t('chats.photoUpdatedToast') : t('chats.uploadFailedToast'),
              res.ok ? 'success' : 'danger'
            );
          }}
        />

        <ConfirmDialog
          open={confirmLeave}
          title={t('chats.leaveGroupTitle')}
          description={t('chats.leaveGroupDesc')}
          confirmLabel={t('chats.leaveGroup')}
          destructive
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => {
            novaService.leaveGroup(conv.id);
            setConfirmLeave(false);
            pushToast(t('chats.leftGroupToast'), 'info');
            navigate('/chats');
          }}
        />

        <ConfirmDialog
          open={confirmDelete}
          title={t('chats.deleteGroupTitle')}
          description={t('chats.deleteGroupDesc')}
          confirmLabel={t('chats.deleteGroup')}
          destructive
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            novaService.deleteGroup(conv.id);
            setConfirmDelete(false);
            pushToast(t('chats.deletedGroupToast'), 'info');
            navigate('/chats');
          }}
        />
      </main>
    </AppShell>
  );
}

export function GroupInvitePage() {
  const { t } = useTranslation();
  const { id = 'conv-design-team' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [lookupInput, setLookupInput] = useState('');
  const [lookupStatus, setLookupStatus] = useState<{
    message?: string;
    detail?: string;
    isError?: boolean;
    notFound?: boolean;
    foundProfile?: Profile;
  }>({});

  const conv = db.conversations.find((c) => c.id === id);
  if (!conv) return null;

  const inviteUrl = `https://novachat.app/join/${conv.inviteCode || 'NOVA-GROUP'}`;
  const candidates = db.profiles.filter(
    (p) => !conv.members.some((m) => m.userId === p.id)
  );
  const canResetInvite = canPerformGroupAction(conv, db.me.id, 'reset_invite');
  const canAdd = canPerformGroupAction(conv, db.me.id, 'add_member');

  const runLookupAndFind = async () => {
    const raw = lookupInput.trim();
    if (!raw) return;
    const isPhoneLike = /^[+\d\s()-]{6,}$/.test(raw);
    if (isPhoneLike) {
      const parsed = normalizeE164Phone('+92', raw);
      if (!parsed.valid) {
        setLookupStatus({ message: t('chats.invalidE164Error'), isError: true });
        return;
      }
      const res = await novaService.lookupByPhone('+92', raw);
      if (!res.ok) {
        const msg = res.error || t('chats.lookupFailedToast');
        pushToast(msg, 'danger');
        setLookupStatus({ message: msg, detail: res.detail, isError: true });
        return;
      }
      if (res.profile) {
        setLookupStatus({ foundProfile: res.profile });
      } else {
        setLookupStatus({ notFound: true, message: t('chats.userNotOnNovaInvite') });
      }
      return;
    }

    const userCheck = validateUsernameInput(raw);
    if (!userCheck.valid) {
      setLookupStatus({ message: t('auth.usernameHint'), isError: true });
      return;
    }
    const res = await novaService.lookupByUsername(raw);
    if (!res.ok) {
      const msg = res.error || t('chats.lookupFailedToast');
      pushToast(msg, 'danger');
      setLookupStatus({ message: msg, detail: res.detail, isError: true });
    } else if (res.profile) {
      setLookupStatus({ foundProfile: res.profile });
    } else {
      setLookupStatus({ notFound: true, message: t('chats.userNotOnNovaInvite') });
    }
  };

  const handleLookupAndFind = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookupAndFind();
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar
        title={t('chats.groupInviteTitle')}
        onBack={() => navigate(`/groups/${conv.id}/info`)}
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 text-center space-y-4">
          <div className="mx-auto inline-flex items-center justify-center rounded-2xl border border-[var(--nv-outline-variant)] bg-white p-2 shadow-xs">
            <QrMatrixSvg value={inviteUrl} size={148} />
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
                pushToast(t('chats.inviteCopied'), 'success');
              }}
            >
              <Copy className="h-4 w-4" />
              <span>{t('chats.copyLink')}</span>
            </Button>
            {canResetInvite && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  novaService.resetGroupInviteCode(conv.id);
                  pushToast(t('chats.inviteResetToast'), 'info');
                }}
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t('chats.resetLink')}</span>
              </Button>
            )}
          </div>
        </div>

        {canAdd && (
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-3">
            <h2 className="text-sm font-bold">{t('chats.addByPhoneOrUsernameTitle')}</h2>
            <form onSubmit={handleLookupAndFind} className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="+92 300 5550199 / @username"
                className="min-h-[48px] flex-1 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm"
              />
              <Button type="submit" size="sm">
                {t('nav.search')}
              </Button>
            </form>

            {lookupStatus.message && (
              <div
                className={`rounded-xl p-3 text-xs space-y-2 ${
                  lookupStatus.isError
                    ? 'border border-red-500/40 bg-red-500/10'
                    : 'bg-[var(--nv-surface-low)]'
                }`}
              >
                <p
                  className={`font-semibold ${
                    lookupStatus.isError ? 'text-[var(--nv-danger)]' : 'text-[var(--nv-on-surface)]'
                  }`}
                >
                  {lookupStatus.message}
                </p>
                {lookupStatus.detail && (
                  <p className="break-all rounded-lg bg-black/10 px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--nv-on-surface-variant)]">
                    {t('chats.technicalDetail')}: {lookupStatus.detail}
                  </p>
                )}
                {lookupStatus.isError && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void runLookupAndFind()}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t('ai.retry')}</span>
                    </Button>
                    <Link
                      to="/settings/system-status"
                      className="inline-flex min-h-[36px] items-center rounded-xl px-2 text-xs font-bold text-[var(--nv-primary)] underline"
                    >
                      {t('settings.systemStatusTitle')}
                    </Link>
                  </div>
                )}
                {lookupStatus.notFound && (
                  <Button
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteUrl);
                      pushToast(t('chats.inviteCopied'), 'success');
                    }}
                  >
                    <Copy className="h-4 w-4" />
                    <span>{t('chats.inviteByLinkBtn')}</span>
                  </Button>
                )}
              </div>
            )}

            {lookupStatus.foundProfile && (
              <div className="flex items-center justify-between rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    name={lookupStatus.foundProfile.displayName}
                    color={lookupStatus.foundProfile.avatarColor}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-bold">{lookupStatus.foundProfile.displayName}</p>
                    <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                      @{lookupStatus.foundProfile.username}
                    </bdi>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    const res = novaService.addGroupMember(conv.id, lookupStatus.foundProfile!.id);
                    if (res.ok) {
                      pushToast(
                        t('chats.addedToGroupToast', { name: lookupStatus.foundProfile!.displayName }),
                        'success'
                      );
                      setLookupStatus({});
                      setLookupInput('');
                    } else {
                      pushToast(res.error || 'Error', 'danger');
                    }
                  }}
                >
                  {t('app.add')}
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <h2 className="text-sm font-bold">{t('chats.addPeopleTo', { title: conv.title })}</h2>
          {candidates.length === 0 ? (
            <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('chats.allContactsInGroup')}</p>
          ) : (
            candidates.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    name={p.displayName}
                    color={p.avatarColor}
                    imageUrl={novaService.resolveVisibleAvatarUrl(p)}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-bold">{p.displayName}</p>
                    <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                      @{p.username}
                    </bdi>
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={!canAdd}
                  onClick={() => {
                    const res = novaService.addGroupMember(conv.id, p.id);
                    pushToast(
                      res.ok ? t('chats.addedToGroupToast', { name: p.displayName }) : res.error || 'Error',
                      res.ok ? 'success' : 'danger'
                    );
                  }}
                >
                  {t('app.add')}
                </Button>
              </div>
            ))
          )}
        </div>
      </main>
    </AppShell>
  );
}

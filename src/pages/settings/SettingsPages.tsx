import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Camera,
  ChevronRight,
  Download,
  Globe,
  HelpCircle,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Shield,
  Sparkles,
  Trash2,
  User,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Avatar,
  Button,
  LanguageSwitcher,
  PageTopBar,
  TextField,
  ThemeToggle,
} from '@/src/components/common/CoreUI';
import {
  ConfirmDialog,
  ErrorState,
  OfflineBanner,
  PermissionDeniedState,
} from '@/src/components/common/StatesAndModals';
import { AvatarCropModal } from '@/src/components/chat/MediaAndVoiceModals';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export function SettingsHomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const signOut = useAppStore((s) => s.signOut);
  const offlineSimulated = useAppStore((s) => s.offlineSimulated);
  const setOfflineSimulated = useAppStore((s) => s.setOfflineSimulated);

  const items = [
    { to: '/settings/profile', icon: User, label: t('settings.profile'), desc: `@${db.me.username} • ${db.me.phone || db.me.email}` },
    { to: '/settings/privacy', icon: Lock, label: t('settings.privacy'), desc: `${t('settings.readReceipts')}: ${db.privacy.readReceipts ? t('app.yes') : t('app.no')}` },
    {
      to: '/settings/security',
      icon: Shield,
      label: t('settings.security'),
      desc: FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.securityDescE2ee') : t('settings.securityDescDemo'),
    },
    { to: '/settings/devices', icon: Laptop, label: t('settings.devices'), desc: t('settings.devicesDesc', { count: db.devices.length }) },
    {
      to: '/settings/two-step',
      icon: KeyRound,
      label: t('settings.twoStep'),
      desc: db.twoStep.enabled ? t('settings.twoStepActiveDesc') : t('settings.twoStepDisabledDesc'),
    },
    { to: '/settings/notifications', icon: Bell, label: t('settings.notifications'), desc: t('settings.notificationsDesc') },
    { to: '/settings/ai', icon: Sparkles, label: t('settings.ai'), desc: t('settings.aiDesc') },
    { to: '/settings/system-status', icon: Activity, label: t('settings.systemStatusTitle'), desc: t('settings.systemStatusDesc') },
    { to: '/settings/help', icon: HelpCircle, label: t('settings.help'), desc: t('settings.helpDesc') },
    { to: '/settings/delete-account', icon: Trash2, label: t('settings.deleteAccount'), desc: t('settings.deleteAccountDesc') },
  ];

  return (
    <AppShell>
      <OfflineBanner />
      <PageTopBar title={t('settings.title')} />

      <main className="mx-auto max-w-4xl space-y-5 p-4">
        {/* Profile Card */}
        <button
          type="button"
          onClick={() => navigate('/settings/profile')}
          className="flex w-full items-center justify-between gap-4 rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 text-start shadow-xs hover:bg-[var(--nv-surface-low)] cursor-pointer"
        >
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={db.me.displayName} color={db.me.avatarColor} imageUrl={db.me.avatarUrl} online size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[var(--nv-on-surface)]">{db.me.displayName}</h2>
              <p className="truncate text-xs font-mono-code text-[var(--nv-primary)]">
                <bdi dir="ltr">@{db.me.username}</bdi>
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--nv-on-surface-variant)]">{db.me.about}</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--nv-outline)] rtl:rotate-180" />
        </button>

        {/* Instant Language & Appearance */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              <Globe className="h-4 w-4 text-[var(--nv-primary)]" />
              <span>{t('settings.language')}</span>
            </div>
            <LanguageSwitcher />
          </div>

          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('settings.appearanceTheme')}
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Settings Menu */}
        <div className="rounded-3xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] divide-y divide-[var(--nv-outline-variant)]/40">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--nv-surface-low)] cursor-pointer first:rounded-t-3xl last:rounded-b-3xl"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--nv-on-surface)]">{item.label}</p>
                    <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">{item.desc}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--nv-outline)] rtl:rotate-180" />
              </button>
            );
          })}
        </div>

        {/* Global State Simulators & Sign Out */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-low)] p-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setOfflineSimulated(!offlineSimulated)}
            >
              <WifiOff className="h-4 w-4" />
              <span>{offlineSimulated ? t('settings.goOnline') : t('settings.simulateOffline')}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/states/permission-denied')}>
              {t('settings.permissionDeniedState')}
            </Button>
          </div>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              void novaService.signOutFromBackend();
              signOut();
              navigate('/welcome');
            }}
          >
            <LogOut className="h-4 w-4" />
            <span>{t('settings.signOut')}</span>
          </Button>
        </div>
      </main>
    </AppShell>
  );
}

export function ProfileAccountSettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState(db.me.displayName);
  const [username, setUsername] = useState(db.me.username);
  const [about, setAbout] = useState(db.me.about);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const check = novaService.checkUsernameAvailability(username);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.profile')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={displayName} color={db.me.avatarColor} imageUrl={db.me.avatarUrl} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-base font-bold">{displayName}</p>
              <bdi dir="ltr" className="block truncate text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                {db.me.phone} • {db.me.email}
              </bdi>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) setCropFile(file);
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => photoInputRef.current?.click()}>
              <Camera className="h-4 w-4" />
              <span>{t('settings.changePhoto')}</span>
            </Button>
            {db.me.avatarUrl && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  novaService.removeMyAvatar();
                  pushToast(t('chats.photoRemovedToast'), 'info');
                }}
              >
                {t('chats.removePhoto')}
              </Button>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!check.valid || !check.available) return;
            novaService.updateMyProfile({ displayName, username, about });
            pushToast(t('settings.profileUpdatedToast'), 'success');
          }}
          className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4"
        >
          <TextField label={t('auth.displayName')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <TextField
            label={t('auth.username')}
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            error={!check.valid ? t('auth.usernameHint') : !check.available ? t('auth.usernameTaken') : null}
          />
          <TextField label={t('auth.aboutLabel')} value={about} onChange={(e) => setAbout(e.target.value)} />
          <Button type="submit" className="w-full">{t('settings.saveProfile')}</Button>
        </form>
      </main>

      <AvatarCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onSave={async (croppedFile) => {
          const res = await novaService.uploadEncryptedAvatar(croppedFile, 'me');
          setCropFile(null);
          if (res.ok) {
            pushToast(t('settings.photoUpdatedToast'), 'success');
          } else {
            pushToast(t('chats.fileTooLargeAvatar'), 'danger');
          }
        }}
      />
    </AppShell>
  );
}

export function PrivacySettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.privacy')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-[var(--nv-on-surface-variant)] mb-1.5">
              {t('settings.lastSeenWho')}
            </label>
            <select
              value={db.privacy.lastSeen}
              onChange={(e) =>
                novaService.updatePrivacy({ lastSeen: e.target.value as typeof db.privacy.lastSeen })
              }
              className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-semibold"
            >
              <option value="everyone">{t('settings.everyone')}</option>
              <option value="contacts">{t('settings.contacts')}</option>
              <option value="nobody">{t('settings.nobody')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[var(--nv-on-surface-variant)] mb-1.5">
              {t('settings.photoWho')}
            </label>
            <select
              value={db.privacy.photo}
              onChange={(e) =>
                novaService.updatePrivacy({ photo: e.target.value as typeof db.privacy.photo })
              }
              className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-semibold"
            >
              <option value="everyone">{t('settings.everyone')}</option>
              <option value="contacts">{t('settings.contacts')}</option>
              <option value="nobody">{t('settings.nobody')}</option>
            </select>
          </div>

          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-bold">{t('settings.readReceipts')}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.readReceiptsDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={db.privacy.readReceipts}
              onChange={(e) => novaService.updatePrivacy({ readReceipts: e.target.checked })}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>

          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-bold">{t('settings.discoverByPhone')}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.discoverByPhoneDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={db.privacy.discoverableByPhone}
              onChange={(e) => novaService.updatePrivacy({ discoverableByPhone: e.target.checked })}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>

          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-bold">{t('settings.lockScreenPreview')}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.lockScreenPreviewDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={db.privacy.lockScreenPreview}
              onChange={(e) => novaService.updatePrivacy({ lockScreenPreview: e.target.checked })}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">{t('chats.contactSyncPageTitle')}</p>
            <p className="text-xs text-[var(--nv-on-surface-variant)]">
              {db.contactSync.enabled
                ? t('chats.syncActiveMatches', { count: db.contactSync.syncedHashesCount })
                : t('settings.twoStepDisabledDesc')}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/chats/new/contacts')}>
            {t('settings.manageRevoke')}
          </Button>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <p className="text-sm font-bold">{t('settings.blockedUsers', { count: db.blockedUserIds.length })}</p>
          {db.blockedUserIds.length === 0 ? (
            <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.noBlocked')}</p>
          ) : (
            db.blockedUserIds.map((uid) => {
              const u = db.profiles.find((p) => p.id === uid);
              return (
                <div key={uid} className="flex items-center justify-between rounded-xl bg-[var(--nv-surface-low)] p-2.5">
                  <span className="text-sm font-semibold">{u?.displayName || uid}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      novaService.unblockUser(uid);
                      pushToast(t('settings.userUnblockedToast'), 'info');
                    }}
                  >
                    {t('settings.unblock')}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </main>
    </AppShell>
  );
}

export function NotificationsAppearancePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.notifAppearanceTitle')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3">
          <h2 className="text-sm font-bold">{t('settings.appearance')}</h2>
          <ThemeToggle />
          <h2 className="pt-2 text-sm font-bold">{t('settings.languageInstant')}</h2>
          <LanguageSwitcher />
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3">
          <h2 className="text-sm font-bold">{t('settings.notifControls')}</h2>
          <label className="flex min-h-[48px] items-center justify-between cursor-pointer">
            <span className="text-sm font-medium">{t('settings.hideLockPreview')}</span>
            <input
              type="checkbox"
              checked={db.notifications.hidePreviewOnLockScreen}
              onChange={(e) =>
                novaService.updateNotifications({ hidePreviewOnLockScreen: e.target.checked })
              }
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
          <label className="flex min-h-[48px] items-center justify-between cursor-pointer">
            <span className="text-sm font-medium">{t('settings.messageNotifs')}</span>
            <input
              type="checkbox"
              checked={db.notifications.messageNotifications}
              onChange={(e) =>
                novaService.updateNotifications({ messageNotifications: e.target.checked })
              }
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
          <label className="flex min-h-[48px] items-center justify-between cursor-pointer">
            <span className="text-sm font-medium">{t('settings.groupNotifs')}</span>
            <input
              type="checkbox"
              checked={db.notifications.groupNotifications}
              onChange={(e) =>
                novaService.updateNotifications({ groupNotifications: e.target.checked })
              }
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <h2 className="text-sm font-bold">
            {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.localCacheE2eeTitle') : t('settings.localCacheTitle')}
          </h2>
          <div className="flex justify-between text-xs">
            <span>{FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.mediaCacheE2eeLabel') : t('settings.mediaCacheLabel')}</span>
            <bdi dir="ltr" className="font-mono-code font-bold">14.2 MB</bdi>
          </div>
          <div className="flex justify-between text-xs">
            <span>{t('settings.cipherKeysLabel')}</span>
            <bdi dir="ltr" className="font-mono-code font-bold">128 KB</bdi>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

export function HelpSupportPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);
  const [issue, setIssue] = useState('');

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.helpSupportTitle')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h2 className="text-base font-bold">{t('settings.reportProblemTitle')}</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.reportProblemE2eeDesc') : t('settings.reportProblemDemoDesc')}
          </p>
          <textarea
            rows={4}
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder={t('settings.describeIssue')}
            className="w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3 text-sm"
          />
          <Button
            onClick={() => {
              if (!issue.trim()) return;
              setIssue('');
              pushToast(t('settings.supportSubmittedToast'), 'success');
            }}
          >
            {t('settings.submitSupport')}
          </Button>
        </div>
      </main>
    </AppShell>
  );
}

export function DeleteAccountPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signOut = useAppStore((s) => s.signOut);
  const pushToast = useAppStore((s) => s.pushToast);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const exportJson = () => {
    const json = novaService.exportMyDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nova-chat-account-export.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast(t('settings.exportedToast'), 'success');
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.deleteAccount')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h2 className="text-base font-bold">{t('settings.exportAccountMeta')}</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {t('settings.exportAccountDesc')}
          </p>
          <Button variant="secondary" onClick={exportJson}>
            <Download className="h-4 w-4" />
            <span>{t('settings.downloadJson')}</span>
          </Button>
        </div>

        <div className="rounded-2xl border border-red-500/40 bg-red-500/5 p-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--nv-danger)]">{t('settings.deleteAccountHeading')}</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.deleteAccountWarnE2ee') : t('settings.deleteAccountWarnDemo')}
          </p>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            <span>{t('settings.deleteAccountBtn')}</span>
          </Button>
        </div>

        <ConfirmDialog
          open={confirmOpen}
          title={t('settings.confirmDeleteTitle')}
          description={t('settings.confirmDeleteDesc')}
          confirmLabel={t('settings.deleteConfirmBtn')}
          destructive
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            novaService.deleteAccount();
            signOut();
            setConfirmOpen(false);
            navigate('/welcome');
          }}
        />
      </main>
    </AppShell>
  );
}

export function GlobalStatePage({ kind }: { kind: 'offline' | 'permission-denied' | 'error' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <AppShell>
      <PageTopBar title={t('settings.systemStateTitle')} onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl p-6">
        {kind === 'offline' && (
          <div className="space-y-4">
            <OfflineBanner />
            <ErrorState
              title={t('states.offlineTitle')}
              description={t('states.offlineDesc')}
              onRetry={() => navigate('/chats')}
            />
          </div>
        )}
        {kind === 'permission-denied' && (
          <PermissionDeniedState
            kind="camera"
            onRetry={() => navigate('/chats')}
            onBack={() => navigate('/chats')}
          />
        )}
        {kind === 'error' && <ErrorState onRetry={() => navigate('/chats')} />}
      </main>
    </AppShell>
  );
}

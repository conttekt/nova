import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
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
    { to: '/settings/privacy', icon: Lock, label: t('settings.privacy'), desc: `Last seen: ${db.privacy.lastSeen} • Read receipts ${db.privacy.readReceipts ? 'On' : 'Off'}` },
    { to: '/settings/security', icon: Shield, label: t('settings.security'), desc: 'Safety Number QR & E2EE key directory' },
    { to: '/settings/devices', icon: Laptop, label: t('settings.devices'), desc: `${db.devices.length} linked sessions` },
    { to: '/settings/two-step', icon: KeyRound, label: t('settings.twoStep'), desc: db.twoStep.enabled ? 'Active • 6-digit PIN & Recovery' : 'Disabled' },
    { to: '/settings/notifications', icon: Bell, label: t('settings.notifications'), desc: 'Appearance, lock screen preview & storage' },
    { to: '/settings/ai', icon: Sparkles, label: t('settings.ai'), desc: 'Optional assistant & selected-only data controls' },
    { to: '/settings/help', icon: HelpCircle, label: t('settings.help'), desc: 'Help center & report a problem' },
    { to: '/settings/delete-account', icon: Trash2, label: t('settings.deleteAccount'), desc: 'Export JSON archive or delete account' },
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
            <Avatar name={db.me.displayName} color={db.me.avatarColor} online size="lg" />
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
              Appearance Theme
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
              <span>{offlineSimulated ? 'Go Online' : 'Simulate Offline'}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/states/permission-denied')}>
              Permission Denied State
            </Button>
          </div>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              signOut();
              navigate('/welcome');
            }}
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </Button>
        </div>
      </main>
    </AppShell>
  );
}

export function ProfileAccountSettingsPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState(db.me.displayName);
  const [username, setUsername] = useState(db.me.username);
  const [about, setAbout] = useState(db.me.about);
  const check = novaService.checkUsernameAvailability(username);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Profile & Account" onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <div className="flex items-center gap-4 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4">
          <Avatar name={displayName} color={db.me.avatarColor} size="lg" />
          <div>
            <p className="text-base font-bold">{displayName}</p>
            <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
              {db.me.phone} • {db.me.email}
            </bdi>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!check.valid || !check.available) return;
            novaService.updateMyProfile({ displayName, username, about });
            pushToast('Profile updated', 'success');
          }}
          className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4"
        >
          <TextField label="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <TextField
            label="Username"
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            error={!check.valid ? 'Invalid username format' : !check.available ? 'Username already taken' : null}
          />
          <TextField label="About" value={about} onChange={(e) => setAbout(e.target.value)} />
          <Button type="submit" className="w-full">Save Profile Changes</Button>
        </form>
      </main>
    </AppShell>
  );
}

export function PrivacySettingsPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Privacy & Visibility" onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-[var(--nv-on-surface-variant)] mb-1.5">
              Who can see my Last Seen
            </label>
            <select
              value={db.privacy.lastSeen}
              onChange={(e) =>
                novaService.updatePrivacy({ lastSeen: e.target.value as typeof db.privacy.lastSeen })
              }
              className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-sm font-semibold"
            >
              <option value="everyone">Everyone</option>
              <option value="contacts">My Contacts</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>

          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-bold">Read Receipts</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">If turned off, you also won’t see read receipts from others.</p>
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
              <p className="text-sm font-bold">Discoverable by Phone Number</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">Allow verified contacts to look up your profile by phone hash.</p>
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
              <p className="text-sm font-bold">Show Message Preview on Lock Screen</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">Off by default for privacy.</p>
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
            <p className="text-sm font-bold">Optional Contact Sync</p>
            <p className="text-xs text-[var(--nv-on-surface-variant)]">
              {db.contactSync.enabled
                ? `Enabled (${db.contactSync.syncedHashesCount} hashed entries)`
                : 'Not enabled'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/chats/new/contacts')}>
            Manage / Revoke
          </Button>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <p className="text-sm font-bold">Blocked Users ({db.blockedUserIds.length})</p>
          {db.blockedUserIds.length === 0 ? (
            <p className="text-xs text-[var(--nv-on-surface-variant)]">You have not blocked any accounts.</p>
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
                      pushToast('User unblocked', 'info');
                    }}
                  >
                    Unblock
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
  const navigate = useNavigate();
  const db = useNovaDb();

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Notifications, Appearance & Storage" onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3">
          <h2 className="text-sm font-bold">Appearance</h2>
          <ThemeToggle />
          <h2 className="pt-2 text-sm font-bold">Language (Instant Switch)</h2>
          <LanguageSwitcher />
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-3">
          <h2 className="text-sm font-bold">Notification Controls</h2>
          <label className="flex min-h-[48px] items-center justify-between cursor-pointer">
            <span className="text-sm font-medium">Hide message text on lock screen</span>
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
            <span className="text-sm font-medium">Message Notifications</span>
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
            <span className="text-sm font-medium">Group Notifications</span>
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
          <h2 className="text-sm font-bold">Local Encrypted Cache & Storage</h2>
          <div className="flex justify-between text-xs">
            <span>Encrypted Media Cache</span>
            <span className="font-mono-code font-bold">14.2 MB</span>
          </div>
          <div className="flex justify-between text-xs">
            <span>Local Cipher Keys & Sessions</span>
            <span className="font-mono-code font-bold">128 KB</span>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

export function HelpSupportPage() {
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);
  const [issue, setIssue] = useState('');

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Help & Support" onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h2 className="text-base font-bold">Report a Technical Problem</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            Support diagnostics never include message plaintext or private encryption keys.
          </p>
          <textarea
            rows={4}
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder="Describe what happened..."
            className="w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3 text-sm"
          />
          <Button
            onClick={() => {
              if (!issue.trim()) return;
              setIssue('');
              pushToast('Support ticket submitted without private keys', 'success');
            }}
          >
            Submit Support Request
          </Button>
        </div>
      </main>
    </AppShell>
  );
}

export function DeleteAccountPage() {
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
    pushToast('Account metadata exported as JSON', 'success');
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="Export Data & Delete Account" onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h2 className="text-base font-bold">Export Account Metadata</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            Download a JSON archive of your profile, privacy settings, and device identifiers.
          </p>
          <Button variant="secondary" onClick={exportJson}>
            <Download className="h-4 w-4" />
            <span>Download My Data (JSON)</span>
          </Button>
        </div>

        <div className="rounded-2xl border border-red-500/40 bg-red-500/5 p-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--nv-danger)]">Delete NOVA Account</h2>
          <p className="text-xs text-[var(--nv-on-surface-variant)]">
            Deleting your account removes your profile, revokes all linked devices, and erases synced contact hashes. Old encrypted chat history cannot be recovered.
          </p>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            <span>Delete My Account Permanently</span>
          </Button>
        </div>

        <ConfirmDialog
          open={confirmOpen}
          title="Confirm Permanent Account Deletion?"
          description="Your profile, local keys, and contact hashes will be deleted."
          confirmLabel="Delete Account"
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
  const navigate = useNavigate();
  return (
    <AppShell>
      <PageTopBar title="System State Preview" onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl p-6">
        {kind === 'offline' && (
          <div className="space-y-4">
            <OfflineBanner />
            <ErrorState
              title="Network Offline"
              description="Messages you send while offline remain queued locally and retry automatically when connected."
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

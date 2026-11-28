import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Lock,
  QrCode,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import { Button, PageTopBar } from '@/src/components/common/CoreUI';
import { ConfirmDialog } from '@/src/components/common/StatesAndModals';
import { e2eeCipher } from '@/src/lib/crypto/e2ee';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export function SecurityCenterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [selectedContactId, setSelectedContactId] = useState('usr-elena');
  const peer = db.profiles.find((p) => p.id === selectedContactId) ?? db.profiles[1];
  const safetyNumber = e2eeCipher.generateSafetyNumber(
    db.me.publicKeyFingerprint,
    peer.publicKeyFingerprint
  );
  const blocks = safetyNumber.split(' ');

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.securityCenterTitle')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-4xl space-y-5 p-4">
        {/* Protocol Status Banner */}
        <div className="rounded-2xl border border-[var(--nv-primary)]/40 bg-[var(--nv-surface-container)] p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 shrink-0 text-[var(--nv-primary)] mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">
                {e2eeCipher.protocolLabel}
              </h2>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                {t('settings.featureFlagRealE2ee')}: <strong className="font-mono-code">{String(FEATURE_FLAGS.ENABLE_REAL_E2EE)}</strong> —{' '}
                {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('settings.realCipherNote') : t('settings.demoCipherNote')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/settings/two-step')}>
            {t('settings.twoStepPinBtn')}
          </Button>
        </div>

        <div className="grid gap-5 md:grid-cols-12">
          {/* Left: QR + 60-Digit Safety Number */}
          <div className="md:col-span-7 rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">{t('settings.verifySafetyNumber')}</h3>
                <p className="text-xs text-[var(--nv-on-surface-variant)]">
                  {t('settings.verifySafetyDesc')}
                </p>
              </div>
              <select
                aria-label={t('settings.verifySafetyNumber')}
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-2.5 text-xs font-semibold"
              >
                {db.profiles
                  .filter((p) => p.id !== db.me.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-col items-center gap-4 rounded-2xl bg-[var(--nv-surface-low)] p-5">
              <div className="relative flex h-40 w-40 items-center justify-center rounded-2xl border-2 border-[var(--nv-primary)] bg-white p-3 text-slate-900 shadow-sm">
                <QrCode className="h-32 w-32" />
                <span className="absolute flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--nv-primary-container)] text-white shadow">
                  <Shield className="h-5 w-5" />
                </span>
              </div>

              <div className="grid w-full grid-cols-4 gap-2 text-center" dir="ltr">
                {blocks.map((blk, i) => (
                  <span
                    key={i}
                    className="rounded-lg bg-[var(--nv-surface-lowest)] px-2 py-1.5 font-mono-code text-xs font-bold text-[var(--nv-on-surface)] tabular-nums"
                  >
                    {blk}
                  </span>
                ))}
              </div>

              <div className="flex w-full gap-2">
                <Button
                  className="flex-1"
                  onClick={() => {
                    navigator.clipboard?.writeText(safetyNumber);
                    pushToast(t('settings.safetyCopiedToast'), 'success');
                  }}
                >
                  <Copy className="h-4 w-4" />
                  <span>{t('settings.copyNumber')}</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Right: Device Identity Key & Architecture */}
          <div className="md:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 space-y-3">
              <h3 className="text-sm font-bold">{t('settings.deviceIdentityKey')}</h3>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                {t('settings.deviceIdentityDesc')}
              </p>
              <bdi
                dir="ltr"
                className="block rounded-xl bg-[var(--nv-surface-low)] p-3 font-mono-code text-xs font-bold text-[var(--nv-primary)]"
              >
                Ed25519 • {db.me.publicKeyFingerprint}
              </bdi>
            </div>

            <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 space-y-3">
              <h3 className="text-sm font-bold">{t('settings.remotePublicKey')}</h3>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                {peer.displayName} (<bdi dir="ltr">@{peer.username}</bdi>)
              </p>
              <bdi
                dir="ltr"
                className="block rounded-xl bg-[var(--nv-surface-low)] p-3 font-mono-code text-xs font-bold"
              >
                {peer.publicKeyFingerprint}
              </bdi>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

export function LinkedDevicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.linkedDevicesTitle')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-4 text-xs text-[var(--nv-on-surface-variant)]">
          {t('settings.linkedDevicesDesc')}
        </div>

        <div className="space-y-2.5">
          {db.devices.map((dev) => (
            <div
              key={dev.id}
              className="flex flex-col gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                  {dev.platform.includes('iOS') ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold">{dev.name}</p>
                    {dev.isCurrent && (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-300">
                        {t('settings.thisDevice')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--nv-on-surface-variant)]">
                    {dev.platform} • {dev.location} • {dev.lastActive}
                  </p>
                  <bdi dir="ltr" className="font-mono-code text-[11px] text-[var(--nv-outline)]">
                    {dev.fingerprint}
                  </bdi>
                </div>
              </div>

              {!dev.isCurrent && (
                <Button size="sm" variant="destructive" onClick={() => setRevokeId(dev.id)}>
                  <Trash2 className="h-4 w-4" />
                  <span>{t('settings.revoke')}</span>
                </Button>
              )}
            </div>
          ))}
        </div>

        <ConfirmDialog
          open={Boolean(revokeId)}
          title={t('settings.revokeDeviceTitle')}
          description={t('settings.revokeDeviceDesc')}
          confirmLabel={t('settings.revokeDeviceBtn')}
          destructive
          onCancel={() => setRevokeId(null)}
          onConfirm={() => {
            if (revokeId) {
              novaService.revokeDevice(revokeId);
              pushToast(t('settings.deviceRevokedToast'), 'success');
            }
            setRevokeId(null);
          }}
        />
      </main>
    </AppShell>
  );
}

export function TwoStepVerificationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);
  const [showSeed, setShowSeed] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('settings.twoStepTitle')} onBack={() => navigate('/settings')} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {/* Hero Status Card */}
        <div className="rounded-3xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-[var(--nv-success)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold">
                  {db.twoStep.enabled ? t('settings.twoStepActive') : t('settings.twoStepDisabled')}
                </h2>
                <p className="text-xs text-[var(--nv-on-surface-variant)]">
                  {t('settings.twoStepPinDesc')}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Credentials List */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] divide-y divide-[var(--nv-outline-variant)]/40">
          <button
            type="button"
            onClick={() => setPinModal(true)}
            className="flex min-h-[64px] w-full items-center justify-between px-4 text-start hover:bg-[var(--nv-surface-low)] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <KeyRound className="h-5 w-5 text-[var(--nv-primary)]" />
              <div>
                <p className="text-sm font-bold">{t('settings.changePin')}</p>
                <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.changePinDesc')}</p>
              </div>
            </div>
            <span className="text-xs font-bold text-[var(--nv-primary)]">{t('settings.update')}</span>
          </button>

          <div className="flex min-h-[64px] items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-[var(--nv-primary)]" />
              <div>
                <p className="text-sm font-bold">{t('settings.recoveryEmail')}</p>
                <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                  {db.twoStep.recoveryEmail}
                </bdi>
              </div>
            </div>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
              {t('settings.verified')}
            </span>
          </div>

          <label className="flex min-h-[64px] items-center justify-between px-4 cursor-pointer">
            <div>
              <p className="text-sm font-bold">{t('settings.biometricUnlock')}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">{t('settings.biometricDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={db.twoStep.biometricEnabled}
              onChange={(e) => novaService.updateTwoStep({ biometricEnabled: e.target.checked })}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </label>
        </div>

        {/* Recovery Seed Warning */}
        <div className="rounded-3xl border border-[var(--nv-primary)]/40 bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--nv-primary)]">
              {t('settings.recoveryKeyTitle')}
            </span>
            <Button size="sm" variant="secondary" onClick={() => setShowSeed((s) => !s)}>
              {showSeed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span>{showSeed ? t('settings.recoveryKeyHide') : t('settings.recoveryKeyView')}</span>
            </Button>
          </div>
          <p className="text-xs text-[var(--nv-on-surface-variant)] leading-relaxed">
            {t('settings.recoveryKeyDesc')}
          </p>
          <div className="grid grid-cols-3 gap-2" dir="ltr">
            {db.twoStep.seedWords.map((word, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[var(--nv-surface-low)] px-2.5 py-2 font-mono-code text-xs"
              >
                <span className="text-[var(--nv-outline)] me-1.5">{String(idx + 1).padStart(2, '0')}</span>
                <span className="font-bold">{showSeed ? word : '••••••'}</span>
              </div>
            ))}
          </div>
        </div>

        <Button
          variant="destructive"
          className="w-full"
          onClick={() => {
            novaService.updateTwoStep({ enabled: !db.twoStep.enabled });
            pushToast(
              db.twoStep.enabled ? t('settings.twoStepDisabledDesc') : t('settings.twoStepActive'),
              'info'
            );
          }}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>{db.twoStep.enabled ? t('settings.disableTwoStep') : t('settings.enableTwoStep')}</span>
        </Button>

        {pinModal && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4">
              <h3 className="text-lg font-bold">{t('settings.setNewPinTitle')}</h3>
              <input
                type="password"
                dir="ltr"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder={t('settings.pinPlaceholder')}
                className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-4 font-mono-code text-lg tracking-widest"
              />
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => setPinModal(false)}>
                  {t('app.cancel')}
                </Button>
                <Button
                  className="flex-1"
                  disabled={newPin.length !== 6}
                  onClick={() => {
                    novaService.updateTwoStep({ enabled: true });
                    setPinModal(false);
                    setNewPin('');
                    pushToast(t('settings.pinUpdatedToast'), 'success');
                  }}
                >
                  {t('settings.savePin')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}

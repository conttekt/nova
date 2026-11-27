import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { Button } from './CoreUI';
import { useAppStore } from '@/src/store/useAppStore';
import { useTranslation } from 'react-i18next';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-[var(--nv-surface-high)] ${className}`}
      aria-hidden="true"
    />
  );
}

export function ChatListSkeleton() {
  return (
    <div className="space-y-2 p-4" aria-label="Loading conversations">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl p-2">
          <Skeleton className="h-12 w-12 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
        {icon ?? <MessageSquarePlus className="h-7 w-7" />}
      </div>
      <h2 className="text-lg font-bold text-[var(--nv-on-surface)]">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--nv-on-surface-variant)]">{description}</p>
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function OfflineBanner() {
  const { t } = useTranslation();
  const offline = useAppStore((s) => s.offlineSimulated);
  const setOffline = useAppStore((s) => s.setOfflineSimulated);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-xs text-[var(--nv-on-surface)]"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 text-amber-500 shrink-0" />
        <span>
          <strong>{t('states.offlineTitle')}:</strong> {t('states.offlineDesc')}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setOffline(false)}
        className="min-h-[36px] rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 cursor-pointer"
      >
        Reconnect
      </button>
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-8 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/15 text-[var(--nv-danger)]">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-bold text-[var(--nv-on-surface)]">
        {title ?? t('states.errorTitle')}
      </h2>
      <p className="mt-1 max-w-md text-sm text-[var(--nv-on-surface-variant)]">
        {description ?? 'Could not sync encrypted state right now. Your local queue is safe.'}
      </p>
      {onRetry && (
        <Button className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          <span>{t('states.retry')}</span>
        </Button>
      )}
    </div>
  );
}

export function PermissionDeniedState({
  kind = 'camera',
  onBack,
  onRetry,
}: {
  kind?: 'contacts' | 'camera' | 'microphone' | 'notifications';
  onBack?: () => void;
  onRetry?: () => void;
}) {
  const instructions: Record<string, string> = {
    contacts: 'Contact sync is strictly optional. You can still discover people by @username or phone number without granting contacts permission.',
    camera: 'To take photos or place NOVA video calls, allow Camera access in your browser site settings (lock icon near the address bar).',
    microphone: 'To record voice messages or place NOVA voice calls, allow Microphone access in browser site settings.',
    notifications: 'Enable browser notifications in site settings to receive call rings and new message alerts.',
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-6 text-center shadow-sm">
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-bold capitalize text-[var(--nv-on-surface)]">
        {kind} Permission Denied
      </h2>
      <p className="mt-2 text-sm text-[var(--nv-on-surface-variant)]">{instructions[kind]}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {onRetry && (
          <Button onClick={onRetry} variant="primary">
            Check Permission Again
          </Button>
        )}
        {onBack && (
          <Button onClick={onBack} variant="secondary">
            Continue Without Permission
          </Button>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  requireReason = false,
  requireMfa = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireReason?: boolean;
  requireMfa?: boolean;
  onConfirm: (payload: { reason: string; mfaCode: string }) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = React.useState('');
  const [mfaCode, setMfaCode] = React.useState('');
  const [err, setErr] = React.useState<string | null>(null);

  if (!open) return null;

  const submit = () => {
    if (requireReason && reason.trim().length < 4) {
      setErr('Please enter an audit reason (at least 4 characters).');
      return;
    }
    if (requireMfa && mfaCode.trim() !== '123456') {
      setErr('Enter your 6-digit MFA code (demo: 123456).');
      return;
    }
    setErr(null);
    onConfirm({ reason: reason.trim(), mfaCode: mfaCode.trim() });
    setReason('');
    setMfaCode('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-6 shadow-2xl">
        <h2 id="confirm-dialog-title" className="text-lg font-bold text-[var(--nv-on-surface)]">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">{description}</p>

        {requireReason && (
          <div className="mt-4">
            <label className="block text-xs font-semibold text-[var(--nv-on-surface-variant)]">
              Audit Log Reason (Required)
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document policy basis or ticket ID..."
                className="mt-1.5 w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3 text-sm text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)]"
              />
            </label>
          </div>
        )}

        {requireMfa && (
          <div className="mt-3">
            <label className="block text-xs font-semibold text-[var(--nv-on-surface-variant)]">
              MFA Verification Code (Demo: 123456)
              <input
                type="text"
                dir="ltr"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 font-mono-code text-sm text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)]"
              />
            </label>
          </div>
        )}

        {err && <p className="mt-2 text-xs font-semibold text-[var(--nv-danger)]">{err}</p>}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'destructive' : 'primary'} onClick={submit}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PermissionDialog({
  open,
  title,
  description,
  optionalLabel = 'Optional',
  allowLabel,
  denyLabel = 'Not now',
  onAllow,
  onDeny,
}: {
  open: boolean;
  title: string;
  description: string;
  optionalLabel?: string;
  allowLabel: string;
  denyLabel?: string;
  onAllow: () => void;
  onDeny: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--nv-on-surface)]">{title}</h2>
          <span className="rounded-md bg-[var(--nv-surface-container)] px-2 py-0.5 text-[11px] font-bold uppercase text-[var(--nv-primary)]">
            {optionalLabel}
          </span>
        </div>
        <p className="mt-2 text-sm text-[var(--nv-on-surface-variant)]">{description}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={onAllow} variant="primary" className="w-full">
            {allowLabel}
          </Button>
          <Button onClick={onDeny} variant="secondary" className="w-full">
            {denyLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ToastViewport() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 end-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center gap-2.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-4 py-3 text-sm font-medium text-[var(--nv-on-surface)] shadow-lg"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--nv-success)]" />
          ) : toast.tone === 'danger' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--nv-danger)]" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--nv-primary)]" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => dismiss(toast.id)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--nv-outline)] hover:text-[var(--nv-on-surface)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

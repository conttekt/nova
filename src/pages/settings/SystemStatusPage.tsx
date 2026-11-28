import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Button,
  DemoModeBanner,
  PageTopBar,
} from '@/src/components/common/CoreUI';
import { novaService, type SystemStatusReport } from '@/src/lib/services';
import { useAppStore } from '@/src/store/useAppStore';

export function SystemStatusPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const backendFallbackActive = useAppStore((s) => s.backendFallbackActive);
  const pushToast = useAppStore((s) => s.pushToast);

  const [report, setReport] = useState<SystemStatusReport | null>(null);
  const [loading, setLoading] = useState(true);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    try {
      const next = await novaService.getSystemStatus();
      setReport(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const activeModeLabel = !report
    ? '...'
    : report.supabaseConfigured && report.backendReady
    ? t('settings.diagReady')
    : report.supabaseConfigured && backendFallbackActive
    ? t('settings.diagFallback')
    : t('settings.diagOfflineDemo');

  const content = (
    <>
      <PageTopBar
        title={t('settings.systemStatusTitle')}
        subtitle={t('settings.systemStatusDesc')}
        onBack={() => navigate(isAuthenticated ? '/settings' : '/welcome')}
        rightSlot={
          <Button
            size="sm"
            variant="secondary"
            disabled={loading}
            onClick={() => void runDiagnostics()}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {loading ? t('settings.checkingDiagnostics') : t('settings.rerunDiagnostics')}
            </span>
          </Button>
        }
      />

      <main className="mx-auto max-w-3xl space-y-5 p-4">
        {/* Top Summary Grid */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('settings.diagSupabaseLabel')}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--nv-on-surface)]">
              {!report
                ? '...'
                : report.supabaseConfigured && report.backendReady
                ? t('settings.diagReady')
                : report.supabaseConfigured
                ? t('settings.diagFallback')
                : t('settings.diagOfflineDemo')}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('settings.diagAiLabel')}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--nv-on-surface)]">
              {!report
                ? '...'
                : report.aiBackendHealthy
                ? t('settings.diagHealthy')
                : t('settings.diagUnavailable')}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {t('settings.diagModeLabel')}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--nv-primary)]">
              {activeModeLabel}
            </p>
          </div>
        </div>

        {/* Last Checked & Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-low)] px-4 py-3 text-xs text-[var(--nv-on-surface-variant)]">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--nv-primary)] shrink-0" />
            <span>
              {t('settings.diagLastChecked')}{' '}
              <bdi dir="ltr" className="font-mono-code font-semibold text-[var(--nv-on-surface)]">
                {report ? new Date(report.checkedAt).toLocaleTimeString() : '...'}
              </bdi>
            </span>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={loading}
            onClick={() => void runDiagnostics()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading ? t('settings.checkingDiagnostics') : t('settings.rerunDiagnostics')}
            </span>
          </Button>
        </div>

        {/* Detailed Check Cards */}
        <div className="space-y-3">
          {(report?.checks ?? []).map((item) => {
            const Icon =
              item.status === 'pass'
                ? CheckCircle2
                : item.status === 'warn'
                ? AlertTriangle
                : XCircle;
            const iconColor =
              item.status === 'pass'
                ? 'text-emerald-500'
                : item.status === 'warn'
                ? 'text-amber-500'
                : 'text-[var(--nv-danger)]';
            const badgeStyle =
              item.status === 'pass'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : item.status === 'warn'
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                : 'bg-red-500/12 text-[var(--nv-danger)] border-red-500/30';
            const statusLabel =
              item.status === 'pass'
                ? t('settings.diagPass')
                : item.status === 'warn'
                ? t('settings.diagWarn')
                : t('settings.diagFail');

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-5 w-5 shrink-0 ${iconColor}`} />
                    <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">{item.label}</h2>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold uppercase ${badgeStyle}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <p className="text-xs text-[var(--nv-on-surface)] leading-relaxed">{item.summary}</p>

                {item.detail && (
                  <p
                    dir="ltr"
                    className="rounded-xl bg-[var(--nv-surface-low)] px-3 py-2 text-[11px] font-mono-code text-[var(--nv-on-surface-variant)] break-words"
                  >
                    {item.detail}
                  </p>
                )}

                {item.fixHint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] px-3 py-2 text-xs">
                    <span className="text-[var(--nv-on-surface-variant)] flex-1 min-w-[200px]">
                      {item.fixHint}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(item.fixHint || '');
                        pushToast(t('settings.diagHintCopied'), 'info');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-2.5 text-[11px] font-semibold text-[var(--nv-on-surface)] hover:bg-[var(--nv-surface-high)] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t('settings.diagCopyHint')}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </>
  );

  if (isAuthenticated) {
    return <AppShell hideBottomNav>{content}</AppShell>;
  }

  return (
    <div className="min-h-screen bg-[var(--nv-surface)] text-[var(--nv-on-surface)]">
      <DemoModeBanner />
      {content}
    </div>
  );
}

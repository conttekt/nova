import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Loader2,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Button,
  IconButton,
  PageTopBar,
} from '@/src/components/common/CoreUI';
import { OfflineBanner } from '@/src/components/common/StatesAndModals';
import { AiBadge, AiConfirmCard } from '@/src/components/ai/AiComponents';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export function NovaAiAssistantPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [simState, setSimState] = useState<'normal' | 'unavailable' | 'error'>('normal');
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendPrompt = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q || generating) return;
    if (!customPrompt) setPrompt('');

    if (simState !== 'normal') {
      setLastFailedPrompt(q);
      pushToast(
        simState === 'unavailable' ? t('ai.unavailableToast') : t('ai.failedToast'),
        'danger'
      );
      return;
    }

    setLastFailedPrompt(null);
    setStreamingText('');
    setGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const reply = await novaService.askNovaAi({
        prompt: q,
        signal: controller.signal,
        onDelta: (partial) => setStreamingText(partial),
      });
      if (reply.errorDetail) {
        setLastFailedPrompt(q);
      }
    } catch {
      setLastFailedPrompt(q);
      pushToast(t('ai.failedToast'), 'danger');
    } finally {
      abortRef.current = null;
      setStreamingText('');
      setGenerating(false);
    }
  };

  const stopGenerating = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setStreamingText('');
    setGenerating(false);
    pushToast(t('ai.stoppedToast'), 'info');
  };

  const quickPrompts = [
    t('ai.presetDraft'),
    t('ai.presetTranslate'),
    t('ai.presetSummarize'),
    t('ai.presetPrivacy'),
  ];

  return (
    <AppShell>
      <OfflineBanner />
      <PageTopBar
        title={t('ai.title')}
        subtitle={t('ai.subtitle')}
        rightSlot={
          <div className="flex items-center gap-1">
            <IconButton label={t('ai.statesTitle')} onClick={() => navigate('/ai/states')}>
              <Bot className="h-5 w-5" />
            </IconButton>
            <IconButton label={t('ai.privacySettings')} onClick={() => navigate('/settings/ai')}>
              <Settings className="h-5 w-5" />
            </IconButton>
          </div>
        }
      />

      <main className="mx-auto flex h-[calc(100dvh-8.5rem)] md:h-[calc(100vh-7.5rem)] max-w-4xl flex-col p-4 gap-3">
        {/* Privacy Disclosure Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--nv-primary)] shrink-0" />
            <span className="font-medium text-[var(--nv-on-surface)]">
              {t('ai.onlySelectedNotice')} {t('ai.keysBackendOnly')}
            </span>
          </div>
          {FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && (
            <div className="flex items-center gap-1.5">
              {(['normal', 'unavailable', 'error'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSimState(st)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold uppercase cursor-pointer ${
                    simState === st
                      ? 'bg-[var(--nv-primary-container)] text-white'
                      : 'bg-[var(--nv-surface-lowest)] text-[var(--nv-on-surface-variant)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Simulated Unavailable / Error Banner */}
        {simState !== 'normal' && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--nv-danger)]" />
              <span>
                {simState === 'unavailable' ? t('ai.unavailableBanner') : t('ai.errorBanner')}
              </span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSimState('normal');
                if (lastFailedPrompt) {
                  void sendPrompt(lastFailedPrompt);
                }
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('ai.retry')}</span>
            </Button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto space-y-3 rounded-3xl border border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] p-4">
          {db.aiMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[var(--nv-bubble-sent)] text-[var(--nv-bubble-sent-text)]'
                    : 'bg-[var(--nv-surface-low)] text-[var(--nv-on-surface)] border border-[var(--nv-outline-variant)]/40'
                }`}
              >
                {msg.aiGenerated && (
                  <div className="mb-1.5">
                    <AiBadge demoFallback={msg.isDemoFallback} />
                  </div>
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.errorDetail && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-[var(--nv-on-surface-variant)]">
                    <span>{t('ai.backendFallbackErrorNote', { detail: msg.errorDetail })}</span>
                    <Link to="/settings/system-status" className="font-bold text-[var(--nv-primary)] underline">
                      {t('ai.checkSystemStatus')}
                    </Link>
                  </div>
                )}

                {msg.proposal && (
                  <AiConfirmCard
                    proposal={msg.proposal}
                    onConfirm={async () => {
                      const res = await novaService.resolveAiProposal(msg.id, 'confirmed');
                      if (res.executed) {
                        pushToast(t('ai.actionConfirmedToast'), 'success');
                      }
                    }}
                    onCancel={async () => {
                      await novaService.resolveAiProposal(msg.id, 'cancelled');
                      pushToast(t('ai.actionCancelledToast'), 'info');
                    }}
                  />
                )}
              </div>
            </div>
          ))}

          {generating && (
            <div className="space-y-2">
              {streamingText && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[88%] sm:max-w-[75%] rounded-2xl border border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-low)] px-4 py-3 text-sm leading-relaxed text-[var(--nv-on-surface)]">
                    <div className="mb-1.5">
                      <AiBadge />
                    </div>
                    <p className="whitespace-pre-wrap">{streamingText}</p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--nv-surface-low)] px-4 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--nv-primary)]" />
                  <span className="font-semibold">
                    {streamingText ? t('ai.liveStreaming') : t('ai.generatingText')}
                  </span>
                </div>
                <Button size="sm" variant="destructive" onClick={stopGenerating}>
                  <Square className="h-3.5 w-3.5" />
                  <span>{t('ai.stop')}</span>
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {quickPrompts.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void sendPrompt(preset)}
              className="shrink-0 min-h-[40px] rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-3 text-xs font-semibold text-[var(--nv-on-surface)] hover:border-[var(--nv-primary)] cursor-pointer"
            >
              <Sparkles className="me-1.5 inline h-3.5 w-3.5 text-[var(--nv-tertiary)]" />
              {preset}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('ai.askPlaceholder')}
            className="min-h-[48px] flex-1 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-4 text-sm focus:border-[var(--nv-primary)] focus:outline-none"
          />
          <Button type="submit" disabled={!prompt.trim() || generating}>
            <Send className="h-4 w-4 rtl:rotate-180" />
            <span className="hidden sm:inline">{t('ai.askBtn')}</span>
          </Button>
        </form>
      </main>
    </AppShell>
  );
}

export function AiStatesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('ai.statesTitle')} onBack={() => navigate('/ai')} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--nv-primary)]">{t('ai.stateGenerating')}</span>
            <AiBadge />
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--nv-primary)]" />
            <span>{t('ai.stateGeneratingDesc')}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <span className="text-xs font-bold uppercase text-amber-600">{t('ai.stateStopped')}</span>
          <p className="text-sm text-[var(--nv-on-surface-variant)]">
            {t('ai.stateStoppedDesc')}
          </p>
        </div>

        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 space-y-2">
          <span className="text-xs font-bold uppercase text-[var(--nv-danger)]">{t('ai.stateUnavailable')}</span>
          <p className="text-sm">{t('ai.stateUnavailableDesc')}</p>
        </div>

        <Button onClick={() => navigate('/ai')}>{t('ai.returnToAi')}</Button>
      </main>
    </AppShell>
  );
}

export function AiSettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const rows: Array<{ key: keyof typeof db.aiSettings; label: string; desc: string }> = [
    { key: 'assistantEnabled', label: t('ai.toggleAssistant'), desc: t('ai.toggleAssistantDesc') },
    { key: 'smartRepliesEnabled', label: t('ai.toggleSmartReplies'), desc: t('ai.toggleSmartRepliesDesc') },
    { key: 'translationEnabled', label: t('ai.toggleTranslation'), desc: t('ai.toggleTranslationDesc') },
    { key: 'saveAiHistory', label: t('ai.toggleHistory'), desc: t('ai.toggleHistoryDesc') },
  ];

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('ai.privacySettings')} onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2 text-xs text-[var(--nv-on-surface-variant)]">
          <p className="font-bold text-[var(--nv-on-surface)]">{t('ai.privacyGuaranteeTitle')}</p>
          <p>
            {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('ai.e2eePrivacyNote') : t('ai.demoPrivacyNote')}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] divide-y divide-[var(--nv-outline-variant)]/40">
          {rows.map((r) => (
            <label key={r.key} className="flex min-h-[68px] items-center justify-between gap-4 p-4 cursor-pointer">
              <div>
                <p className="text-sm font-bold">{r.label}</p>
                <p className="text-xs text-[var(--nv-on-surface-variant)]">{r.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={db.aiSettings[r.key]}
                onChange={(e) => novaService.updateAiSettings({ [r.key]: e.target.checked })}
                className="h-5 w-5 accent-[var(--nv-primary)]"
              />
            </label>
          ))}
        </div>

        <Button
          variant="secondary"
          className="w-full"
          onClick={() => {
            novaService.clearAiHistory();
            pushToast(t('ai.historyClearedToast'), 'success');
          }}
        >
          <Trash2 className="h-4 w-4" />
          <span>{t('ai.clearHistory')}</span>
        </Button>
      </main>
    </AppShell>
  );
}

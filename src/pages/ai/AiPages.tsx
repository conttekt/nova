import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const [simState, setSimState] = useState<'normal' | 'unavailable' | 'error'>('normal');
  const timerRef = useRef<number | null>(null);

  const sendPrompt = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q || generating) return;
    if (!customPrompt) setPrompt('');

    if (simState !== 'normal') {
      pushToast(
        simState === 'unavailable'
          ? 'NOVA AI worker unavailable right now — try again shortly.'
          : 'AI request failed. Tap Retry to resend.',
        'danger'
      );
      return;
    }

    setGenerating(true);
    timerRef.current = window.setTimeout(async () => {
      await novaService.askNovaAi({ prompt: q });
      setGenerating(false);
    }, 450);
  };

  const stopGenerating = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setGenerating(false);
    pushToast('Generation stopped', 'info');
  };

  return (
    <AppShell>
      <OfflineBanner />
      <PageTopBar
        title={t('ai.title')}
        subtitle={t('ai.subtitle')}
        rightSlot={
          <div className="flex items-center gap-1">
            <IconButton label="AI state diagnostics" onClick={() => navigate('/ai/states')}>
              <Bot className="h-5 w-5" />
            </IconButton>
            <IconButton label="AI privacy settings" onClick={() => navigate('/settings/ai')}>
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
              {t('ai.onlySelectedNotice')} Keys live only in backend Workers.
            </span>
          </div>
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
        </div>

        {/* Simulated Unavailable / Error Banner */}
        {simState !== 'normal' && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--nv-danger)]" />
              <span>
                {simState === 'unavailable'
                  ? 'AI Service Unavailable (Cloudflare AI Gateway timeout)'
                  : 'Error generating AI response'}
              </span>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setSimState('normal')}>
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
                    <AiBadge />
                  </div>
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.proposal && (
                  <AiConfirmCard
                    proposal={msg.proposal}
                    onConfirm={async () => {
                      const res = await novaService.resolveAiProposal(msg.id, 'confirmed');
                      if (res.executed) {
                        pushToast('Confirmed action executed', 'success');
                      }
                    }}
                    onCancel={async () => {
                      await novaService.resolveAiProposal(msg.id, 'cancelled');
                      pushToast('AI action cancelled', 'info');
                    }}
                  />
                )}
              </div>
            </div>
          ))}

          {generating && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--nv-surface-low)] px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--nv-primary)]" />
                <span className="font-semibold">NOVA AI is generating...</span>
              </div>
              <Button size="sm" variant="destructive" onClick={stopGenerating}>
                <Square className="h-3.5 w-3.5" />
                <span>{t('ai.stop')}</span>
              </Button>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            'Draft a reply to send to Elena',
            'Translate last message into Urdu',
            'Summarize selected messages',
            'Prepare a privacy change for Read Receipts',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => sendPrompt(preset)}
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
            sendPrompt();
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
            <span className="hidden sm:inline">Ask</span>
          </Button>
        </form>
      </main>
    </AppShell>
  );
}

export function AiStatesPage() {
  const navigate = useNavigate();
  return (
    <AppShell hideBottomNav>
      <PageTopBar title="NOVA AI Response States" onBack={() => navigate('/ai')} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--nv-primary)]">1. Generating State</span>
            <AiBadge />
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--nv-primary)]" />
            <span>Streaming summary via Cloudflare Worker proxy...</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <span className="text-xs font-bold uppercase text-amber-600">2. Stopped by User</span>
          <p className="text-sm text-[var(--nv-on-surface-variant)]">
            Generation stopped safely before completion. Partial output discarded.
          </p>
        </div>

        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 space-y-2">
          <span className="text-xs font-bold uppercase text-[var(--nv-danger)]">3. Unavailable / Timeout</span>
          <p className="text-sm">AI gateway rate limit or network timeout reached. Chats remain unaffected.</p>
        </div>

        <Button onClick={() => navigate('/ai')}>Return to Live NOVA AI</Button>
      </main>
    </AppShell>
  );
}

export function AiSettingsPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const rows: Array<{ key: keyof typeof db.aiSettings; label: string; desc: string }> = [
    { key: 'assistantEnabled', label: 'Enable NOVA AI Assistant', desc: 'Allows invoking NOVA AI manually from chats or the AI tab.' },
    { key: 'smartRepliesEnabled', label: 'Editable Smart Replies', desc: 'Suggest short replies for messages you select. Never sends automatically.' },
    { key: 'translationEnabled', label: 'Urdu ↔ English Translation', desc: 'Translate user-selected messages between Urdu and English.' },
    { key: 'saveAiHistory', label: 'Save AI Session Locally', desc: 'Keep assistant prompts in local device storage.' },
  ];

  return (
    <AppShell hideBottomNav>
      <PageTopBar title="NOVA AI Privacy & Controls" onBack={() => navigate(-1)} />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2 text-xs text-[var(--nv-on-surface-variant)]">
          <p className="font-bold text-[var(--nv-on-surface)]">Strict Zero-Implicit-Access Guarantee</p>
          <p>
            Because NOVA chats are end-to-end encrypted, NOVA AI never reads your inbox or background conversations. Only messages you explicitly select are sent to the backend AI proxy.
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
            pushToast('AI conversation history cleared', 'success');
          }}
        >
          <Trash2 className="h-4 w-4" />
          <span>Clear AI History</span>
        </Button>
      </main>
    </AppShell>
  );
}

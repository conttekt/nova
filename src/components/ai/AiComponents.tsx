import React from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { Button } from '@/src/components/common/CoreUI';
import type { AiActionProposal } from '@/src/types/nova';
import { useTranslation } from 'react-i18next';

export function AiBadge({ demoFallback = false }: { demoFallback?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--nv-tertiary-fixed)] px-2 py-0.5 text-[11px] font-bold text-[var(--nv-on-tertiary-fixed)]">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        <span>{t('ai.badge')}</span>
      </span>
      {demoFallback && (
        <span className="inline-flex items-center rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--nv-on-surface)]">
          {t('ai.demoFallbackBadge')}
        </span>
      )}
    </span>
  );
}

export function AiConfirmCard({
  proposal,
  onConfirm,
  onCancel,
}: {
  proposal: AiActionProposal;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const isPending = proposal.status === 'pending';

  return (
    <div className="mt-3 rounded-2xl border border-[var(--nv-primary)]/40 bg-[var(--nv-surface-low)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-[var(--nv-primary)]">
          {t('ai.confirmTitle')}
        </span>
        <AiBadge />
      </div>
      <p className="mt-1.5 text-sm font-bold text-[var(--nv-on-surface)]">{proposal.title}</p>
      <p className="mt-1 text-xs text-[var(--nv-on-surface-variant)]">{proposal.summary}</p>
      <div className="mt-2 rounded-xl bg-[var(--nv-surface-lowest)] px-3 py-2 text-xs text-[var(--nv-on-surface)]">
        <span className="font-semibold">{t('ai.targetLabel')}</span> {proposal.targetLabel}
        {typeof proposal.payload.text === 'string' && (
          <p className="mt-1 italic text-[var(--nv-on-surface-variant)]">
            "{proposal.payload.text}"
          </p>
        )}
      </div>

      {isPending ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={onConfirm}>
            <Check className="h-4 w-4" />
            <span>{t('ai.confirmAction')}</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={onCancel}>
            <X className="h-4 w-4" />
            <span>{t('ai.cancelAction')}</span>
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-xs font-bold uppercase text-[var(--nv-on-surface-variant)]">
          {t('ai.statusLabel')} {proposal.status}
        </p>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { BarChart3, Search, Table as TableIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AdminRole } from '@/src/types/nova';

export function MetricCard({
  label,
  value,
  delta,
  icon,
}: {
  label: string;
  value: string | number;
  delta?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-extrabold text-[var(--nv-on-surface)] tabular-nums">
          {value}
        </span>
        {delta && (
          <span className="text-xs font-semibold text-[var(--nv-success)] tabular-nums">
            {delta}
          </span>
        )}
      </div>
    </div>
  );
}

export function ModerationBadge({
  status,
}: {
  status: string;
}) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    resolved: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    flagged: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    in_review: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    open: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    suspended: 'bg-red-500/15 text-red-700 dark:text-red-300',
    banned: 'bg-red-600/20 text-red-700 dark:text-red-300',
    escalated: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
    dismissed: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
        styles[status] || 'bg-[var(--nv-surface-container)] text-[var(--nv-on-surface)]'
      }`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function RoleBadge({ role }: { role: AdminRole }) {
  return (
    <span className="inline-flex items-center rounded-md bg-[var(--nv-primary-container)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--nv-primary)]">
      {role.replace(/_/g, ' ')}
    </span>
  );
}

export function FilterBar({
  search,
  onSearchChange,
  placeholder = 'Filter records...',
  statuses,
  activeStatus,
  onStatusChange,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  placeholder?: string;
  statuses: Array<{ id: string; label: string }>;
  activeStatus: string;
  onStatusChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative flex-1 max-w-md">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nv-outline)]" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[44px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] ps-9 pe-3 text-sm text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)]"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onStatusChange(s.id)}
            className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activeStatus === s.id
                ? 'bg-[var(--nv-primary-container)] text-white'
                : 'bg-[var(--nv-surface-low)] text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-high)]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'start' | 'end';
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-8 text-center text-sm text-[var(--nv-on-surface-variant)]">
        {t('admin.noRecords')}
      </div>
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] md:block">
        <table className="w-full border-collapse text-start text-sm">
          <thead>
            <tr className="border-b border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 ${col.align === 'end' ? 'text-end' : 'text-start'}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--nv-outline-variant)]/40">
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={
                  onRowClick
                    ? 'cursor-pointer hover:bg-[var(--nv-surface-low)] transition-colors'
                    : ''
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 ${col.align === 'end' ? 'text-end tabular-nums' : 'text-start'}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List (per PRD/App Flow §4) */}
      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-2"
          >
            {columns.map((col) => (
              <div key={col.key} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-xs font-semibold text-[var(--nv-on-surface-variant)]">
                  {col.header}
                </span>
                <div className="text-end">{col.render(row)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Accessible Chart + Data Table Toggle required by UI/UX Brief §5.
 */
export function ChartWithTableToggle({
  title,
  series,
}: {
  title: string;
  series: Array<{ label: string; value: number; unit?: string }>;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  const maxVal = Math.max(1, ...series.map((s) => s.value));

  return (
    <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--nv-on-surface)]">{title}</h3>
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'chart' ? 'table' : 'chart'))}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-xs font-semibold text-[var(--nv-on-surface)] cursor-pointer"
        >
          {mode === 'chart' ? (
            <>
              <TableIcon className="h-3.5 w-3.5" />
              <span>{t('admin.viewDataTable')}</span>
            </>
          ) : (
            <>
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{t('admin.viewChart')}</span>
            </>
          )}
        </button>
      </div>

      {mode === 'chart' ? (
        <div className="flex h-44 items-end gap-2 pt-2">
          {series.map((pt) => {
            const pct = Math.max(8, Math.round((pt.value / maxVal) * 100));
            return (
              <div key={pt.label} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[11px] font-bold text-[var(--nv-on-surface)] tabular-nums">
                  {pt.value}
                  {pt.unit || ''}
                </span>
                <div className="flex h-32 w-full items-end rounded-lg bg-[var(--nv-surface-low)] p-1">
                  <div
                    className="w-full rounded-md bg-[var(--nv-primary-container)] transition-all"
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--nv-on-surface-variant)]">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--nv-outline-variant)] text-[var(--nv-on-surface-variant)]">
                <th className="py-2 text-start">{t('admin.period')}</th>
                <th className="py-2 text-end">{t('admin.value')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--nv-outline-variant)]/40">
              {series.map((pt) => (
                <tr key={pt.label}>
                  <td className="py-2 font-medium">{pt.label}</td>
                  <td className="py-2 text-end font-mono-code tabular-nums">
                    {pt.value}
                    {pt.unit || ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

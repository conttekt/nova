import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminShell } from '@/src/layouts/AdminShell';
import { Button } from '@/src/components/common/CoreUI';
import { ConfirmDialog } from '@/src/components/common/StatesAndModals';
import {
  ChartWithTableToggle,
  DataTable,
  FilterBar,
  MetricCard,
  ModerationBadge,
  RoleBadge,
} from '@/src/components/admin/AdminComponents';
import { useAdminBoundaryNotice } from './AdminAuthAndOverview';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import type { AdminRole, ReportStatus } from '@/src/types/nova';

export function AdminReportsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const boundary = useAdminBoundaryNotice();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const rows = db.reports.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.id.toLowerCase().includes(q) ||
      r.targetUserName.toLowerCase().includes(q) ||
      r.reason.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <AdminShell title={t('admin.reportsTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.reports')}`}>
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs">
          <Lock className="h-4 w-4 shrink-0 text-[var(--nv-primary)]" />
          <span>{boundary.body}</span>
        </div>

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder={t('admin.filterReportsPlaceholder')}
          activeStatus={statusFilter}
          onStatusChange={setStatusFilter}
          statuses={[
            { id: 'all', label: t('chats.all') },
            { id: 'open', label: 'Open' },
            { id: 'in_review', label: 'In Review' },
            { id: 'resolved', label: 'Resolved' },
            { id: 'escalated', label: 'Escalated' },
          ]}
        />

        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/admin/reports/${r.id}`)}
          columns={[
            {
              key: 'id',
              header: t('admin.caseId'),
              render: (r) => <bdi dir="ltr" className="font-mono-code font-bold">{r.id}</bdi>,
            },
            {
              key: 'target',
              header: t('admin.reportedUser'),
              render: (r) => (
                <div>
                  <p className="font-bold">{r.targetUserName}</p>
                  <bdi dir="ltr" className="text-xs text-[var(--nv-on-surface-variant)]">{r.targetHandle}</bdi>
                </div>
              ),
            },
            { key: 'reason', header: t('admin.reasonCol'), render: (r) => r.reason },
            { key: 'status', header: t('admin.statusCol'), render: (r) => <ModerationBadge status={r.status} /> },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminReportDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const boundary = useAdminBoundaryNotice();

  const report = db.reports.find((r) => r.id === id) ?? db.reports[0];
  const [dialog, setDialog] = useState<{
    nextStatus: ReportStatus;
    label: string;
    sensitive: boolean;
    suspendTarget?: boolean;
  } | null>(null);

  if (!report) return null;

  return (
    <AdminShell
      title={t('admin.reportInvestigationTitle', { id: report.id })}
      breadcrumb={`${t('admin.wordmark')} / ${t('admin.reports')} / ${report.id}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">{report.reason}</h2>
              <ModerationBadge status={report.status} />
            </div>
            <p className="mt-1 text-xs text-[var(--nv-on-surface-variant)]">
              {report.reporterName} • {report.targetUserName} (<bdi dir="ltr">{report.targetHandle}</bdi>)
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/admin/reports')}>
            {t('admin.backToQueue')}
          </Button>
        </div>

        {/* Boundary Notice */}
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-1.5">
          <p className="flex items-center gap-2 text-sm font-bold text-[var(--nv-on-surface)]">
            <Lock className="h-4 w-4 text-amber-500" />
            <span>{boundary.title}</span>
          </p>
          <p className="text-sm font-semibold text-[var(--nv-on-surface)]">{boundary.body}</p>
        </div>

        {/* User-Submitted Evidence ONLY */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{t('admin.evidenceTitle')}</h3>
            <span className="text-xs text-[var(--nv-success)] font-semibold">
              {t('admin.consentRecorded')}{' '}
              <bdi dir="ltr">{new Date(report.consentRecordedAt).toLocaleString()}</bdi>
            </span>
          </div>
          {report.userSubmittedEvidence.map((ev, idx) => (
            <div key={idx} className="rounded-xl bg-[var(--nv-surface-low)] p-3.5 text-sm">
              <div className="flex justify-between text-xs font-bold text-[var(--nv-primary)]">
                <span>{ev.senderLabel}</span>
                <bdi dir="ltr" className="font-mono-code text-[var(--nv-on-surface-variant)]">
                  {new Date(ev.timestamp).toLocaleString()}
                </bdi>
              </div>
              <p className="mt-1.5">{ev.excerpt}</p>
            </div>
          ))}
        </div>

        {/* Resolution Controls */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h3 className="text-sm font-bold">{t('admin.caseResolution')}</h3>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => setDialog({ nextStatus: 'resolved', label: t('admin.resolve'), sensitive: false })}
            >
              {t('admin.resolve')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDialog({ nextStatus: 'dismissed', label: t('admin.dismiss'), sensitive: false })}
            >
              {t('admin.dismiss')}
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              onClick={() => setDialog({ nextStatus: 'escalated', label: t('admin.escalate'), sensitive: true })}
            >
              {t('admin.escalate')}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() =>
                setDialog({
                  nextStatus: 'resolved',
                  label: t('admin.suspendTarget'),
                  sensitive: true,
                  suspendTarget: true,
                })
              }
            >
              {t('admin.suspendTarget')}
            </Button>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(dialog)}
          title={dialog?.label || t('app.confirm')}
          description={t('admin.enforcementActions')}
          confirmLabel={t('app.confirm')}
          destructive={dialog?.sensitive}
          requireReason
          requireMfa={Boolean(dialog?.sensitive)}
          onCancel={() => setDialog(null)}
          onConfirm={({ reason }) => {
            if (dialog && adminUser) {
              novaService.adminResolveReport({
                reportId: report.id,
                status: dialog.nextStatus,
                resolutionNotes: reason,
                adminId: adminUser.id,
                adminName: adminUser.name,
                adminRole: adminUser.role,
              });
              if (dialog.suspendTarget) {
                novaService.adminUpdateUserStatus({
                  userId: report.targetUserId,
                  status: 'suspended',
                  reason: `Suspended via report ${report.id}: ${reason}`,
                  adminId: adminUser.id,
                  adminName: adminUser.name,
                  adminRole: adminUser.role,
                });
              }
              pushToast(`${report.id} → ${dialog.nextStatus}`, 'success');
            }
            setDialog(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

export function AdminGroupsPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const boundary = useAdminBoundaryNotice();
  const groups = db.conversations.filter((c) => c.type === 'group');
  const [resetTarget, setResetTarget] = useState<string | null>(null);

  return (
    <AdminShell title={t('admin.groupsTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.groups')}`}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs">
          {boundary.body}
        </div>

        <DataTable
          rows={groups}
          rowKey={(g) => g.id}
          columns={[
            { key: 'title', header: t('admin.groupTitleCol'), render: (g) => <span className="font-bold">{g.title}</span> },
            { key: 'members', header: t('admin.membersCol'), align: 'end', render: (g) => g.members.length },
            {
              key: 'invite',
              header: t('admin.inviteCodeCol'),
              render: (g) => <bdi dir="ltr" className="font-mono-code text-xs">{g.inviteCode || '—'}</bdi>,
            },
            {
              key: 'action',
              header: t('admin.moderationCol'),
              align: 'end',
              render: (g) => (
                <Button size="sm" variant="secondary" onClick={() => setResetTarget(g.id)}>
                  {t('admin.revokeInviteLink')}
                </Button>
              ),
            },
          ]}
        />

        <ConfirmDialog
          open={Boolean(resetTarget)}
          title={t('admin.revokeInviteLink')}
          description={t('chats.inviteResetToast')}
          requireReason
          onCancel={() => setResetTarget(null)}
          onConfirm={({ reason }) => {
            if (resetTarget && adminUser) {
              novaService.resetGroupInviteCode(resetTarget);
              novaService.appendAudit({
                adminId: adminUser.id,
                adminName: adminUser.name,
                adminRole: adminUser.role,
                action: 'group.revoke_invite',
                targetType: 'group',
                targetId: resetTarget,
                result: 'success',
                details: reason,
              });
              pushToast(t('chats.inviteResetToast'), 'success');
            }
            setResetTarget(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

export function AdminFakeAccountsPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AdminShell title={t('admin.fakeAccountsTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.fakeAccounts')}`}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3.5 text-xs">
          {t('admin.heuristicNotice')}
        </div>

        <DataTable
          rows={db.riskSignals}
          rowKey={(s) => s.id}
          columns={[
            {
              key: 'user',
              header: t('admin.accountCol'),
              render: (s) => (
                <div>
                  <p className="font-bold">{s.displayName}</p>
                  <bdi dir="ltr" className="font-mono-code text-xs">@{s.username}</bdi>
                </div>
              ),
            },
            { key: 'signal', header: t('admin.heuristicSignalCol'), render: (s) => s.signal },
            {
              key: 'score',
              header: t('admin.riskScoreCol'),
              align: 'end',
              render: (s) => (
                <span className={`font-mono-code font-bold ${s.score >= 70 ? 'text-red-500' : 'text-amber-500'}`}>
                  {s.score}/100
                </span>
              ),
            },
            {
              key: 'review',
              header: t('admin.actionCol'),
              align: 'end',
              render: (s) =>
                s.reviewed ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500">
                    <CheckCircle2 className="h-4 w-4" /> {t('admin.reviewed')}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => {
                      if (adminUser) {
                        novaService.adminMarkRiskSignalReviewed(s.id, {
                          id: adminUser.id,
                          name: adminUser.name,
                          role: adminUser.role,
                        });
                        pushToast(t('admin.reviewed'), 'success');
                      }
                    }}
                  >
                    {t('admin.markReviewed')}
                  </Button>
                ),
            },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminAiPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AdminShell title={t('admin.aiConfigTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.aiUsage')}`}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label={t('admin.dailyAiRequests')} value="12,480" delta="+8.4%" />
          <MetricCard label={t('admin.avgLatency')} value="410 ms" />
          <MetricCard label={t('admin.dailySpendCap')} value={`$${db.systemSettings.aiDailySpendCapUsd}`} />
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">{t('admin.globalAiToggle')}</h2>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                {t('admin.globalAiDesc')}
              </p>
            </div>
            <input
              type="checkbox"
              checked={db.systemSettings.aiGlobalEnabled}
              onChange={(e) => {
                if (adminUser) {
                  novaService.adminUpdateSystemSettings(
                    { aiGlobalEnabled: e.target.checked },
                    { id: adminUser.id, name: adminUser.name, role: adminUser.role },
                    'Toggled global AI availability'
                  );
                  pushToast(t('app.save'), 'success');
                }
              }}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </div>
        </div>

        <ChartWithTableToggle
          title={t('admin.aiBreakdownTitle')}
          series={[
            { label: 'Assistant', value: 5200 },
            { label: 'Translate ur<->en', value: 4100 },
            { label: 'Summarize', value: 2300 },
            { label: 'Smart Reply', value: 880 },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminAnalyticsPage() {
  const { t } = useTranslation();
  return (
    <AdminShell title={t('admin.analyticsTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.analytics')}`}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label={t('admin.otpRate')} value="98.4%" />
          <MetricCard label={t('admin.callRate')} value="96.9%" />
          <MetricCard label={t('admin.medianTriage')} value="18m" />
        </div>
        <ChartWithTableToggle
          title={t('admin.retentionTitle')}
          series={[
            { label: 'Day 1', value: 82, unit: '%' },
            { label: 'Day 3', value: 71, unit: '%' },
            { label: 'Day 7', value: 64, unit: '%' },
            { label: 'Day 14', value: 58, unit: '%' },
            { label: 'Day 30', value: 51, unit: '%' },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminAuditPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  return (
    <AdminShell title={t('admin.auditTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.auditLog')}`}>
      <DataTable
        rows={db.auditLog}
        rowKey={(a) => a.id}
        columns={[
          { key: 'id', header: 'ID', render: (a) => <bdi dir="ltr" className="font-mono-code text-xs">{a.id}</bdi> },
          {
            key: 'actor',
            header: t('admin.adminCol'),
            render: (a) => (
              <div className="flex items-center gap-2">
                <span className="font-bold">{a.adminName}</span>
                <RoleBadge role={a.adminRole} />
              </div>
            ),
          },
          { key: 'action', header: t('admin.actionCol'), render: (a) => <bdi dir="ltr" className="font-mono-code text-xs">{a.action}</bdi> },
          { key: 'details', header: t('admin.detailsCol'), render: (a) => a.details },
          {
            key: 'time',
            header: t('admin.timestampCol'),
            align: 'end',
            render: (a) => (
              <bdi dir="ltr" className="font-mono-code text-xs">
                {new Date(a.createdAt).toLocaleString()}
              </bdi>
            ),
          },
        ]}
      />
    </AdminShell>
  );
}

export function AdminRolesAndSettingsPage() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  const [roleDialog, setRoleDialog] = useState<{ id: string; email: string; nextRole: AdminRole } | null>(null);

  return (
    <AdminShell title={t('admin.rolesSettingsTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.settings')}`}>
      <div className="space-y-6">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>{t('admin.rbacTitle')}</span>
          </h2>
          <div className="space-y-2">
            {db.adminRoster.map((adm) => (
              <div key={adm.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--nv-surface-low)] p-3">
                <div>
                  <p className="text-sm font-bold">{adm.name}</p>
                  <bdi dir="ltr" className="text-xs text-[var(--nv-on-surface-variant)]">{adm.email}</bdi>
                </div>
                <div className="flex items-center gap-2">
                  <RoleBadge role={adm.role} />
                  <select
                    aria-label={adm.name}
                    value={adm.role}
                    onChange={(e) =>
                      setRoleDialog({
                        id: adm.id,
                        email: adm.email,
                        nextRole: e.target.value as AdminRole,
                      })
                    }
                    className="min-h-[40px] rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-2 text-xs font-semibold"
                  >
                    <option value="super_admin">super_admin</option>
                    <option value="moderator">moderator</option>
                    <option value="support">support</option>
                    <option value="analyst">analyst</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h2 className="text-sm font-bold">{t('admin.guardrailsTitle')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>{t('admin.otpLimit')}</span>
              <strong className="font-mono-code">{db.systemSettings.rateLimitOtpPerHour}</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>{t('admin.maxGroupCall')}</span>
              <strong className="font-mono-code">{db.systemSettings.maxGroupCallParticipants}</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>{t('admin.hashRetention')}</span>
              <strong className="font-mono-code">{db.systemSettings.contactHashRetentionDays}d</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>{t('admin.maintenanceMode')}</span>
              <strong className="font-mono-code">{String(db.systemSettings.maintenanceMode)}</strong>
            </div>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(roleDialog)}
          title={t('admin.rbacTitle')}
          description={`${roleDialog?.email} → ${roleDialog?.nextRole}`}
          destructive
          requireReason
          requireMfa
          onCancel={() => setRoleDialog(null)}
          onConfirm={({ reason }) => {
            if (roleDialog && adminUser) {
              novaService.adminUpdateAdminRole(
                roleDialog.id,
                roleDialog.nextRole,
                { id: adminUser.id, name: adminUser.name, role: adminUser.role },
                reason
              );
              pushToast(t('app.save'), 'success');
            }
            setRoleDialog(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

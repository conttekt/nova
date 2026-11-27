import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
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
import { ADMIN_E2EE_NOTICE } from './AdminAuthAndOverview';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import type { AdminRole, ReportStatus } from '@/src/types/nova';

export function AdminReportsPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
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
    <AdminShell title="Moderation & Reports Queue" breadcrumb="NOVA Admin / Reports">
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs">
          <Lock className="h-4 w-4 shrink-0 text-[var(--nv-primary)]" />
          <span>{ADMIN_E2EE_NOTICE}</span>
        </div>

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Filter by report ID, target user, or reason..."
          activeStatus={statusFilter}
          onStatusChange={setStatusFilter}
          statuses={[
            { id: 'all', label: 'All' },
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
              header: 'Case ID',
              render: (r) => <bdi dir="ltr" className="font-mono-code font-bold">{r.id}</bdi>,
            },
            {
              key: 'target',
              header: 'Reported User',
              render: (r) => (
                <div>
                  <p className="font-bold">{r.targetUserName}</p>
                  <bdi dir="ltr" className="text-xs text-[var(--nv-on-surface-variant)]">{r.targetHandle}</bdi>
                </div>
              ),
            },
            { key: 'reason', header: 'Reason', render: (r) => r.reason },
            { key: 'status', header: 'Status', render: (r) => <ModerationBadge status={r.status} /> },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  const report = db.reports.find((r) => r.id === id) ?? db.reports[0];
  const [dialog, setDialog] = useState<{
    nextStatus: ReportStatus;
    label: string;
    sensitive: boolean;
  } | null>(null);

  if (!report) return null;

  return (
    <AdminShell
      title={`Report Investigation • ${report.id}`}
      breadcrumb={`NOVA Admin / Reports / ${report.id}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">{report.reason}</h2>
              <ModerationBadge status={report.status} />
            </div>
            <p className="mt-1 text-xs text-[var(--nv-on-surface-variant)]">
              Reported by {report.reporterName} • Target: {report.targetUserName} ({report.targetHandle})
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/admin/reports')}>
            Back to Queue
          </Button>
        </div>

        {/* MANDATORY E2EE Boundary Notice */}
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-1.5">
          <p className="flex items-center gap-2 text-sm font-bold text-[var(--nv-on-surface)]">
            <Lock className="h-4 w-4 text-amber-500" />
            <span>Encrypted Conversation Boundary</span>
          </p>
          <p className="text-sm font-semibold text-[var(--nv-on-surface)]">{ADMIN_E2EE_NOTICE}</p>
        </div>

        {/* User-Submitted Evidence ONLY */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">User-Submitted Report Evidence</h3>
            <span className="text-xs text-[var(--nv-success)] font-semibold">
              Reporter Consent Recorded:{' '}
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
          <h3 className="text-sm font-bold">Case Resolution</h3>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => setDialog({ nextStatus: 'resolved', label: 'Resolve Report & Warn User', sensitive: false })}
            >
              Resolve
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDialog({ nextStatus: 'dismissed', label: 'Dismiss Report', sensitive: false })}
            >
              Dismiss
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              onClick={() => setDialog({ nextStatus: 'escalated', label: 'Escalate to Senior Compliance', sensitive: true })}
            >
              Escalate
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setDialog({ nextStatus: 'resolved', label: 'Suspend Target User & Resolve', sensitive: true })}
            >
              Suspend Target
            </Button>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(dialog)}
          title={dialog?.label || 'Confirm Report Action'}
          description="All report resolutions require a documented reason and are appended to the audit log."
          confirmLabel="Confirm & Log Action"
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
              if (dialog.label.includes('Suspend')) {
                novaService.adminUpdateUserStatus({
                  userId: report.targetUserId,
                  status: 'suspended',
                  reason: `Suspended via report ${report.id}: ${reason}`,
                  adminId: adminUser.id,
                  adminName: adminUser.name,
                  adminRole: adminUser.role,
                });
              }
              pushToast(`Report ${report.id} marked ${dialog.nextStatus}`, 'success');
            }
            setDialog(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

export function AdminGroupsPage() {
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const groups = db.conversations.filter((c) => c.type === 'group');
  const [resetTarget, setResetTarget] = useState<string | null>(null);

  return (
    <AdminShell title="Groups Moderation (Metadata Only)" breadcrumb="NOVA Admin / Groups">
      <div className="space-y-4">
        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs">
          {ADMIN_E2EE_NOTICE} Admins can inspect group metadata and revoke compromised invite codes.
        </div>

        <DataTable
          rows={groups}
          rowKey={(g) => g.id}
          columns={[
            { key: 'title', header: 'Group Title', render: (g) => <span className="font-bold">{g.title}</span> },
            { key: 'members', header: 'Members', align: 'right', render: (g) => g.members.length },
            {
              key: 'invite',
              header: 'Invite Code',
              render: (g) => <bdi dir="ltr" className="font-mono-code text-xs">{g.inviteCode || 'None'}</bdi>,
            },
            {
              key: 'action',
              header: 'Moderation',
              align: 'right',
              render: (g) => (
                <Button size="sm" variant="secondary" onClick={() => setResetTarget(g.id)}>
                  Revoke Invite Link
                </Button>
              ),
            },
          ]}
        />

        <ConfirmDialog
          open={Boolean(resetTarget)}
          title="Revoke Group Invite Link?"
          description="Existing invite links will stop working immediately. Audit reason required."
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
              pushToast('Group invite link revoked & logged', 'success');
            }
            setResetTarget(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

export function AdminFakeAccountsPage() {
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AdminShell title="Fake Account & Spam Detection" breadcrumb="NOVA Admin / Risk Signals">
      <div className="space-y-4">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] p-3.5 text-xs">
          Signals are computed strictly from metadata (rate limits, device counts, lookup bursts) — never message content.
        </div>

        <DataTable
          rows={db.riskSignals}
          rowKey={(s) => s.id}
          columns={[
            {
              key: 'user',
              header: 'Account',
              render: (s) => (
                <div>
                  <p className="font-bold">{s.displayName}</p>
                  <bdi dir="ltr" className="font-mono-code text-xs">@{s.username}</bdi>
                </div>
              ),
            },
            { key: 'signal', header: 'Heuristic Signal', render: (s) => s.signal },
            {
              key: 'score',
              header: 'Risk Score',
              align: 'right',
              render: (s) => (
                <span className={`font-mono-code font-bold ${s.score >= 70 ? 'text-red-500' : 'text-amber-500'}`}>
                  {s.score}/100
                </span>
              ),
            },
            {
              key: 'review',
              header: 'Action',
              align: 'right',
              render: (s) =>
                s.reviewed ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500">
                    <CheckCircle2 className="h-4 w-4" /> Reviewed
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
                        pushToast('Risk signal marked reviewed', 'success');
                      }
                    }}
                  >
                    Mark Reviewed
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
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <AdminShell title="AI Configuration & Usage" breadcrumb="NOVA Admin / AI">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="Daily AI Requests" value="12,480" delta="+8.4%" />
          <MetricCard label="Avg Gateway Latency" value="410 ms" />
          <MetricCard label="Daily Spend Cap" value={`$${db.systemSettings.aiDailySpendCapUsd}`} />
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">Global NOVA AI Worker Toggle</h2>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                Prompt text is never logged in ai_usage; only token & latency metrics are recorded.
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
                  pushToast('AI global setting updated', 'success');
                }
              }}
              className="h-5 w-5 accent-[var(--nv-primary)]"
            />
          </div>
        </div>

        <ChartWithTableToggle
          title="AI Feature Invocation Breakdown (24h)"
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
  return (
    <AdminShell title="Platform Analytics & Statistics" breadcrumb="NOVA Admin / Analytics">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="OTP Verification Rate" value="98.4%" />
          <MetricCard label="Call Connection Rate" value="96.9%" />
          <MetricCard label="Median Report Triage" value="18m" />
        </div>
        <ChartWithTableToggle
          title="Weekly Active User Retention (%)"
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
  const db = useNovaDb();
  return (
    <AdminShell title="Immutable Audit Log" breadcrumb="NOVA Admin / Audit Log">
      <DataTable
        rows={db.auditLog}
        rowKey={(a) => a.id}
        columns={[
          { key: 'id', header: 'ID', render: (a) => <bdi dir="ltr" className="font-mono-code text-xs">{a.id}</bdi> },
          {
            key: 'actor',
            header: 'Admin',
            render: (a) => (
              <div className="flex items-center gap-2">
                <span className="font-bold">{a.adminName}</span>
                <RoleBadge role={a.adminRole} />
              </div>
            ),
          },
          { key: 'action', header: 'Action', render: (a) => <bdi dir="ltr" className="font-mono-code text-xs">{a.action}</bdi> },
          { key: 'details', header: 'Reason / Details', render: (a) => a.details },
          {
            key: 'time',
            header: 'Timestamp',
            align: 'right',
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
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  const [roleDialog, setRoleDialog] = useState<{ id: string; email: string; nextRole: AdminRole } | null>(null);

  return (
    <AdminShell title="Admin Roles & System Settings" breadcrumb="NOVA Admin / Settings">
      <div className="space-y-6">
        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>RBAC Admin Roster (Role Changes Require Reason + MFA)</span>
          </h2>
          <div className="space-y-2">
            {db.adminRoster.map((adm) => (
              <div key={adm.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--nv-surface-low)] p-3">
                <div>
                  <p className="text-sm font-bold">{adm.name}</p>
                  <p className="text-xs text-[var(--nv-on-surface-variant)]">{adm.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <RoleBadge role={adm.role} />
                  <select
                    aria-label={`Change role for ${adm.name}`}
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
          <h2 className="text-sm font-bold">System Guardrails & Rate Limits</h2>
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>OTP Rate Limit / Hour</span>
              <strong className="font-mono-code">{db.systemSettings.rateLimitOtpPerHour}</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>Max Group Call Participants</span>
              <strong className="font-mono-code">{db.systemSettings.maxGroupCallParticipants}</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>Contact Hash Retention</span>
              <strong className="font-mono-code">{db.systemSettings.contactHashRetentionDays} days</strong>
            </div>
            <div className="rounded-xl bg-[var(--nv-surface-low)] p-3 flex justify-between">
              <span>Maintenance Mode</span>
              <strong className="font-mono-code">{String(db.systemSettings.maintenanceMode)}</strong>
            </div>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(roleDialog)}
          title="Confirm Admin Role Change"
          description={`Change role for ${roleDialog?.email} to ${roleDialog?.nextRole}? Requires audit reason and MFA re-entry.`}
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
              pushToast('Admin role updated and logged', 'success');
            }
            setRoleDialog(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

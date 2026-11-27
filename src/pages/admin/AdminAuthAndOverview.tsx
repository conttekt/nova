import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Flag,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AdminShell } from '@/src/layouts/AdminShell';
import { Button, TextField, Avatar } from '@/src/components/common/CoreUI';
import { ConfirmDialog } from '@/src/components/common/StatesAndModals';
import {
  ChartWithTableToggle,
  DataTable,
  FilterBar,
  MetricCard,
  ModerationBadge,
} from '@/src/components/admin/AdminComponents';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export const ADMIN_E2EE_NOTICE =
  'Content unavailable — end-to-end encrypted. Only user-submitted reports are reviewable.';

export function AdminSignInPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const setAdminSession = useAppStore((s) => s.setAdminSession);
  const pushToast = useAppStore((s) => s.pushToast);

  const [email, setEmail] = useState('secops@novachat.example');
  const [password, setPassword] = useState('nova-admin-demo');
  const [mfaCode, setMfaCode] = useState('123456');
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = db.adminRoster.find(
      (a) => a.email.toLowerCase() === email.trim().toLowerCase() && a.active
    );
    if (!matched) {
      setError('Admin account not found or inactive.');
      return;
    }
    if (password.trim().length < 4) {
      setError('Enter your admin password.');
      return;
    }
    if (mfaCode.trim() !== '123456') {
      setError('Invalid TOTP MFA code (use 123456 for demo).');
      return;
    }
    setError(null);
    setAdminSession(matched, true);
    novaService.appendAudit({
      adminId: matched.id,
      adminName: matched.name,
      adminRole: matched.role,
      action: 'admin.mfa_sign_in',
      targetType: 'system',
      targetId: matched.id,
      result: 'success',
      details: `Signed in with TOTP MFA (${matched.role})`,
    });
    pushToast(`Signed in as ${matched.name} (${matched.role})`, 'success');
    navigate('/admin');
  };

  return (
    <div className="min-h-screen bg-[#060E20] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-[#0B1326] p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight uppercase">NOVA Admin</h1>
            <p className="text-xs text-blue-300">Role-Guarded SecOps Console • MFA Required</p>
          </div>
        </div>

        <form onSubmit={handleSignIn} className="space-y-4">
          <TextField
            label="Admin Email"
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <TextField
            label="Password"
            type="password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <TextField
            label="TOTP MFA Code (Demo: 123456)"
            dir="ltr"
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            hint="Mandatory 6-digit authenticator step"
            required
          />

          {error && <p className="text-xs font-semibold text-red-400">{error}</p>}

          <Button type="submit" size="lg" className="w-full">
            <KeyRound className="h-4 w-4" />
            <span>Verify MFA & Enter Console</span>
          </Button>
        </form>

        <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Quick Demo Role Switcher
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {db.adminRoster.map((adm) => (
              <button
                key={adm.id}
                type="button"
                onClick={() => setEmail(adm.email)}
                className="rounded-xl bg-white/5 px-2.5 py-2 text-start text-[11px] hover:bg-white/10 cursor-pointer"
              >
                <p className="font-bold text-white">{adm.role.replace('_', ' ')}</p>
                <p className="truncate text-slate-400">{adm.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminOverviewPage() {
  const navigate = useNavigate();
  const db = useNovaDb();

  const openReports = db.reports.filter((r) => r.status === 'open' || r.status === 'in_review').length;
  const flaggedUsers = db.profiles.filter((p) => p.status === 'flagged' || p.status === 'suspended').length;

  return (
    <AdminShell title="Security & Operations Overview" breadcrumb="NOVA Admin / Overview">
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 text-xs">
          <Lock className="h-5 w-5 shrink-0 text-[var(--nv-primary)]" />
          <div>
            <p className="font-bold text-[var(--nv-on-surface)]">Zero-Knowledge Enclave Boundary</p>
            <p className="mt-0.5 text-[var(--nv-on-surface-variant)]">{ADMIN_E2EE_NOTICE}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Active Accounts" value={db.profiles.length} delta="+14.2%" icon={<Users className="h-4 w-4 text-blue-500" />} />
          <MetricCard label="Open Reports" value={openReports} icon={<Flag className="h-4 w-4 text-amber-500" />} />
          <MetricCard label="Flagged Accounts" value={flaggedUsers} icon={<ShieldAlert className="h-4 w-4 text-red-500" />} />
          <MetricCard label="Audit Log Entries" value={db.auditLog.length} icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />} />
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartWithTableToggle
              title="Daily Relay Volume (Metadata Only, Thousands)"
              series={[
                { label: 'Mon', value: 142, unit: 'k' },
                { label: 'Tue', value: 168, unit: 'k' },
                { label: 'Wed', value: 159, unit: 'k' },
                { label: 'Thu', value: 194, unit: 'k' },
                { label: 'Fri', value: 218, unit: 'k' },
                { label: 'Sat', value: 181, unit: 'k' },
                { label: 'Sun', value: 175, unit: 'k' },
              ]}
            />
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Priority Moderation Queue</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('/admin/reports')}>
                View All
              </Button>
            </div>
            {db.reports.slice(0, 3).map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => navigate(`/admin/reports/${rep.id}`)}
                className="flex w-full items-center justify-between gap-2 rounded-xl bg-[var(--nv-surface-low)] p-3 text-start hover:bg-[var(--nv-surface-container)] cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{rep.targetUserName}</p>
                  <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">{rep.reason}</p>
                </div>
                <ModerationBadge status={rep.status} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminUsersPage() {
  const navigate = useNavigate();
  const db = useNovaDb();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const rows = db.profiles.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <AdminShell title="Users & Identity Directory" breadcrumb="NOVA Admin / Users">
      <div className="space-y-4">
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search user name or @handle..."
          activeStatus={statusFilter}
          onStatusChange={setStatusFilter}
          statuses={[
            { id: 'all', label: 'All Status' },
            { id: 'active', label: 'Active' },
            { id: 'flagged', label: 'Flagged' },
            { id: 'suspended', label: 'Suspended' },
            { id: 'banned', label: 'Banned' },
          ]}
        />

        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/admin/users/${r.id}`)}
          columns={[
            {
              key: 'user',
              header: 'Identity',
              render: (r) => (
                <div className="flex items-center gap-2.5">
                  <Avatar name={r.displayName} color={r.avatarColor} size="sm" />
                  <div>
                    <p className="font-bold">{r.displayName}</p>
                    <bdi dir="ltr" className="font-mono-code text-xs text-[var(--nv-on-surface-variant)]">
                      @{r.username}
                    </bdi>
                  </div>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <ModerationBadge status={r.status} />,
            },
            {
              key: 'trust',
              header: 'Trust Score',
              align: 'right',
              render: (r) => <span className="font-mono-code font-bold">{r.trustScore ?? 95}/100</span>,
            },
            {
              key: 'key',
              header: 'Public Key',
              render: (r) => <bdi dir="ltr" className="font-mono-code text-xs">{r.publicKeyFingerprint}</bdi>,
            },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminUserDetailPage() {
  const { id = 'usr-alex' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);

  const user = db.profiles.find((p) => p.id === id) ?? db.profiles[0];
  const [confirmAction, setConfirmAction] = useState<{
    status: 'active' | 'flagged' | 'suspended' | 'banned';
    label: string;
    sensitive: boolean;
  } | null>(null);

  return (
    <AdminShell
      title={`User Dossier • ${user.displayName}`}
      breadcrumb={`NOVA Admin / Users / @${user.username}`}
    >
      <div className="space-y-5">
        {/* Master Identity Card */}
        <div className="flex flex-col gap-4 rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={user.displayName} color={user.avatarColor} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{user.displayName}</h2>
                <bdi dir="ltr" className="font-mono-code text-xs text-[var(--nv-primary)]">
                  @{user.username}
                </bdi>
                <ModerationBadge status={user.status} />
              </div>
              <p className="mt-1 text-xs text-[var(--nv-on-surface-variant)]">
                Public Key: <bdi dir="ltr" className="font-mono-code">{user.publicKeyFingerprint}</bdi> • Registered{' '}
                {new Date(user.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/admin/users')}>
            Back to Directory
          </Button>
        </div>

        {/* Strict Zero-Knowledge E2EE Boundary */}
        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 text-xs">
          <p className="font-bold text-[var(--nv-on-surface)]">Zero-Knowledge Enclave Notice</p>
          <p className="mt-1 text-[var(--nv-on-surface-variant)]">
            {ADMIN_E2EE_NOTICE} Passwords, OTPs, and private encryption keys are never visible in admin dashboards.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="Trust & Safety" value={`${user.trustScore ?? 90}/100`} />
          <MetricCard label="Risk Flags" value={user.riskFlags ?? 0} />
          <MetricCard label="Phone / Email" value={user.phoneVerified ? 'Verified' : 'Unverified'} />
        </div>

        {/* Enforcement Center */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Moderation Enforcement Actions (Audit Logged)</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setConfirmAction({ status: 'active', label: 'Restore Active Status', sensitive: false })
              }
            >
              Restore Active
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              onClick={() =>
                setConfirmAction({ status: 'flagged', label: 'Flag Account for Review', sensitive: false })
              }
            >
              Flag Account
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() =>
                setConfirmAction({ status: 'suspended', label: 'Suspend Account (30 Days)', sensitive: true })
              }
            >
              Suspend Account
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() =>
                setConfirmAction({ status: 'banned', label: 'Permanent Account Ban', sensitive: true })
              }
            >
              Permanent Ban
            </Button>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={confirmAction?.label || 'Confirm Action'}
          description={`Apply "${confirmAction?.status}" status to @${user.username}. This action is recorded in the immutable audit log.`}
          confirmLabel="Execute & Write Audit Log"
          destructive={confirmAction?.sensitive}
          requireReason
          requireMfa={Boolean(confirmAction?.sensitive)}
          onCancel={() => setConfirmAction(null)}
          onConfirm={({ reason }) => {
            if (confirmAction && adminUser) {
              novaService.adminUpdateUserStatus({
                userId: user.id,
                status: confirmAction.status,
                reason,
                adminId: adminUser.id,
                adminName: adminUser.name,
                adminRole: adminUser.role,
              });
              pushToast(`Updated @${user.username} -> ${confirmAction.status}`, 'success');
            }
            setConfirmAction(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

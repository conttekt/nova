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
import { useTranslation } from 'react-i18next';
import { AdminShell } from '@/src/layouts/AdminShell';
import { Avatar, Button, DemoModeBanner, TextField } from '@/src/components/common/CoreUI';
import { ConfirmDialog } from '@/src/components/common/StatesAndModals';
import {
  ChartWithTableToggle,
  DataTable,
  FilterBar,
  MetricCard,
  ModerationBadge,
} from '@/src/components/admin/AdminComponents';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';

export function useAdminBoundaryNotice(): { title: string; body: string } {
  const { t } = useTranslation();
  return FEATURE_FLAGS.ENABLE_REAL_E2EE
    ? { title: t('admin.boundaryTitle'), body: t('admin.e2eeUnavailable') }
    : { title: t('admin.demoBoundaryTitle'), body: t('admin.demoBoundaryNotice') };
}

export function AdminSignInPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const setAdminSession = useAppStore((s) => s.setAdminSession);
  const pushToast = useAppStore((s) => s.pushToast);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await novaService.adminSignIn({ email, password, mfaCode });
    setSubmitting(false);
    if (!res.ok || !res.admin) {
      setError(res.error || 'Admin verification failed.');
      return;
    }
    setAdminSession(res.admin, true);
    pushToast(`${res.admin.name} (${res.admin.role})`, 'success');
    navigate('/admin');
  };

  return (
    <div className="min-h-screen bg-[#060E20] text-slate-100 flex flex-col">
      <DemoModeBanner />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-[#0B1326] p-6 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight uppercase">{t('admin.wordmark')}</h1>
              <p className="text-xs text-blue-300">{t('admin.signInSubtitle')}</p>
            </div>
          </div>

          <form onSubmit={handleSignIn} className="space-y-4">
            <TextField
              label={t('admin.emailLabel')}
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <TextField
              label={t('admin.passwordLabel')}
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <TextField
              label={FEATURE_FLAGS.DEMO_MODE ? t('admin.mfaLabelDemo') : t('admin.mfaLabel')}
              dir="ltr"
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
              hint={t('admin.mfaHint')}
              required
            />

            {error && <p className="text-xs font-semibold text-red-400">{error}</p>}

            <Button type="submit" size="lg" disabled={submitting} className="w-full">
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? t('admin.signingIn') : t('admin.signInBtn')}</span>
            </Button>
          </form>

          {FEATURE_FLAGS.DEMO_MODE && (
            <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t('admin.quickDemoSwitcher')}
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
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const boundary = useAdminBoundaryNotice();

  const openReports = db.reports.filter((r) => r.status === 'open' || r.status === 'in_review').length;
  const flaggedUsers = db.profiles.filter((p) => p.status === 'flagged' || p.status === 'suspended').length;

  return (
    <AdminShell title={t('admin.overviewTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.overview')}`}>
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 text-xs">
          <Lock className="h-5 w-5 shrink-0 text-[var(--nv-primary)]" />
          <div>
            <p className="font-bold text-[var(--nv-on-surface)]">{boundary.title}</p>
            <p className="mt-0.5 text-[var(--nv-on-surface-variant)]">{boundary.body}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label={t('admin.activeAccounts')} value={db.profiles.length} delta="+14.2%" icon={<Users className="h-4 w-4 text-blue-500" />} />
          <MetricCard label={t('admin.openReports')} value={openReports} icon={<Flag className="h-4 w-4 text-amber-500" />} />
          <MetricCard label={t('admin.flaggedAccounts')} value={flaggedUsers} icon={<ShieldAlert className="h-4 w-4 text-red-500" />} />
          <MetricCard label={t('admin.auditEntries')} value={db.auditLog.length} icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />} />
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartWithTableToggle
              title={t('admin.dailyRelayTitle')}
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
              <h2 className="text-sm font-bold">{t('admin.priorityQueue')}</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('/admin/reports')}>
                {t('admin.viewAll')}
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
  const { t } = useTranslation();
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
    <AdminShell title={t('admin.usersTitle')} breadcrumb={`${t('admin.wordmark')} / ${t('admin.users')}`}>
      <div className="space-y-4">
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder={t('admin.searchUsersPlaceholder')}
          activeStatus={statusFilter}
          onStatusChange={setStatusFilter}
          statuses={[
            { id: 'all', label: t('admin.allStatus') },
            { id: 'active', label: t('admin.active') },
            { id: 'flagged', label: t('admin.flagged') },
            { id: 'suspended', label: t('admin.suspended') },
            { id: 'banned', label: t('admin.banned') },
          ]}
        />

        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/admin/users/${r.id}`)}
          columns={[
            {
              key: 'user',
              header: t('admin.identityCol'),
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
              header: t('admin.statusCol'),
              render: (r) => <ModerationBadge status={r.status} />,
            },
            {
              key: 'trust',
              header: t('admin.trustScoreCol'),
              align: 'end',
              render: (r) => <span className="font-mono-code font-bold">{r.trustScore ?? 95}/100</span>,
            },
            {
              key: 'key',
              header: t('admin.publicKeyCol'),
              render: (r) => <bdi dir="ltr" className="font-mono-code text-xs">{r.publicKeyFingerprint}</bdi>,
            },
          ]}
        />
      </div>
    </AdminShell>
  );
}

export function AdminUserDetailPage() {
  const { t } = useTranslation();
  const { id = 'usr-alex' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const adminUser = useAppStore((s) => s.adminUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const boundary = useAdminBoundaryNotice();

  const user = db.profiles.find((p) => p.id === id) ?? db.profiles[0];
  const [confirmAction, setConfirmAction] = useState<{
    status: 'active' | 'flagged' | 'suspended' | 'banned';
    label: string;
    sensitive: boolean;
  } | null>(null);

  return (
    <AdminShell
      title={`${user.displayName}`}
      breadcrumb={`${t('admin.wordmark')} / ${t('admin.users')} / @${user.username}`}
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
                {t('admin.publicKeyCol')}: <bdi dir="ltr" className="font-mono-code">{user.publicKeyFingerprint}</bdi> •{' '}
                <bdi dir="ltr">{new Date(user.createdAt).toLocaleDateString()}</bdi>
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/admin/users')}>
            {t('admin.backToDirectory')}
          </Button>
        </div>

        {/* Boundary Notice */}
        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 text-xs">
          <p className="font-bold text-[var(--nv-on-surface)]">{boundary.title}</p>
          <p className="mt-1 text-[var(--nv-on-surface-variant)]">{boundary.body}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label={t('admin.trustSafety')} value={`${user.trustScore ?? 90}/100`} />
          <MetricCard label={t('admin.riskFlags')} value={user.riskFlags ?? 0} />
          <MetricCard
            label={t('admin.phoneEmail')}
            value={user.phoneVerified ? t('settings.verified') : t('admin.unverified')}
          />
        </div>

        {/* Enforcement Center */}
        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-5 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>{t('admin.enforcementActions')}</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setConfirmAction({ status: 'active', label: t('admin.restoreActive'), sensitive: false })
              }
            >
              {t('admin.restoreActive')}
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              onClick={() =>
                setConfirmAction({ status: 'flagged', label: t('admin.flagAccount'), sensitive: false })
              }
            >
              {t('admin.flagAccount')}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() =>
                setConfirmAction({ status: 'suspended', label: t('admin.suspendAccount'), sensitive: true })
              }
            >
              {t('admin.suspendAccount')}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() =>
                setConfirmAction({ status: 'banned', label: t('admin.permanentBan'), sensitive: true })
              }
            >
              {t('admin.permanentBan')}
            </Button>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={confirmAction?.label || t('app.confirm')}
          description={`@${user.username} → ${confirmAction?.status}`}
          confirmLabel={t('app.confirm')}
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
              pushToast(`@${user.username} → ${confirmAction.status}`, 'success');
            }
            setConfirmAction(null);
          }}
        />
      </div>
    </AdminShell>
  );
}

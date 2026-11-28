import { FEATURE_FLAGS } from '@/src/lib/flags';
import type {
  AdminRole,
  AdminUserRecord,
  AuditLogEntry,
  Profile,
  ReportStatus,
  SystemSettingsState,
} from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export function createAdminService(ctx: StoreContext) {
  const appendAudit = (
    entry: Omit<AuditLogEntry, 'id' | 'createdAt' | 'ip'>
  ): AuditLogEntry => {
    const db = ctx.getDb();
    const record: AuditLogEntry = {
      ...entry,
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      ip: '198.51.100.42',
      createdAt: new Date().toISOString(),
    };
    db.auditLog.unshift(record);
    ctx.persist();
    return record;
  };

  return {
    appendAudit,

    async adminSignIn(params: {
      email: string;
      password: string;
      mfaCode: string;
    }): Promise<{ ok: boolean; admin?: AdminUserRecord; error?: string }> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const email = params.email.trim().toLowerCase();
      const password = params.password.trim();
      const mfaCode = params.mfaCode.trim();

      if (!email || !password || !/^\d{6}$/.test(mfaCode)) {
        return {
          ok: false,
          error: 'Enter your admin email, password, and 6-digit TOTP MFA code.',
        };
      }

      if (configured && client) {
        try {
          const { data, error } = await client.functions.invoke('admin-sign-in', {
            body: { email, password, mfaCode },
          });
          if (error) {
            return {
              ok: false,
              error: error.message || 'Server-side admin verification failed.',
            };
          }
          const res = data as { ok?: boolean; admin?: AdminUserRecord; error?: string } | null;
          if (!res?.ok || !res.admin) {
            return { ok: false, error: res?.error || 'Admin access denied by server.' };
          }
          return { ok: true, admin: res.admin };
        } catch {
          return { ok: false, error: 'Admin verification service unreachable.' };
        }
      }

      if (!FEATURE_FLAGS.DEMO_MODE) {
        return {
          ok: false,
          error:
            'Admin sign-in requires a configured Supabase backend (admin-sign-in Edge Function) or VITE_DEMO_MODE=true.',
        };
      }

      const matched = db.adminRoster.find(
        (a) => a.email.toLowerCase() === email && a.active
      );
      if (!matched || password !== 'nova-admin-demo' || mfaCode !== '123456') {
        return { ok: false, error: 'Invalid demo admin credentials or MFA code.' };
      }

      appendAudit({
        adminId: matched.id,
        adminName: matched.name,
        adminRole: matched.role,
        action: 'admin.mfa_sign_in',
        targetType: 'system',
        targetId: matched.id,
        result: 'success',
        details: `Signed in with TOTP MFA (${matched.role})`,
      });
      return { ok: true, admin: matched };
    },

    adminUpdateUserStatus(params: {
      userId: string;
      status: Profile['status'];
      reason: string;
      adminId: string;
      adminName: string;
      adminRole: AdminRole;
    }): void {
      const target = ctx.getDb().profiles.find((p) => p.id === params.userId);
      if (!target) return;
      target.status = params.status;
      appendAudit({
        adminId: params.adminId,
        adminName: params.adminName,
        adminRole: params.adminRole,
        action: `user.status_${params.status}`,
        targetType: 'user',
        targetId: params.userId,
        result: 'success',
        details: params.reason,
      });
    },

    adminResolveReport(params: {
      reportId: string;
      status: ReportStatus;
      resolutionNotes: string;
      adminId: string;
      adminName: string;
      adminRole: AdminRole;
    }): void {
      const report = ctx.getDb().reports.find((r) => r.id === params.reportId);
      if (!report) return;
      report.status = params.status;
      report.resolutionNotes = params.resolutionNotes;
      report.resolvedAt = new Date().toISOString();
      appendAudit({
        adminId: params.adminId,
        adminName: params.adminName,
        adminRole: params.adminRole,
        action: `report.${params.status}`,
        targetType: 'report',
        targetId: params.reportId,
        result: 'success',
        details: params.resolutionNotes,
      });
    },

    adminUpdateSystemSettings(
      patch: Partial<SystemSettingsState>,
      admin: { id: string; name: string; role: AdminRole },
      reason: string
    ): void {
      const db = ctx.getDb();
      db.systemSettings = { ...db.systemSettings, ...patch };
      appendAudit({
        adminId: admin.id,
        adminName: admin.name,
        adminRole: admin.role,
        action: 'system.settings_updated',
        targetType: 'system',
        targetId: 'global-config',
        result: 'success',
        details: `${reason} (${Object.keys(patch).join(', ')})`,
      });
    },

    adminUpdateAdminRole(
      targetAdminId: string,
      nextRole: AdminRole,
      actor: { id: string; name: string; role: AdminRole },
      reason: string
    ): void {
      const target = ctx.getDb().adminRoster.find((a) => a.id === targetAdminId);
      if (!target) return;
      target.role = nextRole;
      appendAudit({
        adminId: actor.id,
        adminName: actor.name,
        adminRole: actor.role,
        action: 'role.updated',
        targetType: 'role',
        targetId: targetAdminId,
        result: 'success',
        details: `Changed ${target.email} role to ${nextRole}: ${reason}`,
      });
    },

    adminMarkRiskSignalReviewed(
      signalId: string,
      actor: { id: string; name: string; role: AdminRole }
    ): void {
      const sig = ctx.getDb().riskSignals.find((s) => s.id === signalId);
      if (!sig) return;
      sig.reviewed = true;
      appendAudit({
        adminId: actor.id,
        adminName: actor.name,
        adminRole: actor.role,
        action: 'risk_signal.reviewed',
        targetType: 'user',
        targetId: sig.userId,
        result: 'success',
        details: `Marked risk signal ${signalId} reviewed`,
      });
    },
  };
}

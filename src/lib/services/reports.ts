import { FEATURE_FLAGS } from '@/src/lib/flags';
import { createInitialDatabase, type NovaDatabase } from './mockDb';
import { DB_STORAGE_KEY, type StoreContext } from './storeContext';
import type {
  AiSettings,
  NotificationSettings,
  PrivacySettings,
  ReportRecord,
} from '@/src/types/nova';

export function createReportsAndSettingsService(ctx: StoreContext) {
  return {
    updatePrivacy(patch: Partial<PrivacySettings>): PrivacySettings {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      db.privacy = { ...db.privacy, ...patch };
      ctx.persist();
      if (configured && client) {
        void client.from('privacy_settings').upsert({
          user_id: db.me.id,
          last_seen: db.privacy.lastSeen,
          online: db.privacy.online,
          photo: db.privacy.photo,
          about: db.privacy.about,
          status_audience: db.privacy.statusAudience,
          read_receipts: db.privacy.readReceipts,
          discoverable_by_phone: db.privacy.discoverableByPhone,
          discoverable_by_username: db.privacy.discoverableByUsername,
          lock_screen_preview: db.privacy.lockScreenPreview,
        });
      }
      return db.privacy;
    },

    updateNotifications(patch: Partial<NotificationSettings>): NotificationSettings {
      const db = ctx.getDb();
      db.notifications = { ...db.notifications, ...patch };
      ctx.persist();
      return db.notifications;
    },

    updateAiSettings(patch: Partial<AiSettings>): AiSettings {
      const db = ctx.getDb();
      db.aiSettings = { ...db.aiSettings, ...patch };
      ctx.persist();
      return db.aiSettings;
    },

    updateTwoStep(patch: Partial<NovaDatabase['twoStep']>): NovaDatabase['twoStep'] {
      const db = ctx.getDb();
      db.twoStep = { ...db.twoStep, ...patch };
      ctx.persist();
      return db.twoStep;
    },

    revokeDevice(deviceId: string): void {
      const db = ctx.getDb();
      db.devices = db.devices.filter((d) => d.id !== deviceId || d.isCurrent);
      ctx.persist();
    },

    submitUserReport(params: {
      targetUserId: string;
      reason: string;
      excerpt: string;
      conversationId?: string;
    }): ReportRecord {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const target = db.profiles.find((p) => p.id === params.targetUserId);
      const createdAt = new Date().toISOString();
      const report: ReportRecord = {
        id: `REP-${Math.floor(1000 + Math.random() * 9000)}`,
        reporterId: db.me.id,
        reporterName: db.me.displayName,
        targetUserId: params.targetUserId,
        targetUserName: target?.displayName ?? 'Unknown User',
        targetHandle: `@${target?.username ?? 'unknown'}`,
        targetConversationId: params.conversationId,
        reason: params.reason,
        userSubmittedEvidence: [
          {
            senderLabel: `User-Submitted Evidence (@${target?.username ?? 'user'})`,
            excerpt: params.excerpt,
            timestamp: createdAt,
          },
        ],
        consentRecordedAt: createdAt,
        status: 'open',
        priority: 'high',
        createdAt,
      };
      db.reports.unshift(report);
      ctx.persist();

      if (configured && client) {
        void client.from('reports').insert({
          id: report.id,
          reporter_id: db.me.id,
          target_user_id: report.targetUserId,
          target_conversation_id: report.targetConversationId ?? null,
          reason: report.reason,
          user_submitted_evidence: report.userSubmittedEvidence,
          consent_recorded_at: report.consentRecordedAt,
          status: report.status,
          priority: report.priority,
          created_at: report.createdAt,
        });
      }
      return report;
    },

    exportMyDataJson(): string {
      const db = ctx.getDb();
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          profile: db.me,
          privacy: db.privacy,
          devices: db.devices.map((d) => ({
            name: d.name,
            platform: d.platform,
            fingerprint: d.fingerprint,
          })),
          conversationsCount: db.conversations.length,
          note: FEATURE_FLAGS.ENABLE_REAL_E2EE
            ? 'Message ciphertext resides on device; plaintext export reflects local client state only.'
            : 'Demo encryption interface active; export reflects local client state only.',
        },
        null,
        2
      );
    },

    deleteAccount(): void {
      ctx.setDb(createInitialDatabase());
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(DB_STORAGE_KEY);
      }
    },
  };
}

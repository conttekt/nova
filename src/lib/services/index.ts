import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { useAppStore } from '@/src/store/useAppStore';
import { createInitialDatabase, type NovaDatabase } from './mockDb';
import {
  DB_STORAGE_KEY,
  type PendingEncryptedMedia,
  type StoreContext,
} from './storeContext';
import { createAuthAndSyncService } from './auth';
import { createProfilesService } from './profiles';
import { createConversationsService } from './conversations';
import { canPerformGroupAction, createGroupsService, type GroupPermissionAction } from './groups';
import { createMessagesService } from './messages';
import { createMediaService } from './media';
import { createStatusService } from './status';
import { createCallsService } from './calls';
import { createAiService } from './ai';
import { createReportsAndSettingsService } from './reports';
import { createAdminService } from './admin';
import {
  checkSystemStatus,
  probeBackendReadiness,
  type SystemStatusReport,
} from './systemStatus';

export { canPerformGroupAction, type GroupPermissionAction };
export type { SystemStatusReport, SystemCheckItem, SystemCheckState } from './systemStatus';

export class NovaDataStore {
  private db: NovaDatabase;
  private listeners = new Set<() => void>();
  private hydratedSupabase = false;
  private supabaseOverride?: { configured: boolean; client: SupabaseClient | null };

  private readonly ctx: StoreContext;
  private readonly authSvc: ReturnType<typeof createAuthAndSyncService>;
  private readonly profilesSvc: ReturnType<typeof createProfilesService>;
  private readonly convSvc: ReturnType<typeof createConversationsService>;
  private readonly groupsSvc: ReturnType<typeof createGroupsService>;
  private readonly msgSvc: ReturnType<typeof createMessagesService>;
  private readonly mediaSvc: ReturnType<typeof createMediaService>;
  private readonly statusSvc: ReturnType<typeof createStatusService>;
  private readonly callsSvc: ReturnType<typeof createCallsService>;
  private readonly reportsSvc: ReturnType<typeof createReportsAndSettingsService>;
  private readonly aiSvc: ReturnType<typeof createAiService>;
  private readonly adminSvc: ReturnType<typeof createAdminService>;

  constructor(
    initial?: NovaDatabase,
    supabaseOverride?: { configured: boolean; client: SupabaseClient | null }
  ) {
    this.db = initial ?? this.load();
    this.supabaseOverride = supabaseOverride;

    this.ctx = {
      getDb: () => this.db,
      setDb: (next) => {
        this.db = next;
      },
      persist: () => this.persist(),
      pushSystemMessage: (conversationId, text) => this.pushSystemMessage(conversationId, text),
      progressDeliveryStates: (messageId, convId) =>
        this.progressDeliveryStates(messageId, convId),
      getSupabaseClient: () => {
        if (this.supabaseOverride) return this.supabaseOverride;
        if (useAppStore.getState().backendFallbackActive) {
          return { configured: false, client: null };
        }
        return { configured: isSupabaseConfigured, client: supabase };
      },
      getRawSupabaseClient: () =>
        this.supabaseOverride ?? { configured: isSupabaseConfigured, client: supabase },
      activeChannels: new Map<string, RealtimeChannel>(),
      uploadAborts: new Set<string>(),
      pendingEncryptedMedia: new Map<string, PendingEncryptedMedia>(),
      lookupTimestamps: [],
      lookupDailyState: { date: new Date().toISOString().slice(0, 10), count: 0 },
      isHydrated: () => this.hydratedSupabase,
      setHydrated: (val) => {
        this.hydratedSupabase = val;
      },
    };

    this.authSvc = createAuthAndSyncService(this.ctx);
    this.profilesSvc = createProfilesService(this.ctx);
    this.convSvc = createConversationsService(this.ctx);
    this.groupsSvc = createGroupsService(this.ctx);
    this.msgSvc = createMessagesService(this.ctx);
    this.mediaSvc = createMediaService(this.ctx, {
      updateMyProfile: (p) => this.profilesSvc.updateMyProfile(p),
      updateGroupInfo: (id, p) => this.groupsSvc.updateGroupInfo(id, p),
    });
    this.statusSvc = createStatusService(this.ctx);
    this.callsSvc = createCallsService(this.ctx);
    this.reportsSvc = createReportsAndSettingsService(this.ctx);
    this.aiSvc = createAiService(this.ctx, {
      sendMessage: (p) => this.msgSvc.sendMessage(p),
      updatePrivacy: (p) => this.reportsSvc.updatePrivacy(p),
    });
    this.adminSvc = createAdminService(this.ctx);
  }

  private load(): NovaDatabase {
    if (typeof localStorage === 'undefined') {
      return createInitialDatabase();
    }
    try {
      const raw = localStorage.getItem(DB_STORAGE_KEY);
      if (!raw) {
        const fresh = createInitialDatabase();
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw) as NovaDatabase;
      // Ensure newly added seed peers (e.g. Bilal, Fatima) exist even with older persisted localStorage
      const fresh = createInitialDatabase();
      const existingIds = new Set(parsed.profiles.map((p) => p.id));
      let added = false;
      for (const seedProfile of fresh.profiles) {
        if (!existingIds.has(seedProfile.id)) {
          parsed.profiles.push(seedProfile);
          added = true;
        }
      }
      if (added) {
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(parsed));
      }
      if (localStorage.getItem('nova_seed_v2') !== '1') {
        let updatedSeed = false;
        for (const conv of fresh.conversations) {
          if (!parsed.conversations.some((c) => c.id === conv.id)) {
            parsed.conversations.push(conv);
            updatedSeed = true;
          }
        }
        for (const msg of fresh.messages) {
          if (!parsed.messages.some((m) => m.id === msg.id)) {
            parsed.messages.push(msg);
            updatedSeed = true;
          }
        }
        for (const call of fresh.calls) {
          if (!parsed.calls.some((c) => c.id === call.id)) {
            parsed.calls.push(call);
            updatedSeed = true;
          }
        }
        localStorage.setItem('nova_seed_v2', '1');
        if (updatedSeed) {
          localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
      return parsed;
    } catch {
      return createInitialDatabase();
    }
  }

  private persist(): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.db));
      } catch {
        // ignore quota
      }
    }
    this.listeners.forEach((fn) => fn());
  }

  private pushSystemMessage(conversationId: string, text: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    const createdAt = new Date().toISOString();
    this.db.messages.push({
      id: `msg-sys-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      conversationId,
      senderId: this.db.me.id,
      senderName: this.db.me.displayName,
      kind: 'system',
      text,
      deliveryState: 'read',
      reactions: [],
      createdAt,
    });
    if (conv) {
      conv.lastMessageText = text;
      conv.lastMessageAt = createdAt;
    }
  }

  private progressDeliveryStates(messageId: string, convId: string): void {
    const step = (state: 'sent' | 'delivered' | 'read', delay: number) => {
      if (typeof window === 'undefined') return;
      window.setTimeout(() => {
        const target = this.db.messages.find((m) => m.id === messageId);
        const conv = this.db.conversations.find((c) => c.id === convId);
        if (!target || target.deliveryState === 'failed') return;
        target.deliveryState = state;
        if (state === 'delivered') target.deliveredAt = new Date().toISOString();
        if (state === 'read' && this.db.privacy.readReceipts) {
          target.readAt = new Date().toISOString();
        }
        if (conv && conv.lastMessageSenderId === this.db.me.id) {
          conv.lastMessageState = target.deliveryState;
        }
        this.persist();
      }, delay);
    };
    step('sent', 250);
    step('delivered', 750);
    if (this.db.privacy.readReceipts) {
      step('read', 1500);
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  snapshot(): NovaDatabase {
    return this.db;
  }

  resetDemoData(): void {
    this.db = createInitialDatabase();
    this.persist();
  }

  // ===== Auth & Sync =====
  hydrateFromSupabase = (...args: Parameters<typeof this.authSvc.hydrateFromSupabase>) =>
    this.authSvc.hydrateFromSupabase(...args);
  subscribeToConversationRealtime = (
    ...args: Parameters<typeof this.authSvc.subscribeToConversationRealtime>
  ) => this.authSvc.subscribeToConversationRealtime(...args);
  sendTypingIndicator = (...args: Parameters<typeof this.authSvc.sendTypingIndicator>) =>
    this.authSvc.sendTypingIndicator(...args);
  sendPhoneOtp = (...args: Parameters<typeof this.authSvc.sendPhoneOtp>) =>
    this.authSvc.sendPhoneOtp(...args);
  verifyPhoneOtp = (...args: Parameters<typeof this.authSvc.verifyPhoneOtp>) =>
    this.authSvc.verifyPhoneOtp(...args);
  sendEmailMagicLink = (...args: Parameters<typeof this.authSvc.sendEmailMagicLink>) =>
    this.authSvc.sendEmailMagicLink(...args);
  verifyEmailOtp = (...args: Parameters<typeof this.authSvc.verifyEmailOtp>) =>
    this.authSvc.verifyEmailOtp(...args);
  verifyEmailMagicLink = (...args: Parameters<typeof this.authSvc.verifyEmailMagicLink>) =>
    this.authSvc.verifyEmailMagicLink(...args);
  signOutFromBackend = () => this.authSvc.signOutFromBackend();

  // ===== Profiles & Discovery =====
  checkUsernameAvailability = (
    ...args: Parameters<typeof this.profilesSvc.checkUsernameAvailability>
  ) => this.profilesSvc.checkUsernameAvailability(...args);
  updateMyProfile = (...args: Parameters<typeof this.profilesSvc.updateMyProfile>) =>
    this.profilesSvc.updateMyProfile(...args);
  enableContactSync = () => this.profilesSvc.enableContactSync();
  revokeAndDeleteContactSync = () => this.profilesSvc.revokeAndDeleteContactSync();
  searchPeople = (...args: Parameters<typeof this.profilesSvc.searchPeople>) =>
    this.profilesSvc.searchPeople(...args);
  lookupByPhone = (...args: Parameters<typeof this.profilesSvc.lookupByPhone>) =>
    this.profilesSvc.lookupByPhone(...args);
  lookupByUsername = (...args: Parameters<typeof this.profilesSvc.lookupByUsername>) =>
    this.profilesSvc.lookupByUsername(...args);
  resolveVisibleAvatarUrl = (
    ...args: Parameters<typeof this.profilesSvc.resolveVisibleAvatarUrl>
  ) => this.profilesSvc.resolveVisibleAvatarUrl(...args);
  blockUser = (...args: Parameters<typeof this.profilesSvc.blockUser>) =>
    this.profilesSvc.blockUser(...args);
  unblockUser = (...args: Parameters<typeof this.profilesSvc.unblockUser>) =>
    this.profilesSvc.unblockUser(...args);

  // ===== Conversations =====
  getConversations = (...args: Parameters<typeof this.convSvc.getConversations>) =>
    this.convSvc.getConversations(...args);
  getConversation = (...args: Parameters<typeof this.convSvc.getConversation>) =>
    this.convSvc.getConversation(...args);
  startOrOpenDirectChat = (...args: Parameters<typeof this.convSvc.startOrOpenDirectChat>) =>
    this.convSvc.startOrOpenDirectChat(...args);
  markConversationRead = (...args: Parameters<typeof this.convSvc.markConversationRead>) =>
    this.convSvc.markConversationRead(...args);
  markConversationUnread = (...args: Parameters<typeof this.convSvc.markConversationUnread>) =>
    this.convSvc.markConversationUnread(...args);
  muteConversation = (...args: Parameters<typeof this.convSvc.muteConversation>) =>
    this.convSvc.muteConversation(...args);
  togglePinConversation = (...args: Parameters<typeof this.convSvc.togglePinConversation>) =>
    this.convSvc.togglePinConversation(...args);
  toggleArchiveConversation = (
    ...args: Parameters<typeof this.convSvc.toggleArchiveConversation>
  ) => this.convSvc.toggleArchiveConversation(...args);

  // ===== Groups =====
  createGroupConversation = (
    ...args: Parameters<typeof this.groupsSvc.createGroupConversation>
  ) => this.groupsSvc.createGroupConversation(...args);
  updateGroupInfo = (...args: Parameters<typeof this.groupsSvc.updateGroupInfo>) =>
    this.groupsSvc.updateGroupInfo(...args);
  setGroupMemberRole = (...args: Parameters<typeof this.groupsSvc.setGroupMemberRole>) =>
    this.groupsSvc.setGroupMemberRole(...args);
  addGroupMember = (...args: Parameters<typeof this.groupsSvc.addGroupMember>) =>
    this.groupsSvc.addGroupMember(...args);
  removeGroupMember = (...args: Parameters<typeof this.groupsSvc.removeGroupMember>) =>
    this.groupsSvc.removeGroupMember(...args);
  leaveGroup = (...args: Parameters<typeof this.groupsSvc.leaveGroup>) =>
    this.groupsSvc.leaveGroup(...args);
  deleteGroup = (...args: Parameters<typeof this.groupsSvc.deleteGroup>) =>
    this.groupsSvc.deleteGroup(...args);
  resetGroupInviteCode = (...args: Parameters<typeof this.groupsSvc.resetGroupInviteCode>) =>
    this.groupsSvc.resetGroupInviteCode(...args);

  // ===== Messages =====
  getMessages = (...args: Parameters<typeof this.msgSvc.getMessages>) =>
    this.msgSvc.getMessages(...args);
  searchMessagesInConversation = (
    ...args: Parameters<typeof this.msgSvc.searchMessagesInConversation>
  ) => this.msgSvc.searchMessagesInConversation(...args);
  toggleStarMessage = (...args: Parameters<typeof this.msgSvc.toggleStarMessage>) =>
    this.msgSvc.toggleStarMessage(...args);
  pinMessageInConversation = (
    ...args: Parameters<typeof this.msgSvc.pinMessageInConversation>
  ) => this.msgSvc.pinMessageInConversation(...args);
  sendMessage = (...args: Parameters<typeof this.msgSvc.sendMessage>) =>
    this.msgSvc.sendMessage(...args);
  toggleReaction = (...args: Parameters<typeof this.msgSvc.toggleReaction>) =>
    this.msgSvc.toggleReaction(...args);
  editMessage = (...args: Parameters<typeof this.msgSvc.editMessage>) =>
    this.msgSvc.editMessage(...args);
  deleteMessage = (...args: Parameters<typeof this.msgSvc.deleteMessage>) =>
    this.msgSvc.deleteMessage(...args);

  // ===== Media & Avatars =====
  hasCachedCiphertext = (...args: Parameters<typeof this.mediaSvc.hasCachedCiphertext>) =>
    this.mediaSvc.hasCachedCiphertext(...args);
  sendEncryptedMediaMessage = (
    ...args: Parameters<typeof this.mediaSvc.sendEncryptedMediaMessage>
  ) => this.mediaSvc.sendEncryptedMediaMessage(...args);
  cancelMediaUpload = (...args: Parameters<typeof this.mediaSvc.cancelMediaUpload>) =>
    this.mediaSvc.cancelMediaUpload(...args);
  retryFailedMessage = (...args: Parameters<typeof this.mediaSvc.retryFailedMessage>) =>
    this.mediaSvc.retryFailedMessage(...args);
  uploadEncryptedAvatar = (...args: Parameters<typeof this.mediaSvc.uploadEncryptedAvatar>) =>
    this.mediaSvc.uploadEncryptedAvatar(...args);
  removeMyAvatar = () => this.mediaSvc.removeMyAvatar();
  removeGroupAvatar = (...args: Parameters<typeof this.mediaSvc.removeGroupAvatar>) =>
    this.mediaSvc.removeGroupAvatar(...args);

  // ===== Status =====
  getActiveStatuses = (...args: Parameters<typeof this.statusSvc.getActiveStatuses>) =>
    this.statusSvc.getActiveStatuses(...args);
  createStatusWithMedia = (...args: Parameters<typeof this.statusSvc.createStatusWithMedia>) =>
    this.statusSvc.createStatusWithMedia(...args);
  createStatus = (...args: Parameters<typeof this.statusSvc.createStatus>) =>
    this.statusSvc.createStatus(...args);
  markStatusViewed = (...args: Parameters<typeof this.statusSvc.markStatusViewed>) =>
    this.statusSvc.markStatusViewed(...args);
  reactToStatus = (...args: Parameters<typeof this.statusSvc.reactToStatus>) =>
    this.statusSvc.reactToStatus(...args);
  toggleMuteStatusUser = (...args: Parameters<typeof this.statusSvc.toggleMuteStatusUser>) =>
    this.statusSvc.toggleMuteStatusUser(...args);
  deleteStatus = (...args: Parameters<typeof this.statusSvc.deleteStatus>) =>
    this.statusSvc.deleteStatus(...args);

  // ===== Calls =====
  logCall = (...args: Parameters<typeof this.callsSvc.logCall>) =>
    this.callsSvc.logCall(...args);

  // ===== NOVA AI =====
  askNovaAi = (...args: Parameters<typeof this.aiSvc.askNovaAi>) =>
    this.aiSvc.askNovaAi(...args);
  resolveAiProposal = (...args: Parameters<typeof this.aiSvc.resolveAiProposal>) =>
    this.aiSvc.resolveAiProposal(...args);
  clearAiHistory = () => this.aiSvc.clearAiHistory();

  // ===== Reports & Settings =====
  updatePrivacy = (...args: Parameters<typeof this.reportsSvc.updatePrivacy>) =>
    this.reportsSvc.updatePrivacy(...args);
  updateNotifications = (...args: Parameters<typeof this.reportsSvc.updateNotifications>) =>
    this.reportsSvc.updateNotifications(...args);
  updateAiSettings = (...args: Parameters<typeof this.reportsSvc.updateAiSettings>) =>
    this.reportsSvc.updateAiSettings(...args);
  updateTwoStep = (...args: Parameters<typeof this.reportsSvc.updateTwoStep>) =>
    this.reportsSvc.updateTwoStep(...args);
  revokeDevice = (...args: Parameters<typeof this.reportsSvc.revokeDevice>) =>
    this.reportsSvc.revokeDevice(...args);
  submitUserReport = (...args: Parameters<typeof this.reportsSvc.submitUserReport>) =>
    this.reportsSvc.submitUserReport(...args);
  exportMyDataJson = () => this.reportsSvc.exportMyDataJson();
  deleteAccount = () => this.reportsSvc.deleteAccount();

  // ===== Admin =====
  adminSignIn = (...args: Parameters<typeof this.adminSvc.adminSignIn>) =>
    this.adminSvc.adminSignIn(...args);
  appendAudit = (...args: Parameters<typeof this.adminSvc.appendAudit>) =>
    this.adminSvc.appendAudit(...args);
  adminUpdateUserStatus = (...args: Parameters<typeof this.adminSvc.adminUpdateUserStatus>) =>
    this.adminSvc.adminUpdateUserStatus(...args);
  adminResolveReport = (...args: Parameters<typeof this.adminSvc.adminResolveReport>) =>
    this.adminSvc.adminResolveReport(...args);
  adminUpdateSystemSettings = (
    ...args: Parameters<typeof this.adminSvc.adminUpdateSystemSettings>
  ) => this.adminSvc.adminUpdateSystemSettings(...args);
  adminUpdateAdminRole = (...args: Parameters<typeof this.adminSvc.adminUpdateAdminRole>) =>
    this.adminSvc.adminUpdateAdminRole(...args);
  adminMarkRiskSignalReviewed = (
    ...args: Parameters<typeof this.adminSvc.adminMarkRiskSignalReviewed>
  ) => this.adminSvc.adminMarkRiskSignalReviewed(...args);

  // ===== System Readiness & Diagnostics =====
  async probeBackendReadiness(): Promise<{ ready: boolean; reason: string | null }> {
    const raw = this.ctx.getRawSupabaseClient();
    if (!raw.configured || !raw.client) {
      useAppStore.getState().setBackendFallback(false, null);
      return { ready: false, reason: null };
    }
    const res = await probeBackendReadiness(raw.client, raw.configured);
    if (!res.ready && res.reason) {
      useAppStore.getState().setBackendFallback(true, res.reason);
    } else {
      useAppStore.getState().setBackendFallback(false, null);
    }
    return res;
  }

  async getSystemStatus(): Promise<SystemStatusReport> {
    const raw = this.ctx.getRawSupabaseClient();
    const report = await checkSystemStatus(raw.client, raw.configured);
    if (raw.configured && !report.backendReady) {
      const firstFail = report.checks.find((c) => c.status === 'fail');
      useAppStore
        .getState()
        .setBackendFallback(true, firstFail?.detail || firstFail?.summary || 'Backend not ready');
    } else if (raw.configured && report.backendReady) {
      useAppStore.getState().setBackendFallback(false, null);
    }
    return report;
  }
}

export const novaService = new NovaDataStore();

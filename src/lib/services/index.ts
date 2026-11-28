import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  decodeEnvelopeFromBytea,
  e2eeCipher,
  encodeEnvelopeToByteaHex,
  encryptMediaBytes,
} from '@/src/lib/crypto/e2ee';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import {
  formatBytes,
  hashPhoneE164,
  normalizeE164Phone,
  validateMediaFile,
  validateUsernameInput,
  type MediaCategory,
} from '@/src/lib/media/mediaUtils';
import { deleteMediaBlob, saveMediaBlob } from '@/src/lib/storage/mediaStore';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { createInitialDatabase, type NovaDatabase } from './mockDb';
import type {
  AdminRole,
  AdminUserRecord,
  AiActionProposal,
  AiChatMessage,
  AiSettings,
  AuditLogEntry,
  CallKind,
  CallRecord,
  Conversation,
  ConversationMember,
  GroupRole,
  LanguageCode,
  Message,
  MessageKind,
  NotificationSettings,
  PrivacySettings,
  Profile,
  ReportRecord,
  ReportStatus,
  StatusItem,
  StatusKind,
  SystemSettingsState,
  ThemeMode,
  UserAccountStatus,
} from '@/src/types/nova';

const DB_STORAGE_KEY = 'nova_chat_db_v1';

interface SupabaseProfileRow {
  id: string;
  username: string;
  display_name: string;
  avatar_path?: string | null;
  avatar_color?: string | null;
  about?: string | null;
  phone_verified?: boolean | null;
  email_verified?: boolean | null;
  language?: string | null;
  theme?: string | null;
  status?: string | null;
  online?: boolean | null;
  last_seen?: string | null;
  public_key_fingerprint?: string | null;
  trust_score?: number | null;
  risk_flags?: number | null;
  created_at?: string | null;
}

interface SupabasePrivacyRow {
  user_id: string;
  last_seen?: string | null;
  online?: string | null;
  photo?: string | null;
  about?: string | null;
  status_audience?: string | null;
  read_receipts?: boolean | null;
  discoverable_by_phone?: boolean | null;
  discoverable_by_username?: boolean | null;
  lock_screen_preview?: boolean | null;
}

interface SupabaseConversationRow {
  id: string;
  type: 'direct' | 'group';
  title?: string | null;
  description?: string | null;
  avatar_path?: string | null;
  avatar_color?: string | null;
  invite_code?: string | null;
  only_admins_can_send?: boolean | null;
  only_admins_can_edit_info?: boolean | null;
  only_admins_can_add?: boolean | null;
  pinned_message_id?: string | null;
  created_at?: string | null;
}

interface SupabaseConversationMemberRow {
  conversation_id: string;
  user_id: string;
  role?: string | null;
  pinned?: boolean | null;
  archived?: boolean | null;
  muted_until?: string | null;
  joined_at?: string | null;
}

interface SupabaseMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  kind: MessageKind;
  ciphertext: string;
  reply_to?: string | null;
  forwarded?: boolean | null;
  edited_at?: string | null;
  deleted_for_all_at?: string | null;
  created_at: string;
}

interface SupabaseReceiptRow {
  message_id: string;
  user_id: string;
  delivered_at?: string | null;
  read_at?: string | null;
}

interface SupabaseStatusRow {
  id: string;
  user_id: string;
  kind: StatusKind;
  content_path?: string | null;
  text_content?: string | null;
  caption?: string | null;
  bg_color?: string | null;
  audience?: string | null;
  created_at: string;
  expires_at: string;
}

interface SupabaseReportRow {
  id: string;
  reporter_id: string;
  target_user_id: string;
  target_conversation_id?: string | null;
  reason: string;
  user_submitted_evidence?: Array<{
    senderLabel: string;
    excerpt: string;
    timestamp: string;
  }> | null;
  consent_recorded_at: string;
  status: ReportStatus;
  priority?: string | null;
  assigned_to?: string | null;
  created_at: string;
  resolved_at?: string | null;
  resolution_notes?: string | null;
}

export type GroupPermissionAction =
  | 'send_message'
  | 'edit_info'
  | 'add_member'
  | 'remove_member'
  | 'change_role'
  | 'reset_invite'
  | 'delete_group';

export function canPerformGroupAction(
  conv: Conversation,
  actorId: string,
  action: GroupPermissionAction,
  targetUserId?: string
): boolean {
  if (conv.type !== 'group') return action === 'send_message';
  const actor = conv.members.find((m) => m.userId === actorId);
  if (!actor) return false;
  const role = actor.role;

  switch (action) {
    case 'send_message':
      return !conv.onlyAdminsCanSend || role === 'owner' || role === 'admin';
    case 'edit_info':
      return !conv.onlyAdminsCanEditInfo || role === 'owner' || role === 'admin';
    case 'add_member':
      return !conv.onlyAdminsCanAdd || role === 'owner' || role === 'admin';
    case 'remove_member': {
      if (targetUserId === actorId) return true; // leaving self
      const target = conv.members.find((m) => m.userId === targetUserId);
      if (!target) return false;
      if (target.role === 'owner') return false;
      if (role === 'owner') return true;
      return role === 'admin' && target.role === 'member';
    }
    case 'change_role':
      return role === 'owner' && Boolean(targetUserId && targetUserId !== actorId);
    case 'reset_invite':
      return role === 'owner' || role === 'admin';
    case 'delete_group':
      return role === 'owner';
    default:
      return false;
  }
}

export class NovaDataStore {
  private db: NovaDatabase;
  private listeners = new Set<() => void>();
  private activeChannels = new Map<string, RealtimeChannel>();
  private hydratedSupabase = false;
  private lookupTimestamps: number[] = [];
  private uploadAborts = new Set<string>();

  constructor(initial?: NovaDatabase) {
    this.db = initial ?? this.load();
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
      return JSON.parse(raw) as NovaDatabase;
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

  // ===== Supabase Hydration & Realtime =====
  async hydrateFromSupabase(force = false): Promise<void> {
    if (!isSupabaseConfigured || !supabase) return;
    if (this.hydratedSupabase && !force) return;

    const { data: userData } = await supabase.auth.getUser();
    const authUserId = userData.user?.id;
    if (!authUserId) return;

    this.hydratedSupabase = true;

    const [
      profilesRes,
      privacyRes,
      convRes,
      membersRes,
      statusesRes,
      reportsRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('privacy_settings').select('*').eq('user_id', authUserId).maybeSingle(),
      supabase.from('conversations').select('*'),
      supabase.from('conversation_members').select('*'),
      supabase.from('statuses').select('*').gt('expires_at', new Date().toISOString()),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
    ]);

    if (profilesRes.data && profilesRes.data.length > 0) {
      const mappedProfiles: Profile[] = (profilesRes.data as SupabaseProfileRow[]).map((row) => ({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_path ?? undefined,
        avatarColor: row.avatar_color ?? '#1E40AF',
        about: row.about ?? '',
        phoneVerified: Boolean(row.phone_verified),
        emailVerified: Boolean(row.email_verified),
        language: row.language === 'ur' ? 'ur' : 'en',
        theme: (row.theme as ThemeMode) ?? 'system',
        status: (row.status as UserAccountStatus) ?? 'active',
        online: Boolean(row.online),
        lastSeen: row.last_seen ?? new Date().toISOString(),
        publicKeyFingerprint: row.public_key_fingerprint ?? '0x0000...0000',
        createdAt: row.created_at ?? new Date().toISOString(),
        trustScore: row.trust_score ?? 95,
        riskFlags: row.risk_flags ?? 0,
      }));
      this.db.profiles = mappedProfiles;
      const myProfile = mappedProfiles.find((p) => p.id === authUserId);
      if (myProfile) {
        this.db.me = myProfile;
      }
    }

    if (privacyRes.data) {
      const p = privacyRes.data as SupabasePrivacyRow;
      this.db.privacy = {
        lastSeen: (p.last_seen as PrivacySettings['lastSeen']) ?? 'contacts',
        online: (p.online as PrivacySettings['online']) ?? 'everyone',
        photo: (p.photo as PrivacySettings['photo']) ?? 'contacts',
        about: (p.about as PrivacySettings['about']) ?? 'contacts',
        statusAudience: (p.status_audience as PrivacySettings['statusAudience']) ?? 'contacts',
        readReceipts: Boolean(p.read_receipts ?? true),
        discoverableByPhone: Boolean(p.discoverable_by_phone ?? true),
        discoverableByUsername: Boolean(p.discoverable_by_username ?? true),
        lockScreenPreview: Boolean(p.lock_screen_preview ?? false),
      };
    }

    if (convRes.data && membersRes.data) {
      const memberRows = membersRes.data as SupabaseConversationMemberRow[];
      const convRows = convRes.data as SupabaseConversationRow[];

      const msgRes = await supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true });
      const receiptRes = await supabase.from('message_receipts').select('*');

      const receiptsByMsg = new Map<string, SupabaseReceiptRow[]>();
      ((receiptRes.data as SupabaseReceiptRow[] | null) ?? []).forEach((r) => {
        const list = receiptsByMsg.get(r.message_id) ?? [];
        list.push(r);
        receiptsByMsg.set(r.message_id, list);
      });

      const mappedMessages: Message[] = [];
      for (const row of (msgRes.data as SupabaseMessageRow[] | null) ?? []) {
        const msg = await this.mapSupabaseMessage(row, receiptsByMsg.get(row.id) ?? []);
        mappedMessages.push(msg);
      }

      if (mappedMessages.length > 0 || convRows.length > 0) {
        this.db.messages = mappedMessages;
        this.db.conversations = convRows.map((c) => {
          const members: ConversationMember[] = memberRows
            .filter((m) => m.conversation_id === c.id)
            .map((m) => ({
              userId: m.user_id,
              role: (m.role as GroupRole) ?? 'member',
              joinedAt: m.joined_at ?? new Date().toISOString(),
            }));
          const myMember = memberRows.find(
            (m) => m.conversation_id === c.id && m.user_id === this.db.me.id
          );
          const convMsgs = mappedMessages.filter((m) => m.conversationId === c.id);
          const lastMsg = convMsgs[convMsgs.length - 1];
          const peer =
            c.type === 'direct'
              ? this.db.profiles.find(
                  (p) => p.id !== this.db.me.id && members.some((m) => m.userId === p.id)
                )
              : undefined;
          return {
            id: c.id,
            type: c.type,
            title: c.title || peer?.displayName || 'NOVA Chat',
            description: c.description ?? '',
            avatarColor: c.avatar_color || peer?.avatarColor || '#1E40AF',
            avatarUrl: c.avatar_path ?? undefined,
            peerUserId: peer?.id,
            members,
            inviteCode: c.invite_code ?? undefined,
            onlyAdminsCanSend: Boolean(c.only_admins_can_send),
            onlyAdminsCanEditInfo: Boolean(c.only_admins_can_edit_info ?? true),
            onlyAdminsCanAdd: Boolean(c.only_admins_can_add ?? true),
            pinnedMessageId: c.pinned_message_id ?? null,
            pinned: Boolean(myMember?.pinned),
            archived: Boolean(myMember?.archived),
            mutedUntil: myMember?.muted_until ?? null,
            unreadCount: convMsgs.filter(
              (m) => m.senderId !== this.db.me.id && m.deliveryState !== 'read'
            ).length,
            lastMessageText: lastMsg?.text ?? '',
            lastMessageAt: lastMsg?.createdAt ?? c.created_at ?? new Date().toISOString(),
            lastMessageSenderId: lastMsg?.senderId,
            lastMessageState: lastMsg?.deliveryState,
          };
        });
      }
    }

    if (statusesRes.data && statusesRes.data.length > 0) {
      this.db.statuses = (statusesRes.data as SupabaseStatusRow[]).map((s) => {
        const owner = this.db.profiles.find((p) => p.id === s.user_id);
        return {
          id: s.id,
          userId: s.user_id,
          userName: owner?.displayName ?? 'NOVA User',
          userAvatarColor: owner?.avatarColor ?? '#1E40AF',
          kind: s.kind,
          text: s.text_content ?? undefined,
          caption: s.caption ?? undefined,
          mediaUrl: s.content_path ?? undefined,
          bgColor: s.bg_color ?? '#1E40AF',
          audience: (s.audience as StatusItem['audience']) ?? 'contacts',
          createdAt: s.created_at,
          expiresAt: s.expires_at,
          viewedByMe: s.user_id === this.db.me.id,
          views: [],
        };
      });
    }

    if (reportsRes.data && reportsRes.data.length > 0) {
      this.db.reports = (reportsRes.data as SupabaseReportRow[]).map((r) => {
        const reporter = this.db.profiles.find((p) => p.id === r.reporter_id);
        const target = this.db.profiles.find((p) => p.id === r.target_user_id);
        return {
          id: r.id,
          reporterId: r.reporter_id,
          reporterName: reporter?.displayName ?? 'Reporter',
          targetUserId: r.target_user_id,
          targetUserName: target?.displayName ?? 'Target User',
          targetHandle: `@${target?.username ?? 'user'}`,
          targetConversationId: r.target_conversation_id ?? undefined,
          reason: r.reason,
          userSubmittedEvidence: r.user_submitted_evidence ?? [],
          consentRecordedAt: r.consent_recorded_at,
          status: r.status,
          priority: (r.priority as ReportRecord['priority']) ?? 'medium',
          assignedTo: r.assigned_to ?? undefined,
          createdAt: r.created_at,
          resolvedAt: r.resolved_at ?? undefined,
          resolutionNotes: r.resolution_notes ?? undefined,
        };
      });
    }

    this.persist();
  }

  private async mapSupabaseMessage(
    row: SupabaseMessageRow,
    receipts: SupabaseReceiptRow[]
  ): Promise<Message> {
    let text = '[Encrypted payload]';
    let envelope: Message['envelope'];
    try {
      envelope = decodeEnvelopeFromBytea(row.ciphertext);
      text = await e2eeCipher.decrypt(envelope);
    } catch {
      // keep fallback encrypted indicator if envelope cannot be decoded locally
    }

    const sender = this.db.profiles.find((p) => p.id === row.sender_id);
    const readReceipt = receipts.find((r) => r.read_at);
    const deliveredReceipt = receipts.find((r) => r.delivered_at);

    return {
      id: row.id,
      conversationId: row.conversation_id,
      senderId: row.sender_id,
      senderName: sender?.displayName ?? 'NOVA User',
      kind: row.kind,
      text: row.deleted_for_all_at ? 'This message was deleted' : text,
      envelope,
      replyToId: row.reply_to ?? undefined,
      forwarded: Boolean(row.forwarded),
      editedAt: row.edited_at ?? undefined,
      deletedForAllAt: row.deleted_for_all_at ?? undefined,
      deliveryState: readReceipt ? 'read' : deliveredReceipt ? 'delivered' : 'sent',
      deliveredAt: deliveredReceipt?.delivered_at ?? undefined,
      readAt: readReceipt?.read_at ?? undefined,
      reactions: [],
      createdAt: row.created_at,
    };
  }

  subscribeToConversationRealtime(conversationId: string): () => void {
    if (!isSupabaseConfigured || !supabase) {
      return () => undefined;
    }

    const channelKey = `nova-conv-${conversationId}`;
    const existing = this.activeChannels.get(channelKey);
    if (existing) {
      supabase.removeChannel(existing);
      this.activeChannels.delete(channelKey);
    }

    const channel = supabase
      .channel(channelKey)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const row = payload.new as SupabaseMessageRow | undefined;
          if (!row?.id) return;
          const mapped = await this.mapSupabaseMessage(row, []);
          const idx = this.db.messages.findIndex((m) => m.id === mapped.id);
          if (idx >= 0) {
            this.db.messages[idx] = mapped;
          } else {
            this.db.messages.push(mapped);
          }
          const conv = this.db.conversations.find((c) => c.id === conversationId);
          if (conv) {
            conv.lastMessageText = mapped.text;
            conv.lastMessageAt = mapped.createdAt;
            conv.lastMessageSenderId = mapped.senderId;
          }
          this.persist();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_receipts',
        },
        (payload) => {
          const receipt = payload.new as SupabaseReceiptRow | undefined;
          if (!receipt?.message_id) return;
          const target = this.db.messages.find((m) => m.id === receipt.message_id);
          if (!target) return;
          if (receipt.read_at) {
            target.deliveryState = 'read';
            target.readAt = receipt.read_at;
          } else if (receipt.delivered_at) {
            target.deliveryState = 'delivered';
            target.deliveredAt = receipt.delivered_at;
          }
          this.persist();
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const data = payload as { userId?: string; isTyping?: boolean } | undefined;
        if (!data?.userId || data.userId === this.db.me.id) return;
        const conv = this.db.conversations.find((c) => c.id === conversationId);
        if (!conv) return;
        const current = new Set(conv.typingUserIds ?? []);
        if (data.isTyping) current.add(data.userId);
        else current.delete(data.userId);
        conv.typingUserIds = Array.from(current);
        this.persist();
      })
      .subscribe();

    this.activeChannels.set(channelKey, channel);

    return () => {
      const ch = this.activeChannels.get(channelKey);
      if (ch && supabase) {
        supabase.removeChannel(ch);
      }
      this.activeChannels.delete(channelKey);
    };
  }

  sendTypingIndicator(conversationId: string, isTyping: boolean): void {
    if (!isSupabaseConfigured || !supabase) return;
    const ch = this.activeChannels.get(`nova-conv-${conversationId}`);
    if (!ch) return;
    void ch.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: this.db.me.id, isTyping },
    });
  }

  // ===== Auth & Profile =====
  async sendPhoneOtp(phone: string): Promise<{ ok: boolean; error?: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) return { ok: false, error: error.message };
    }
    this.db.me.phone = phone;
    this.persist();
    return { ok: true };
  }

  async verifyPhoneOtp(phone: string, code: string): Promise<{ ok: boolean; error?: string }> {
    if (FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && code === '000000') {
      return { ok: false, error: 'Invalid verification code.' };
    }
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: 'sms',
      });
      if (error) return { ok: false, error: error.message };
      await this.hydrateFromSupabase(true);
    }
    if (code.trim().length !== 6) {
      return { ok: false, error: 'Please enter a 6-digit code.' };
    }
    this.db.me.phone = phone;
    this.db.me.phoneVerified = true;
    this.persist();
    return { ok: true };
  }

  async sendEmailMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOtp({ email });
      if (error) return { ok: false, error: error.message };
    }
    this.db.me.email = email;
    this.persist();
    return { ok: true };
  }

  async verifyEmailMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        return {
          ok: false,
          error: 'Confirm the magic link in your email inbox before continuing.',
        };
      }
      await this.hydrateFromSupabase(true);
    }
    this.db.me.email = email;
    this.db.me.emailVerified = true;
    this.persist();
    return { ok: true };
  }

  checkUsernameAvailability(username: string): { available: boolean; valid: boolean } {
    const clean = username.trim().toLowerCase();
    const valid = /^[a-z0-9_]{3,30}$/.test(clean);
    if (!valid) return { available: false, valid: false };
    const taken = this.db.profiles.some(
      (p) => p.id !== this.db.me.id && p.username.toLowerCase() === clean
    );
    return { available: !taken, valid: true };
  }

  updateMyProfile(
    patch: Partial<Pick<Profile, 'displayName' | 'username' | 'about' | 'avatarColor' | 'avatarUrl' | 'language' | 'theme'>>
  ): Profile {
    this.db.me = { ...this.db.me, ...patch };
    this.db.profiles = this.db.profiles.map((p) => (p.id === this.db.me.id ? this.db.me : p));
    this.persist();

    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('profiles')
        .upsert({
          id: this.db.me.id,
          username: this.db.me.username,
          display_name: this.db.me.displayName,
          avatar_path: this.db.me.avatarUrl ?? null,
          avatar_color: this.db.me.avatarColor,
          about: this.db.me.about,
          language: this.db.me.language,
          theme: this.db.me.theme,
          public_key_fingerprint: this.db.me.publicKeyFingerprint,
        });
    }
    return this.db.me;
  }

  // ===== Contact Sync (Optional, Revocable, Deletable) =====
  enableContactSync(): { matchedProfiles: Profile[] } {
    const matchedIds = ['usr-elena', 'usr-david', 'usr-zainab', 'usr-omar'];
    this.db.contactSync = {
      enabled: true,
      consentedAt: new Date().toISOString(),
      revokedAt: null,
      syncedHashesCount: 24,
      matchedUserIds: matchedIds,
    };
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('contact_sync_consent').upsert({
        user_id: this.db.me.id,
        enabled: true,
        consented_at: this.db.contactSync.consentedAt,
        revoked_at: null,
      });
    }
    return {
      matchedProfiles: this.db.profiles.filter((p) => matchedIds.includes(p.id)),
    };
  }

  revokeAndDeleteContactSync(): void {
    const revokedAt = new Date().toISOString();
    this.db.contactSync = {
      enabled: false,
      consentedAt: null,
      revokedAt,
      syncedHashesCount: 0,
      matchedUserIds: [],
    };
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('synced_contact_hashes').delete().eq('user_id', this.db.me.id);
      void supabase.from('contact_sync_consent').upsert({
        user_id: this.db.me.id,
        enabled: false,
        consented_at: null,
        revoked_at: revokedAt,
      });
    }
  }

  searchPeople(query: string): Profile[] {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    const blocked = new Set(this.db.blockedUserIds);
    return this.db.profiles.filter((p) => {
      if (p.id === this.db.me.id || blocked.has(p.id)) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.phone && p.phone.toLowerCase().includes(q))
      );
    });
  }

  private consumeLookupQuota(): boolean {
    const now = Date.now();
    this.lookupTimestamps = this.lookupTimestamps.filter((ts) => now - ts < 60_000);
    if (this.lookupTimestamps.length >= 20) {
      return false;
    }
    this.lookupTimestamps.push(now);
    return true;
  }

  async lookupByPhone(
    countryCode: string,
    rawPhone: string
  ): Promise<{
    ok: boolean;
    valid: boolean;
    e164: string;
    profile?: Profile;
    rateLimited?: boolean;
    error?: string;
  }> {
    const parsed = normalizeE164Phone(countryCode, rawPhone);
    if (!parsed.valid) {
      return { ok: false, valid: false, e164: parsed.e164, error: 'Invalid phone number format' };
    }
    if (!this.consumeLookupQuota()) {
      return {
        ok: false,
        valid: true,
        e164: parsed.e164,
        rateLimited: true,
        error: 'Rate limit exceeded (max 20 lookups/min).',
      };
    }

    if (isSupabaseConfigured && supabase) {
      const phoneHash = await hashPhoneE164(parsed.e164);
      const { data, error } = await supabase.rpc('lookup_profile_by_phone', {
        p_phone_hash: phoneHash,
      });
      if (error) {
        return {
          ok: false,
          valid: true,
          e164: parsed.e164,
          rateLimited: /rate limit/i.test(error.message),
          error: error.message,
        };
      }
      const rows = (data as SupabaseProfileRow[] | null) ?? [];
      if (rows[0]) {
        const row = rows[0];
        const profile: Profile = {
          id: row.id,
          username: row.username,
          displayName: row.display_name,
          avatarUrl: row.avatar_path ?? undefined,
          avatarColor: row.avatar_color ?? '#1E40AF',
          about: row.about ?? '',
          phoneVerified: true,
          emailVerified: false,
          language: 'en',
          theme: 'system',
          status: 'active',
          online: Boolean(row.online),
          lastSeen: new Date().toISOString(),
          publicKeyFingerprint: row.public_key_fingerprint ?? '0x0000...0000',
          createdAt: new Date().toISOString(),
        };
        if (!this.db.profiles.some((p) => p.id === profile.id)) {
          this.db.profiles.push(profile);
          this.persist();
        }
        return { ok: true, valid: true, e164: parsed.e164, profile };
      }
      return { ok: true, valid: true, e164: parsed.e164 };
    }

    const found = this.db.profiles.find((p) => {
      if (p.id === this.db.me.id || !p.phone) return false;
      const pNorm = normalizeE164Phone('', p.phone);
      return pNorm.digitsOnly === parsed.digitsOnly;
    });
    return { ok: true, valid: true, e164: parsed.e164, profile: found };
  }

  async lookupByUsername(rawUsername: string): Promise<{
    ok: boolean;
    valid: boolean;
    username: string;
    profile?: Profile;
    rateLimited?: boolean;
    error?: string;
  }> {
    const parsed = validateUsernameInput(rawUsername);
    if (!parsed.valid) {
      return { ok: false, valid: false, username: parsed.clean, error: 'Invalid username format' };
    }
    if (!this.consumeLookupQuota()) {
      return {
        ok: false,
        valid: true,
        username: parsed.clean,
        rateLimited: true,
        error: 'Rate limit exceeded (max 20 lookups/min).',
      };
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('lookup_profile_by_username', {
        p_username: parsed.clean,
      });
      if (error) {
        return {
          ok: false,
          valid: true,
          username: parsed.clean,
          rateLimited: /rate limit/i.test(error.message),
          error: error.message,
        };
      }
      const rows = (data as SupabaseProfileRow[] | null) ?? [];
      if (rows[0]) {
        const row = rows[0];
        const profile: Profile = {
          id: row.id,
          username: row.username,
          displayName: row.display_name,
          avatarUrl: row.avatar_path ?? undefined,
          avatarColor: row.avatar_color ?? '#1E40AF',
          about: row.about ?? '',
          phoneVerified: false,
          emailVerified: false,
          language: 'en',
          theme: 'system',
          status: 'active',
          online: Boolean(row.online),
          lastSeen: new Date().toISOString(),
          publicKeyFingerprint: row.public_key_fingerprint ?? '0x0000...0000',
          createdAt: new Date().toISOString(),
        };
        if (!this.db.profiles.some((p) => p.id === profile.id)) {
          this.db.profiles.push(profile);
          this.persist();
        }
        return { ok: true, valid: true, username: parsed.clean, profile };
      }
      return { ok: true, valid: true, username: parsed.clean };
    }

    const found = this.db.profiles.find(
      (p) => p.id !== this.db.me.id && p.username.toLowerCase() === parsed.clean
    );
    return { ok: true, valid: true, username: parsed.clean, profile: found };
  }

  resolveVisibleAvatarUrl(profile?: Profile): string | undefined {
    if (!profile?.avatarUrl) return undefined;
    if (profile.id === this.db.me.id) return profile.avatarUrl;
    if (this.db.blockedUserIds.includes(profile.id)) return undefined;
    const rule = this.db.privacy.photo;
    if (rule === 'nobody') return undefined;
    if (rule === 'everyone') return profile.avatarUrl;
    const isContact =
      this.db.contactSync.matchedUserIds.includes(profile.id) ||
      this.db.conversations.some((c) => c.members.some((m) => m.userId === profile.id));
    return isContact ? profile.avatarUrl : undefined;
  }

  async uploadEncryptedAvatar(
    file: File,
    target: 'me' | { groupId: string }
  ): Promise<{ ok: boolean; url?: string; error?: string }> {
    const validation = validateMediaFile(file, 'avatar');
    if (!validation.ok) {
      return { ok: false, error: validation.errorCode || 'invalid_avatar' };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const enc = await encryptMediaBytes(bytes);
    const mediaId = `avatar-${Date.now()}`;
    let finalUrl = await saveMediaBlob(mediaId, file, file.name);

    if (isSupabaseConfigured && supabase) {
      const storagePath = `${this.db.me.id}/${mediaId}.enc`;
      const { data: signed } = await supabase.storage
        .from('avatars')
        .createSignedUploadUrl(storagePath);
      if (signed?.token) {
        const cipherCopy = new Uint8Array(enc.ciphertext.byteLength);
        cipherCopy.set(enc.ciphertext);
        await supabase.storage
          .from('avatars')
          .uploadToSignedUrl(storagePath, signed.token, new Blob([cipherCopy]));
      }
      if (!finalUrl) finalUrl = storagePath;
    }

    if (target === 'me') {
      this.updateMyProfile({ avatarUrl: finalUrl });
    } else {
      this.updateGroupInfo(target.groupId, { avatarUrl: finalUrl });
    }
    return { ok: true, url: finalUrl };
  }

  removeMyAvatar(): void {
    this.updateMyProfile({ avatarUrl: undefined });
  }

  removeGroupAvatar(groupId: string): void {
    this.updateGroupInfo(groupId, { avatarUrl: undefined });
  }

  // ===== Conversations & Messages =====
  getConversations(filter: 'all' | 'unread' | 'archived' = 'all', search = ''): Conversation[] {
    const q = search.trim().toLowerCase();
    return [...this.db.conversations]
      .filter((c) => {
        if (filter === 'archived') return c.archived;
        if (c.archived) return false;
        if (filter === 'unread') return c.unreadCount > 0;
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.lastMessageText.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
      });
  }

  getConversation(id: string): Conversation | undefined {
    return this.db.conversations.find((c) => c.id === id);
  }

  startOrOpenDirectChat(peerId: string): Conversation {
    const existing = this.db.conversations.find(
      (c) => c.type === 'direct' && c.peerUserId === peerId
    );
    if (existing) {
      existing.archived = false;
      this.persist();
      return existing;
    }
    const peer = this.db.profiles.find((p) => p.id === peerId);
    if (!peer) throw new Error('User not found');
    const created: Conversation = {
      id: `conv-${peer.id}`,
      type: 'direct',
      title: peer.displayName,
      avatarColor: peer.avatarColor,
      peerUserId: peer.id,
      members: [
        { userId: this.db.me.id, role: 'member', joinedAt: new Date().toISOString() },
        { userId: peer.id, role: 'member', joinedAt: new Date().toISOString() },
      ],
      pinned: false,
      archived: false,
      unreadCount: 0,
      lastMessageText: FEATURE_FLAGS.ENABLE_REAL_E2EE
        ? 'End-to-end encrypted chat created.'
        : 'Demo encrypted chat created.',
      lastMessageAt: new Date().toISOString(),
    };
    this.db.conversations.unshift(created);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversations')
        .insert({
          id: created.id,
          type: 'direct',
          title: created.title,
          avatar_color: created.avatarColor,
          created_by: this.db.me.id,
        })
        .then(() =>
          supabase?.from('conversation_members').insert(
            created.members.map((m) => ({
              conversation_id: created.id,
              user_id: m.userId,
              role: m.role,
            }))
          )
        );
    }

    return created;
  }

  createGroupConversation(
    title: string,
    memberIds: string[],
    opts?: { description?: string; avatarUrl?: string; avatarColor?: string }
  ): Conversation {
    const uniqueIds = Array.from(new Set([this.db.me.id, ...memberIds]));
    const created: Conversation = {
      id: `conv-grp-${Date.now()}`,
      type: 'group',
      title: title.trim() || 'New Group',
      description: opts?.description?.trim() ?? '',
      avatarColor: opts?.avatarColor ?? '#1E40AF',
      avatarUrl: opts?.avatarUrl,
      inviteCode: `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      onlyAdminsCanSend: false,
      onlyAdminsCanEditInfo: true,
      onlyAdminsCanAdd: true,
      pinnedMessageId: null,
      members: uniqueIds.map((uid) => ({
        userId: uid,
        role: uid === this.db.me.id ? 'owner' : 'member',
        joinedAt: new Date().toISOString(),
      })),
      pinned: false,
      archived: false,
      unreadCount: 0,
      lastMessageText: `${this.db.me.displayName} created the group`,
      lastMessageAt: new Date().toISOString(),
    };
    this.db.conversations.unshift(created);
    this.pushSystemMessage(
      created.id,
      FEATURE_FLAGS.ENABLE_REAL_E2EE
        ? `${this.db.me.displayName} created "${created.title}" • E2EE group active`
        : `${this.db.me.displayName} created "${created.title}" • Demo encryption interface`
    );
    this.persist();

    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversations')
        .insert({
          id: created.id,
          type: 'group',
          title: created.title,
          description: created.description ?? '',
          avatar_path: created.avatarUrl ?? null,
          avatar_color: created.avatarColor,
          invite_code: created.inviteCode,
          only_admins_can_send: created.onlyAdminsCanSend,
          only_admins_can_edit_info: created.onlyAdminsCanEditInfo,
          only_admins_can_add: created.onlyAdminsCanAdd,
          created_by: this.db.me.id,
        })
        .then(() =>
          supabase?.from('conversation_members').insert(
            created.members.map((m) => ({
              conversation_id: created.id,
              user_id: m.userId,
              role: m.role,
            }))
          )
        );
    }

    return created;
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

  getMessages(conversationId: string): Message[] {
    return this.db.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  searchMessagesInConversation(conversationId: string, query: string): Message[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return this.getMessages(conversationId).filter(
      (m) => !m.deletedForAllAt && m.text.toLowerCase().includes(q)
    );
  }

  markConversationRead(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (conv && conv.unreadCount > 0) {
      conv.unreadCount = 0;
      this.persist();
    }
    // Respect user's Read Receipts privacy toggle before sending read receipts
    if (!this.db.privacy.readReceipts) return;

    if (isSupabaseConfigured && supabase) {
      const unreadMsgs = this.db.messages.filter(
        (m) =>
          m.conversationId === conversationId &&
          m.senderId !== this.db.me.id &&
          m.deliveryState !== 'read'
      );
      if (unreadMsgs.length > 0) {
        const readAt = new Date().toISOString();
        void supabase.from('message_receipts').upsert(
          unreadMsgs.map((m) => ({
            message_id: m.id,
            user_id: this.db.me.id,
            read_at: readAt,
          }))
        );
      }
    }
  }

  markConversationUnread(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.unreadCount = Math.max(1, conv.unreadCount);
    this.persist();
  }

  muteConversation(conversationId: string, durationHours: number | null): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.mutedUntil =
      durationHours === null
        ? null
        : durationHours < 0
        ? '2099-12-31T23:59:59.000Z'
        : new Date(Date.now() + durationHours * 3_600_000).toISOString();
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .update({ muted_until: conv.mutedUntil })
        .eq('conversation_id', conversationId)
        .eq('user_id', this.db.me.id);
    }
  }

  togglePinConversation(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.pinned = !conv.pinned;
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .update({ pinned: conv.pinned })
        .eq('conversation_id', conversationId)
        .eq('user_id', this.db.me.id);
    }
  }

  toggleArchiveConversation(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.archived = !conv.archived;
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .update({ archived: conv.archived })
        .eq('conversation_id', conversationId)
        .eq('user_id', this.db.me.id);
    }
  }

  toggleStarMessage(messageId: string): boolean {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return false;
    msg.isStarred = !msg.isStarred;
    this.persist();
    if (isSupabaseConfigured && supabase) {
      if (msg.isStarred) {
        void supabase.from('starred_messages').upsert({
          user_id: this.db.me.id,
          message_id: messageId,
        });
      } else {
        void supabase
          .from('starred_messages')
          .delete()
          .eq('user_id', this.db.me.id)
          .eq('message_id', messageId);
      }
    }
    return msg.isStarred;
  }

  pinMessageInConversation(conversationId: string, messageId: string | null): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.pinnedMessageId = messageId;
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversations')
        .update({ pinned_message_id: messageId })
        .eq('id', conversationId);
    }
  }

  async sendMessage(params: {
    conversationId: string;
    text: string;
    kind?: MessageKind;
    mediaId?: string;
    mediaName?: string;
    mediaSize?: string;
    mediaBytes?: number;
    mediaMime?: string;
    mediaUrl?: string;
    thumbnailUrl?: string;
    durationSec?: number;
    location?: { lat: number; lng: number; label: string };
    contactCard?: { userId?: string; displayName: string; username?: string; phone?: string };
    replyToId?: string;
    forwarded?: boolean;
    simulateFail?: boolean;
  }): Promise<Message> {
    const conv = this.db.conversations.find((c) => c.id === params.conversationId);
    if (!conv) throw new Error('Conversation not found');
    if (conv.type === 'group' && !canPerformGroupAction(conv, this.db.me.id, 'send_message')) {
      throw new Error('Only group admins can send messages in this group');
    }

    const recipients = conv.members.map((m) => m.userId);
    const envelope = await e2eeCipher.encrypt(params.text, recipients);
    const decryptedText = await e2eeCipher.decrypt(envelope);

    const replyTarget = params.replyToId
      ? this.db.messages.find((m) => m.id === params.replyToId)
      : undefined;

    const msg: Message = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId: params.conversationId,
      senderId: this.db.me.id,
      senderName: this.db.me.displayName,
      kind: params.kind ?? 'text',
      text: decryptedText,
      envelope,
      mediaId: params.mediaId,
      mediaName: params.mediaName,
      mediaSize: params.mediaSize,
      mediaBytes: params.mediaBytes,
      mediaMime: params.mediaMime,
      mediaUrl: params.mediaUrl,
      thumbnailUrl: params.thumbnailUrl,
      durationSec: params.durationSec,
      location: params.location,
      contactCard: params.contactCard,
      replyToId: params.replyToId,
      replyPreview: replyTarget
        ? { senderName: replyTarget.senderName, text: replyTarget.text }
        : undefined,
      forwarded: params.forwarded,
      deliveryState: params.simulateFail ? 'failed' : 'sending',
      reactions: [],
      createdAt: new Date().toISOString(),
    };

    this.db.messages.push(msg);
    conv.lastMessageText =
      msg.kind === 'voice'
        ? `Voice note (${msg.durationSec ?? 8}s)`
        : msg.kind === 'location'
        ? `📍 ${msg.location?.label ?? 'Shared location'}`
        : msg.kind === 'contact'
        ? `👤 ${msg.contactCard?.displayName ?? 'Contact'}`
        : msg.text;
    conv.lastMessageAt = msg.createdAt;
    conv.lastMessageSenderId = this.db.me.id;
    conv.lastMessageState = msg.deliveryState;
    this.persist();

    if (!params.simulateFail && isSupabaseConfigured && supabase) {
      // Strictly store ciphertext only in Supabase `messages` — never plaintext
      const { error } = await supabase.from('messages').insert({
        id: msg.id,
        conversation_id: msg.conversationId,
        sender_id: this.db.me.id,
        kind: msg.kind,
        ciphertext: encodeEnvelopeToByteaHex(envelope),
        reply_to: msg.replyToId ?? null,
        forwarded: Boolean(msg.forwarded),
        created_at: msg.createdAt,
      });
      if (error) {
        msg.deliveryState = 'failed';
        conv.lastMessageState = 'failed';
        this.persist();
        return msg;
      }
      msg.deliveryState = 'sent';
      conv.lastMessageState = 'sent';
      this.persist();
      return msg;
    }

    if (!params.simulateFail) {
      this.progressDeliveryStates(msg.id, conv.id);
    }
    return msg;
  }

  async sendEncryptedMediaMessage(params: {
    conversationId: string;
    file: File | Blob;
    fileName: string;
    mimeType: string;
    category: Exclude<MediaCategory, 'avatar'>;
    caption?: string;
    thumbnailUrl?: string;
    durationSec?: number;
    simulateFail?: boolean;
  }): Promise<{ ok: boolean; message?: Message; errorCode?: string }> {
    const validation = validateMediaFile(
      { name: params.fileName, size: params.file.size, type: params.mimeType },
      params.category
    );
    if (!validation.ok) {
      return { ok: false, errorCode: validation.errorCode || 'invalid_file' };
    }

    const conv = this.db.conversations.find((c) => c.id === params.conversationId);
    if (!conv) return { ok: false, errorCode: 'conversation_not_found' };
    if (conv.type === 'group' && !canPerformGroupAction(conv, this.db.me.id, 'send_message')) {
      return { ok: false, errorCode: 'admins_only' };
    }

    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const mediaId = `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const plainBytes = new Uint8Array(await params.file.arrayBuffer());
    const encMedia = await encryptMediaBytes(plainBytes);
    const localUrl = await saveMediaBlob(mediaId, params.file, params.fileName);

    const recipients = conv.members.map((m) => m.userId);
    const captionText = params.caption?.trim() || params.fileName;
    const baseEnvelope = await e2eeCipher.encrypt(captionText, recipients);
    const storagePath = `${this.db.me.id}/${params.conversationId}/${mediaId}.enc`;

    baseEnvelope.mediaKey = {
      keyB64: encMedia.keyB64,
      ivB64: encMedia.ivB64,
      mimeType: params.mimeType || 'application/octet-stream',
      sha256: encMedia.sha256,
      originalName: params.fileName,
      sizeBytes: params.file.size,
      bucket: 'attachments',
      storagePath,
    };

    const msgKind: MessageKind =
      validation.category === 'image'
        ? 'image'
        : validation.category === 'video'
        ? 'video'
        : validation.category === 'voice'
        ? 'voice'
        : 'document';

    const msg: Message = {
      id: msgId,
      conversationId: params.conversationId,
      senderId: this.db.me.id,
      senderName: this.db.me.displayName,
      kind: msgKind,
      text: captionText,
      envelope: baseEnvelope,
      mediaId,
      mediaUrl: localUrl,
      thumbnailUrl: params.thumbnailUrl,
      mediaMime: params.mimeType,
      mediaName: params.fileName,
      mediaSize: formatBytes(params.file.size),
      mediaBytes: params.file.size,
      durationSec: params.durationSec,
      uploadProgress: 15,
      deliveryState: 'sending',
      reactions: [],
      createdAt: new Date().toISOString(),
    };

    this.db.messages.push(msg);
    conv.lastMessageText =
      msgKind === 'voice'
        ? `Voice note (${params.durationSec ?? 8}s)`
        : `${params.fileName}`;
    conv.lastMessageAt = msg.createdAt;
    conv.lastMessageSenderId = this.db.me.id;
    conv.lastMessageState = 'sending';
    this.persist();

    // Progressively upload or simulate upload with cancel/fail support
    const steps = [40, 75, 100];
    for (const pct of steps) {
      if (this.uploadAborts.has(msgId)) {
        this.uploadAborts.delete(msgId);
        msg.uploadCancelled = true;
        msg.deliveryState = 'failed';
        msg.uploadProgress = undefined;
        conv.lastMessageState = 'failed';
        this.persist();
        return { ok: false, message: msg, errorCode: 'upload_cancelled' };
      }
      await new Promise((r) => setTimeout(r, 90));
      msg.uploadProgress = pct;
      this.persist();
    }

    if (params.simulateFail) {
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      conv.lastMessageState = 'failed';
      this.persist();
      return { ok: false, message: msg, errorCode: 'upload_failed' };
    }

    if (isSupabaseConfigured && supabase) {
      const { data: signed } = await supabase.storage
        .from('attachments')
        .createSignedUploadUrl(storagePath);
      if (signed?.token) {
        const cipherCopy = new Uint8Array(encMedia.ciphertext.byteLength);
        cipherCopy.set(encMedia.ciphertext);
        const { error: uploadErr } = await supabase.storage
          .from('attachments')
          .uploadToSignedUrl(storagePath, signed.token, new Blob([cipherCopy]));
        if (uploadErr) {
          msg.deliveryState = 'failed';
          msg.uploadProgress = undefined;
          conv.lastMessageState = 'failed';
          this.persist();
          return { ok: false, message: msg, errorCode: uploadErr.message };
        }
      }

      const { error: msgErr } = await supabase.from('messages').insert({
        id: msg.id,
        conversation_id: msg.conversationId,
        sender_id: this.db.me.id,
        kind: msg.kind,
        ciphertext: encodeEnvelopeToByteaHex(baseEnvelope),
        created_at: msg.createdAt,
      });

      if (msgErr) {
        msg.deliveryState = 'failed';
        msg.uploadProgress = undefined;
        conv.lastMessageState = 'failed';
        this.persist();
        return { ok: false, message: msg, errorCode: msgErr.message };
      }

      await supabase.from('attachments').insert({
        message_id: msg.id,
        uploader_id: this.db.me.id,
        bucket: 'attachments',
        storage_path: storagePath,
        size_bytes: params.file.size,
        mime_type: params.mimeType,
        encrypted_sha256: encMedia.sha256,
        duration_sec: params.durationSec ?? null,
      });

      msg.uploadProgress = undefined;
      msg.deliveryState = 'sent';
      conv.lastMessageState = 'sent';
      this.persist();
      return { ok: true, message: msg };
    }

    msg.uploadProgress = undefined;
    this.progressDeliveryStates(msg.id, conv.id);
    return { ok: true, message: msg };
  }

  cancelMediaUpload(messageId: string): void {
    this.uploadAborts.add(messageId);
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (msg) {
      msg.uploadCancelled = true;
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      this.persist();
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

  retryFailedMessage(messageId: string): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    msg.uploadCancelled = false;
    msg.deliveryState = 'sending';
    this.persist();
    if (isSupabaseConfigured && supabase && msg.envelope) {
      void supabase
        .from('messages')
        .insert({
          id: msg.id,
          conversation_id: msg.conversationId,
          sender_id: this.db.me.id,
          kind: msg.kind,
          ciphertext: encodeEnvelopeToByteaHex(msg.envelope),
          reply_to: msg.replyToId ?? null,
          forwarded: Boolean(msg.forwarded),
          created_at: msg.createdAt,
        })
        .then(({ error }) => {
          msg.deliveryState = error ? 'failed' : 'sent';
          this.persist();
        });
      return;
    }
    this.progressDeliveryStates(msg.id, msg.conversationId);
  }

  toggleReaction(messageId: string, emoji: string): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    const existingIdx = msg.reactions.findIndex(
      (r) => r.userId === this.db.me.id && r.emoji === emoji
    );
    if (existingIdx >= 0) {
      msg.reactions.splice(existingIdx, 1);
      if (isSupabaseConfigured && supabase) {
        void supabase
          .from('message_reactions')
          .delete()
          .eq('message_id', messageId)
          .eq('user_id', this.db.me.id);
      }
    } else {
      msg.reactions = msg.reactions.filter((r) => r.userId !== this.db.me.id);
      msg.reactions.push({
        userId: this.db.me.id,
        userName: this.db.me.displayName,
        emoji,
      });
      if (isSupabaseConfigured && supabase) {
        void supabase.from('message_reactions').upsert({
          message_id: messageId,
          user_id: this.db.me.id,
          reaction: emoji,
        });
      }
    }
    this.persist();
  }

  editMessage(messageId: string, nextText: string): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg || msg.senderId !== this.db.me.id) return;
    msg.text = nextText;
    msg.editedAt = new Date().toISOString();
    const conv = this.db.conversations.find((c) => c.id === msg.conversationId);
    if (conv) conv.lastMessageText = nextText;
    this.persist();

    if (isSupabaseConfigured && supabase && conv) {
      void e2eeCipher
        .encrypt(
          nextText,
          conv.members.map((m) => m.userId)
        )
        .then((env) =>
          supabase
            ?.from('messages')
            .update({
              ciphertext: encodeEnvelopeToByteaHex(env),
              edited_at: msg.editedAt,
            })
            .eq('id', messageId)
        );
    }
  }

  deleteMessage(messageId: string, forEveryone: boolean): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    if (forEveryone && msg.senderId === this.db.me.id) {
      msg.deletedForAllAt = new Date().toISOString();
      msg.text = 'This message was deleted';
      if (msg.mediaId) {
        void deleteMediaBlob(msg.mediaId);
      }
      if (isSupabaseConfigured && supabase) {
        void supabase
          .from('messages')
          .update({ deleted_for_all_at: msg.deletedForAllAt })
          .eq('id', messageId);
      }
    } else {
      this.db.messages = this.db.messages.filter((m) => m.id !== messageId);
    }
    this.persist();
  }

  // ===== Group Management (Role-Enforced + System Messages) =====
  updateGroupInfo(
    conversationId: string,
    patch: Partial<
      Pick<
        Conversation,
        'title' | 'description' | 'avatarUrl' | 'onlyAdminsCanSend' | 'onlyAdminsCanEditInfo' | 'onlyAdminsCanAdd'
      >
    >
  ): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
    if (!canPerformGroupAction(conv, this.db.me.id, 'edit_info')) {
      return { ok: false, error: 'Only group admins can edit group info' };
    }
    const prevTitle = conv.title;
    Object.assign(conv, patch);
    if (patch.title && patch.title !== prevTitle) {
      this.pushSystemMessage(
        conversationId,
        `${this.db.me.displayName} changed group name to "${patch.title}"`
      );
    }
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversations')
        .update({
          title: conv.title,
          description: conv.description ?? '',
          avatar_path: conv.avatarUrl ?? null,
          only_admins_can_send: conv.onlyAdminsCanSend,
          only_admins_can_edit_info: conv.onlyAdminsCanEditInfo,
          only_admins_can_add: conv.onlyAdminsCanAdd,
        })
        .eq('id', conversationId);
    }
    return { ok: true };
  }

  setGroupMemberRole(
    conversationId: string,
    userId: string,
    role: GroupRole
  ): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, error: 'Group not found' };
    if (!canPerformGroupAction(conv, this.db.me.id, 'change_role', userId)) {
      return { ok: false, error: 'Only the group owner can promote or demote admins' };
    }
    if (role === 'owner') return { ok: false, error: 'Cannot assign duplicate owner' };
    const member = conv.members.find((m) => m.userId === userId);
    if (!member) return { ok: false, error: 'Member not found' };
    member.role = role;
    const targetName = this.db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
    this.pushSystemMessage(
      conversationId,
      role === 'admin'
        ? `${this.db.me.displayName} made ${targetName} an admin`
        : `${this.db.me.displayName} removed admin role from ${targetName}`
    );
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .update({ role })
        .eq('conversation_id', conversationId)
        .eq('user_id', userId);
    }
    return { ok: true };
  }

  addGroupMember(
    conversationId: string,
    userId: string
  ): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, error: 'Group not found' };
    if (!canPerformGroupAction(conv, this.db.me.id, 'add_member')) {
      return { ok: false, error: 'Only group admins can add members' };
    }
    if (!conv.members.some((m) => m.userId === userId)) {
      const joinedAt = new Date().toISOString();
      conv.members.push({ userId, role: 'member', joinedAt });
      const addedName = this.db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
      this.pushSystemMessage(conversationId, `${this.db.me.displayName} added ${addedName}`);
      this.persist();
      if (isSupabaseConfigured && supabase) {
        void supabase.from('conversation_members').insert({
          conversation_id: conversationId,
          user_id: userId,
          role: 'member',
          joined_at: joinedAt,
        });
      }
    }
    return { ok: true };
  }

  removeGroupMember(
    conversationId: string,
    userId: string
  ): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, error: 'Group not found' };
    if (!canPerformGroupAction(conv, this.db.me.id, 'remove_member', userId)) {
      return { ok: false, error: 'Insufficient permissions to remove this member' };
    }
    const targetName = this.db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
    conv.members = conv.members.filter((m) => m.userId !== userId);
    this.pushSystemMessage(
      conversationId,
      userId === this.db.me.id
        ? `${this.db.me.displayName} left`
        : `${this.db.me.displayName} removed ${targetName}`
    );
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .delete()
        .eq('conversation_id', conversationId)
        .eq('user_id', userId);
    }
    return { ok: true };
  }

  leaveGroup(conversationId: string): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
    const selfMember = conv.members.find((m) => m.userId === this.db.me.id);
    if (!selfMember) return { ok: false, error: 'Not a member' };
    conv.members = conv.members.filter((m) => m.userId !== this.db.me.id);
    if (selfMember.role === 'owner' && conv.members.length > 0) {
      const nextOwner = conv.members.find((m) => m.role === 'admin') ?? conv.members[0];
      if (nextOwner) nextOwner.role = 'owner';
    }
    this.pushSystemMessage(conversationId, `${this.db.me.displayName} left`);
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversation_members')
        .delete()
        .eq('conversation_id', conversationId)
        .eq('user_id', this.db.me.id);
    }
    return { ok: true };
  }

  deleteGroup(conversationId: string): { ok: boolean; error?: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
    if (!canPerformGroupAction(conv, this.db.me.id, 'delete_group')) {
      return { ok: false, error: 'Only the group owner can delete this group' };
    }
    this.db.conversations = this.db.conversations.filter((c) => c.id !== conversationId);
    this.db.messages = this.db.messages.filter((m) => m.conversationId !== conversationId);
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('conversations').delete().eq('id', conversationId);
    }
    return { ok: true };
  }

  resetGroupInviteCode(conversationId: string): string {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return '';
    if (!canPerformGroupAction(conv, this.db.me.id, 'reset_invite')) {
      return conv.inviteCode || '';
    }
    conv.inviteCode = `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('conversations')
        .update({ invite_code: conv.inviteCode })
        .eq('id', conversationId);
      void supabase.from('group_invites').insert({
        conversation_id: conversationId,
        code: conv.inviteCode,
        created_by: this.db.me.id,
      });
    }
    return conv.inviteCode;
  }

  // ===== Status (24h Ephemeral) =====
  getActiveStatuses(referenceNow = Date.now()): StatusItem[] {
    return this.db.statuses.filter(
      (s) => new Date(s.expiresAt).getTime() > referenceNow
    );
  }

  async createStatusWithMedia(params: {
    kind: StatusKind;
    text?: string;
    caption?: string;
    bgColor?: string;
    mediaUrl?: string;
    file?: File;
    audience: 'contacts' | 'selected' | 'hidden_from';
  }): Promise<{ ok: boolean; item?: StatusItem; errorCode?: string }> {
    let mediaUrl = params.mediaUrl;
    if (params.file && (params.kind === 'photo' || params.kind === 'video')) {
      const cat = params.kind === 'photo' ? 'image' : 'video';
      const val = validateMediaFile(params.file, cat);
      if (!val.ok) {
        return { ok: false, errorCode: val.errorCode || 'invalid_file' };
      }
      const bytes = new Uint8Array(await params.file.arrayBuffer());
      const enc = await encryptMediaBytes(bytes);
      const stMediaId = `stmed-${Date.now()}`;
      mediaUrl = await saveMediaBlob(stMediaId, params.file, params.file.name);
      if (isSupabaseConfigured && supabase) {
        const storagePath = `${this.db.me.id}/${stMediaId}.enc`;
        const { data: signed } = await supabase.storage
          .from('status-media')
          .createSignedUploadUrl(storagePath);
        if (signed?.token) {
          const cipherCopy = new Uint8Array(enc.ciphertext.byteLength);
          cipherCopy.set(enc.ciphertext);
          await supabase.storage
            .from('status-media')
            .uploadToSignedUrl(storagePath, signed.token, new Blob([cipherCopy]));
        }
        if (!mediaUrl) mediaUrl = storagePath;
      }
    }

    const item = this.createStatus({
      kind: params.kind,
      text: params.text,
      caption: params.caption,
      bgColor: params.bgColor,
      mediaUrl,
      audience: params.audience,
    });
    return { ok: true, item };
  }

  createStatus(params: {
    kind: StatusKind;
    text?: string;
    caption?: string;
    bgColor?: string;
    mediaUrl?: string;
    audience: 'contacts' | 'selected' | 'hidden_from';
  }): StatusItem {
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const item: StatusItem = {
      id: `st-${Date.now()}`,
      userId: this.db.me.id,
      userName: this.db.me.displayName,
      userAvatarColor: this.db.me.avatarColor,
      kind: params.kind,
      text: params.text,
      caption: params.caption,
      bgColor: params.bgColor ?? '#1E40AF',
      mediaUrl: params.mediaUrl,
      audience: params.audience,
      createdAt,
      expiresAt,
      viewedByMe: true,
      views: [],
    };
    this.db.statuses.unshift(item);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      void supabase.from('statuses').insert({
        id: item.id,
        user_id: this.db.me.id,
        kind: item.kind,
        content_path: item.mediaUrl ?? null,
        text_content: item.text ?? null,
        caption: item.caption ?? null,
        bg_color: item.bgColor ?? '#1E40AF',
        audience: item.audience,
        created_at: item.createdAt,
      });
    }

    return item;
  }

  markStatusViewed(statusId: string): void {
    const st = this.db.statuses.find((s) => s.id === statusId);
    if (!st) return;
    st.viewedByMe = true;
    const viewedAt = new Date().toISOString();
    if (!st.views.some((v) => v.userId === this.db.me.id)) {
      st.views.unshift({
        userId: this.db.me.id,
        displayName: this.db.me.displayName,
        avatarColor: this.db.me.avatarColor,
        viewedAt,
      });
    }
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('status_views').upsert({
        status_id: statusId,
        viewer_id: this.db.me.id,
        viewed_at: viewedAt,
      });
    }
  }

  reactToStatus(statusId: string, reaction: string): void {
    const st = this.db.statuses.find((s) => s.id === statusId);
    if (!st) return;
    const existing = st.views.find((v) => v.userId === this.db.me.id);
    if (existing) {
      existing.reaction = reaction;
    } else {
      st.views.unshift({
        userId: this.db.me.id,
        displayName: this.db.me.displayName,
        avatarColor: this.db.me.avatarColor,
        viewedAt: new Date().toISOString(),
        reaction,
      });
    }
    this.persist();
  }

  toggleMuteStatusUser(userId: string): void {
    let mutedNow = false;
    this.db.statuses.forEach((s) => {
      if (s.userId === userId) {
        s.muted = !s.muted;
        mutedNow = Boolean(s.muted);
      }
    });
    this.persist();
    if (isSupabaseConfigured && supabase) {
      if (mutedNow) {
        void supabase.from('status_mutes').upsert({
          user_id: this.db.me.id,
          muted_user_id: userId,
        });
      } else {
        void supabase
          .from('status_mutes')
          .delete()
          .eq('user_id', this.db.me.id)
          .eq('muted_user_id', userId);
      }
    }
  }

  deleteStatus(statusId: string): void {
    this.db.statuses = this.db.statuses.filter((s) => s.id !== statusId);
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('statuses').delete().eq('id', statusId);
    }
  }

  // ===== Calls =====
  logCall(params: {
    conversationId: string;
    peerName: string;
    peerUserId?: string;
    avatarColor: string;
    kind: CallKind;
    isGroup: boolean;
    durationSec: number;
    state?: CallRecord['state'];
  }): CallRecord {
    const rec: CallRecord = {
      id: `call-${Date.now()}`,
      conversationId: params.conversationId,
      peerName: params.peerName,
      peerUserId: params.peerUserId,
      avatarColor: params.avatarColor,
      kind: params.kind,
      direction: 'outgoing',
      isGroup: params.isGroup,
      state: params.state ?? 'ended',
      startedAt: new Date().toISOString(),
      durationSec: params.durationSec,
      participants: [
        {
          userId: this.db.me.id,
          displayName: this.db.me.displayName,
          avatarColor: this.db.me.avatarColor,
          muted: false,
          cameraOn: params.kind === 'video',
          speaking: false,
        },
      ],
    };
    this.db.calls.unshift(rec);
    this.persist();
    return rec;
  }

  // ===== NOVA AI (User-selected only, confirmation required for actions) =====
  async askNovaAi(params: {
    prompt: string;
    selectedMessages?: Message[];
    mode?: 'assistant' | 'translate' | 'summarize' | 'smart_reply';
    targetConversationId?: string;
  }): Promise<AiChatMessage> {
    const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const userMsg: AiChatMessage = {
      id: `ai-u-${uid()}`,
      role: 'user',
      text: params.prompt,
      selectedContextCount: params.selectedMessages?.length ?? 0,
      state: 'complete',
      createdAt: new Date().toISOString(),
    };
    this.db.aiMessages.push(userMsg);

    if (FEATURE_FLAGS.ENABLE_AI_BACKEND && FEATURE_FLAGS.AI_API_BASE) {
      try {
        const res = await fetch(`${FEATURE_FLAGS.AI_API_BASE}/assistant`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: params.prompt,
            selectedMessages: (params.selectedMessages ?? []).map((m) => ({
              sender: m.senderName,
              text: m.text,
            })),
            mode: params.mode ?? 'assistant',
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { reply: string; proposal?: AiActionProposal };
          const assistantMsg: AiChatMessage = {
            id: `ai-a-${uid()}`,
            role: 'assistant',
            text: data.reply,
            aiGenerated: true,
            proposal: data.proposal,
            state: 'complete',
            createdAt: new Date().toISOString(),
          };
          this.db.aiMessages.push(assistantMsg);
          this.persist();
          return assistantMsg;
        }
      } catch {
        // Fall through cleanly to unavailable/deterministic mode
      }
    }

    const lower = params.prompt.toLowerCase();
    const selected = params.selectedMessages ?? [];
    let replyText = '';
    let proposal: AiActionProposal | undefined;

    if (params.mode === 'translate' || lower.includes('translate') || lower.includes('urdu')) {
      const sample = selected[0]?.text ?? params.prompt;
      const isUrduInput = /[\u0600-\u06FF]/.test(sample);
      replyText = isUrduInput
        ? `English translation of selected text:\n"Yes certainly, I will review the Urdu layout and translations by 5 PM today."`
        : `اردو ترجمہ (منتخب کردہ متن):\n"جی ہاں، ہم نے سیکیورٹی کیز اور ڈیزائن ٹوکنز کی جانچ مکمل کر لی ہے۔"`;
      if (params.targetConversationId) {
        proposal = {
          id: `prop-${uid()}`,
          actionType: 'translate_and_send',
          title: 'Send Translated Reply?',
          summary: `Send translated message to conversation`,
          targetLabel: this.getConversation(params.targetConversationId)?.title ?? 'Selected Chat',
          payload: {
            conversationId: params.targetConversationId,
            text: isUrduInput
              ? 'Yes certainly, I will review the Urdu layout and translations by 5 PM today.'
              : 'جی ہاں، ہم نے سیکیورٹی کیز اور ڈیزائن ٹوکنز کی جانچ مکمل کر لی ہے۔',
          },
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
      }
    } else if (params.mode === 'summarize' || lower.includes('summarize') || selected.length > 0) {
      const lines = selected.length
        ? selected.map((m) => `• ${m.senderName}: ${m.text}`).join('\n')
        : '• Key topics reviewed: Design tokens, Safety Number QR verification, and Urdu RTL alignment.';
      replyText = `Summary of ${selected.length || 'selected'} messages:\n${lines}\n\nNext step: Confirm Safety Number review before v3.4 release.`;
    } else if (lower.includes('send') || lower.includes('draft') || lower.includes('reply')) {
      const targetConv = this.db.conversations[0];
      const draft = 'Thanks for the update! I reviewed the Safety Number QR flow and Urdu RTL layout—everything looks ready.';
      replyText = `Here is a draft reply you can review or confirm before sending:\n\n"${draft}"`;
      proposal = {
        id: `prop-${uid()}`,
        actionType: 'send_message',
        title: 'Confirm Sending Draft Message',
        summary: `Send this AI-drafted reply to ${targetConv?.title ?? 'Elena Rostova'}`,
        targetLabel: targetConv?.title ?? 'Elena Rostova',
        payload: {
          conversationId: targetConv?.id ?? 'conv-elena',
          text: draft,
        },
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    } else if (lower.includes('privacy') || lower.includes('receipt')) {
      replyText = 'I can prepare a privacy setting change for you, which requires your explicit confirmation below.';
      proposal = {
        id: `prop-${uid()}`,
        actionType: 'update_privacy',
        title: 'Update Read Receipts Setting?',
        summary: 'Turn off Read Receipts across your account',
        targetLabel: 'Privacy Settings',
        payload: { readReceipts: false },
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    } else {
      replyText =
        'I analyzed your request locally. Try selecting messages in a chat and tapping "Ask NOVA" to summarize threads, generate editable smart replies, or translate between Urdu and English.';
    }

    const assistantMsg: AiChatMessage = {
      id: `ai-a-${uid()}`,
      role: 'assistant',
      text: replyText,
      aiGenerated: true,
      selectedContextCount: selected.length,
      proposal,
      state: 'complete',
      createdAt: new Date().toISOString(),
    };
    this.db.aiMessages.push(assistantMsg);
    this.persist();
    return assistantMsg;
  }

  async resolveAiProposal(
    messageId: string,
    decision: 'confirmed' | 'cancelled'
  ): Promise<{ executed: boolean; proposal?: AiActionProposal }> {
    const msg = this.db.aiMessages.find((m) => m.id === messageId);
    if (!msg?.proposal || msg.proposal.status !== 'pending') {
      return { executed: false };
    }
    msg.proposal.status = decision;
    if (decision === 'confirmed') {
      const p = msg.proposal;
      if (p.actionType === 'send_message' || p.actionType === 'translate_and_send') {
        const convId = String(p.payload.conversationId || 'conv-elena');
        const text = String(p.payload.text || '');
        if (text) {
          await this.sendMessage({ conversationId: convId, text });
        }
      } else if (p.actionType === 'update_privacy') {
        if (typeof p.payload.readReceipts === 'boolean') {
          this.updatePrivacy({ readReceipts: p.payload.readReceipts });
        }
      }
      this.persist();
      return { executed: true, proposal: msg.proposal };
    }
    this.persist();
    return { executed: false, proposal: msg.proposal };
  }

  clearAiHistory(): void {
    this.db.aiMessages = this.db.aiMessages.slice(0, 1);
    this.persist();
  }

  // ===== Settings, Security, Devices, Reports, Export =====
  updatePrivacy(patch: Partial<PrivacySettings>): PrivacySettings {
    this.db.privacy = { ...this.db.privacy, ...patch };
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase.from('privacy_settings').upsert({
        user_id: this.db.me.id,
        last_seen: this.db.privacy.lastSeen,
        online: this.db.privacy.online,
        photo: this.db.privacy.photo,
        about: this.db.privacy.about,
        status_audience: this.db.privacy.statusAudience,
        read_receipts: this.db.privacy.readReceipts,
        discoverable_by_phone: this.db.privacy.discoverableByPhone,
        discoverable_by_username: this.db.privacy.discoverableByUsername,
        lock_screen_preview: this.db.privacy.lockScreenPreview,
      });
    }
    return this.db.privacy;
  }

  updateNotifications(patch: Partial<NotificationSettings>): NotificationSettings {
    this.db.notifications = { ...this.db.notifications, ...patch };
    this.persist();
    return this.db.notifications;
  }

  updateAiSettings(patch: Partial<AiSettings>): AiSettings {
    this.db.aiSettings = { ...this.db.aiSettings, ...patch };
    this.persist();
    return this.db.aiSettings;
  }

  updateTwoStep(patch: Partial<NovaDatabase['twoStep']>): NovaDatabase['twoStep'] {
    this.db.twoStep = { ...this.db.twoStep, ...patch };
    this.persist();
    return this.db.twoStep;
  }

  revokeDevice(deviceId: string): void {
    this.db.devices = this.db.devices.filter((d) => d.id !== deviceId || d.isCurrent);
    this.persist();
  }

  blockUser(userId: string): void {
    if (!this.db.blockedUserIds.includes(userId)) {
      this.db.blockedUserIds.push(userId);
      this.persist();
      if (isSupabaseConfigured && supabase) {
        void supabase.from('blocks').upsert({
          blocker_id: this.db.me.id,
          blocked_id: userId,
        });
      }
    }
  }

  unblockUser(userId: string): void {
    this.db.blockedUserIds = this.db.blockedUserIds.filter((id) => id !== userId);
    this.persist();
    if (isSupabaseConfigured && supabase) {
      void supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', this.db.me.id)
        .eq('blocked_id', userId);
    }
  }

  submitUserReport(params: {
    targetUserId: string;
    reason: string;
    excerpt: string;
    conversationId?: string;
  }): ReportRecord {
    const target = this.db.profiles.find((p) => p.id === params.targetUserId);
    const createdAt = new Date().toISOString();
    const report: ReportRecord = {
      id: `REP-${Math.floor(1000 + Math.random() * 9000)}`,
      reporterId: this.db.me.id,
      reporterName: this.db.me.displayName,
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
    this.db.reports.unshift(report);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      void supabase.from('reports').insert({
        id: report.id,
        reporter_id: this.db.me.id,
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
  }

  exportMyDataJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile: this.db.me,
        privacy: this.db.privacy,
        devices: this.db.devices.map((d) => ({
          name: d.name,
          platform: d.platform,
          fingerprint: d.fingerprint,
        })),
        conversationsCount: this.db.conversations.length,
        note: FEATURE_FLAGS.ENABLE_REAL_E2EE
          ? 'Message ciphertext resides on device; plaintext export reflects local client state only.'
          : 'Demo encryption interface active; export reflects local client state only.',
      },
      null,
      2
    );
  }

  deleteAccount(): void {
    this.db = createInitialDatabase();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DB_STORAGE_KEY);
    }
  }

  // ===== Admin Operations (Server-checked when Supabase configured; Demo-mode gated otherwise) =====
  async adminSignIn(params: {
    email: string;
    password: string;
    mfaCode: string;
  }): Promise<{ ok: boolean; admin?: AdminUserRecord; error?: string }> {
    const email = params.email.trim().toLowerCase();
    const password = params.password.trim();
    const mfaCode = params.mfaCode.trim();

    if (!email || !password || !/^\d{6}$/.test(mfaCode)) {
      return { ok: false, error: 'Enter your admin email, password, and 6-digit TOTP MFA code.' };
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.functions.invoke('admin-sign-in', {
          body: { email, password, mfaCode },
        });
        if (error) {
          return { ok: false, error: error.message || 'Server-side admin verification failed.' };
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
        error: 'Admin sign-in requires a configured Supabase backend (admin-sign-in Edge Function) or VITE_DEMO_MODE=true.',
      };
    }

    const matched = this.db.adminRoster.find(
      (a) => a.email.toLowerCase() === email && a.active
    );
    if (!matched || password !== 'nova-admin-demo' || mfaCode !== '123456') {
      return { ok: false, error: 'Invalid demo admin credentials or MFA code.' };
    }

    this.appendAudit({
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
  }

  appendAudit(entry: Omit<AuditLogEntry, 'id' | 'createdAt' | 'ip'>): AuditLogEntry {
    const record: AuditLogEntry = {
      ...entry,
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      ip: '198.51.100.42',
      createdAt: new Date().toISOString(),
    };
    this.db.auditLog.unshift(record);
    this.persist();
    return record;
  }

  adminUpdateUserStatus(params: {
    userId: string;
    status: Profile['status'];
    reason: string;
    adminId: string;
    adminName: string;
    adminRole: AdminRole;
  }): void {
    const target = this.db.profiles.find((p) => p.id === params.userId);
    if (!target) return;
    target.status = params.status;
    this.appendAudit({
      adminId: params.adminId,
      adminName: params.adminName,
      adminRole: params.adminRole,
      action: `user.status_${params.status}`,
      targetType: 'user',
      targetId: params.userId,
      result: 'success',
      details: params.reason,
    });
  }

  adminResolveReport(params: {
    reportId: string;
    status: ReportStatus;
    resolutionNotes: string;
    adminId: string;
    adminName: string;
    adminRole: AdminRole;
  }): void {
    const report = this.db.reports.find((r) => r.id === params.reportId);
    if (!report) return;
    report.status = params.status;
    report.resolutionNotes = params.resolutionNotes;
    report.resolvedAt = new Date().toISOString();
    this.appendAudit({
      adminId: params.adminId,
      adminName: params.adminName,
      adminRole: params.adminRole,
      action: `report.${params.status}`,
      targetType: 'report',
      targetId: params.reportId,
      result: 'success',
      details: params.resolutionNotes,
    });
  }

  adminUpdateSystemSettings(
    patch: Partial<SystemSettingsState>,
    admin: { id: string; name: string; role: AdminRole },
    reason: string
  ): void {
    this.db.systemSettings = { ...this.db.systemSettings, ...patch };
    this.appendAudit({
      adminId: admin.id,
      adminName: admin.name,
      adminRole: admin.role,
      action: 'system.settings_updated',
      targetType: 'system',
      targetId: 'global-config',
      result: 'success',
      details: `${reason} (${Object.keys(patch).join(', ')})`,
    });
  }

  adminUpdateAdminRole(
    targetAdminId: string,
    nextRole: AdminRole,
    actor: { id: string; name: string; role: AdminRole },
    reason: string
  ): void {
    const target = this.db.adminRoster.find((a) => a.id === targetAdminId);
    if (!target) return;
    target.role = nextRole;
    this.appendAudit({
      adminId: actor.id,
      adminName: actor.name,
      adminRole: actor.role,
      action: 'role.updated',
      targetType: 'role',
      targetId: targetAdminId,
      result: 'success',
      details: `Changed ${target.email} role to ${nextRole}: ${reason}`,
    });
  }

  adminMarkRiskSignalReviewed(
    signalId: string,
    actor: { id: string; name: string; role: AdminRole }
  ): void {
    const sig = this.db.riskSignals.find((s) => s.id === signalId);
    if (!sig) return;
    sig.reviewed = true;
    this.appendAudit({
      adminId: actor.id,
      adminName: actor.name,
      adminRole: actor.role,
      action: 'risk_signal.reviewed',
      targetType: 'user',
      targetId: sig.userId,
      result: 'success',
      details: `Marked risk signal ${signalId} reviewed`,
    });
  }
}

export const novaService = new NovaDataStore();

import {
  decodeEnvelopeFromBytea,
  e2eeCipher,
} from '@/src/lib/crypto/e2ee';
import { hashPhoneE164, normalizeE164Phone } from '@/src/lib/media/mediaUtils';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import type {
  ConversationMember,
  GroupRole,
  Message,
  PrivacySettings,
  Profile,
  ReportRecord,
  StatusItem,
  ThemeMode,
  UserAccountStatus,
} from '@/src/types/nova';
import type {
  StoreContext,
  SupabaseConversationMemberRow,
  SupabaseConversationRow,
  SupabaseMessageRow,
  SupabasePrivacyRow,
  SupabaseProfileRow,
  SupabasePublicProfileRow,
  SupabaseReceiptRow,
  SupabaseReportRow,
  SupabaseStatusRow,
} from './storeContext';

const SAFE_PROFILE_COLUMNS =
  'id,username,display_name,avatar_path,avatar_color,about,phone_verified,email_verified,language,theme,status,online,last_seen,public_key_fingerprint,trust_score,risk_flags,created_at';

function mapProfileRow(row: SupabaseProfileRow): Profile {
  return {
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
  };
}

export function createAuthAndSyncService(ctx: StoreContext) {
  const mapSupabaseMessage = async (
    row: SupabaseMessageRow,
    receipts: SupabaseReceiptRow[]
  ): Promise<Message> => {
    const db = ctx.getDb();
    let text = '[Encrypted payload]';
    let envelope: Message['envelope'];
    try {
      envelope = decodeEnvelopeFromBytea(row.ciphertext);
      text = await e2eeCipher.decrypt(envelope);
    } catch {
      // keep fallback encrypted indicator if envelope cannot be decoded locally
    }

    const sender = db.profiles.find((p) => p.id === row.sender_id);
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
  };

  const hydrateFromSupabase = async (force = false): Promise<void> => {
    const { configured, client } = ctx.getSupabaseClient();
    if (!configured || !client) return;
    if (ctx.isHydrated() && !force) return;

    const { data: userData } = await client.auth.getUser();
    const authUserId = userData.user?.id;
    if (!authUserId) return;

    ctx.setHydrated(true);
    const db = ctx.getDb();

    const [
      peerProfilesRes,
      publicProfilesRes,
      privacyRes,
      convRes,
      membersRes,
      statusesRes,
      reportsRes,
    ] = await Promise.all([
      // Restricted by RLS to own profile + shared conversation peers; never queries phone_hash/email
      client.from('profiles').select(SAFE_PROFILE_COLUMNS),
      // Safe directory view exposing only id, username, display_name, avatar_path
      client.from('public_profiles').select('id,username,display_name,avatar_path'),
      client.from('privacy_settings').select('*').eq('user_id', authUserId).maybeSingle(),
      client.from('conversations').select('*'),
      client.from('conversation_members').select('*'),
      client.from('statuses').select('*').gt('expires_at', new Date().toISOString()),
      client.from('reports').select('*').order('created_at', { ascending: false }),
    ]);

    const profileMap = new Map<string, Profile>();
    if (publicProfilesRes.data) {
      (publicProfilesRes.data as SupabasePublicProfileRow[]).forEach((row) => {
        profileMap.set(row.id, {
          id: row.id,
          username: row.username,
          displayName: row.display_name,
          avatarUrl: row.avatar_path ?? undefined,
          avatarColor: '#1E40AF',
          about: '',
          phoneVerified: false,
          emailVerified: false,
          language: 'en',
          theme: 'system',
          status: 'active',
          online: false,
          lastSeen: new Date().toISOString(),
          publicKeyFingerprint: '0x0000...0000',
          createdAt: new Date().toISOString(),
        });
      });
    }
    if (peerProfilesRes.data) {
      (peerProfilesRes.data as SupabaseProfileRow[]).forEach((row) => {
        profileMap.set(row.id, mapProfileRow(row));
      });
    }
    if (profileMap.size > 0) {
      const merged = Array.from(profileMap.values());
      db.profiles = merged;
      const myProfile = profileMap.get(authUserId);
      if (myProfile) {
        db.me = myProfile;
      }
    }

    if (privacyRes.data) {
      const p = privacyRes.data as SupabasePrivacyRow;
      db.privacy = {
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

      const msgRes = await client
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true });
      const receiptRes = await client.from('message_receipts').select('*');

      const receiptsByMsg = new Map<string, SupabaseReceiptRow[]>();
      ((receiptRes.data as SupabaseReceiptRow[] | null) ?? []).forEach((r) => {
        const list = receiptsByMsg.get(r.message_id) ?? [];
        list.push(r);
        receiptsByMsg.set(r.message_id, list);
      });

      const mappedMessages: Message[] = [];
      for (const row of (msgRes.data as SupabaseMessageRow[] | null) ?? []) {
        const msg = await mapSupabaseMessage(row, receiptsByMsg.get(row.id) ?? []);
        mappedMessages.push(msg);
      }

      if (mappedMessages.length > 0 || convRows.length > 0) {
        db.messages = mappedMessages;
        db.conversations = convRows.map((c) => {
          const members: ConversationMember[] = memberRows
            .filter((m) => m.conversation_id === c.id)
            .map((m) => ({
              userId: m.user_id,
              role: (m.role as GroupRole) ?? 'member',
              joinedAt: m.joined_at ?? new Date().toISOString(),
            }));
          const myMember = memberRows.find(
            (m) => m.conversation_id === c.id && m.user_id === db.me.id
          );
          const convMsgs = mappedMessages.filter((m) => m.conversationId === c.id);
          const lastMsg = convMsgs[convMsgs.length - 1];
          const peer =
            c.type === 'direct'
              ? db.profiles.find(
                  (p) => p.id !== db.me.id && members.some((m) => m.userId === p.id)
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
              (m) => m.senderId !== db.me.id && m.deliveryState !== 'read'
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
      db.statuses = (statusesRes.data as SupabaseStatusRow[]).map((s) => {
        const owner = db.profiles.find((p) => p.id === s.user_id);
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
          viewedByMe: s.user_id === db.me.id,
          views: [],
        };
      });
    }

    if (reportsRes.data && reportsRes.data.length > 0) {
      db.reports = (reportsRes.data as SupabaseReportRow[]).map((r) => {
        const reporter = db.profiles.find((p) => p.id === r.reporter_id);
        const target = db.profiles.find((p) => p.id === r.target_user_id);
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

    ctx.persist();
  };

  return {
    hydrateFromSupabase,

    subscribeToConversationRealtime(conversationId: string): () => void {
      const { configured, client } = ctx.getSupabaseClient();
      if (!configured || !client) {
        return () => undefined;
      }

      const channelKey = `nova-conv-${conversationId}`;
      const existing = ctx.activeChannels.get(channelKey);
      if (existing) {
        void client.removeChannel(existing);
        ctx.activeChannels.delete(channelKey);
      }

      const channel = client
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
            const db = ctx.getDb();
            const row = payload.new as SupabaseMessageRow | undefined;
            if (!row?.id) return;
            const mapped = await mapSupabaseMessage(row, []);
            const idx = db.messages.findIndex((m) => m.id === mapped.id);
            if (idx >= 0) {
              db.messages[idx] = mapped;
            } else {
              db.messages.push(mapped);
            }
            const conv = db.conversations.find((c) => c.id === conversationId);
            if (conv) {
              conv.lastMessageText = mapped.text;
              conv.lastMessageAt = mapped.createdAt;
              conv.lastMessageSenderId = mapped.senderId;
            }
            ctx.persist();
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
            const db = ctx.getDb();
            const receipt = payload.new as SupabaseReceiptRow | undefined;
            if (!receipt?.message_id) return;
            const target = db.messages.find((m) => m.id === receipt.message_id);
            if (!target) return;
            if (receipt.read_at) {
              target.deliveryState = 'read';
              target.readAt = receipt.read_at;
            } else if (receipt.delivered_at) {
              target.deliveryState = 'delivered';
              target.deliveredAt = receipt.delivered_at;
            }
            ctx.persist();
          }
        )
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          const db = ctx.getDb();
          const data = payload as { userId?: string; isTyping?: boolean } | undefined;
          if (!data?.userId || data.userId === db.me.id) return;
          const conv = db.conversations.find((c) => c.id === conversationId);
          if (!conv) return;
          const current = new Set(conv.typingUserIds ?? []);
          if (data.isTyping) current.add(data.userId);
          else current.delete(data.userId);
          conv.typingUserIds = Array.from(current);
          ctx.persist();
        })
        .subscribe();

      ctx.activeChannels.set(channelKey, channel);

      return () => {
        const ch = ctx.activeChannels.get(channelKey);
        if (ch) {
          void client.removeChannel(ch);
        }
        ctx.activeChannels.delete(channelKey);
      };
    },

    sendTypingIndicator(conversationId: string, isTyping: boolean): void {
      const { configured, client } = ctx.getSupabaseClient();
      if (!configured || !client) return;
      const ch = ctx.activeChannels.get(`nova-conv-${conversationId}`);
      if (!ch) return;
      void ch.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: ctx.getDb().me.id, isTyping },
      });
    },

    async sendPhoneOtp(
      phone: string
    ): Promise<{ ok: boolean; error?: string; providerUnconfigured?: boolean }> {
      const { configured, client } = ctx.getSupabaseClient();
      if (configured && client) {
        try {
          const { error } = await client.auth.signInWithOtp({ phone });
          if (error) {
            const msg = error.message || 'Unable to send phone OTP.';
            const providerUnconfigured =
              /unsupported phone provider|phone provider|sms|twilio|provider is not enabled|not supported/i.test(
                msg
              );
            return { ok: false, error: msg, providerUnconfigured };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return { ok: false, error: msg, providerUnconfigured: /phone|sms|provider/i.test(msg) };
        }
      }
      ctx.getDb().me.phone = phone;
      ctx.persist();
      return { ok: true };
    },

    async verifyPhoneOtp(phone: string, code: string): Promise<{ ok: boolean; error?: string }> {
      const cleanCode = code.trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        return { ok: false, error: 'Please enter a 6-digit verification code.' };
      }
      const parsed = normalizeE164Phone('', phone);
      const canonicalPhone = parsed.valid ? parsed.e164 : phone;
      const phoneHash = await hashPhoneE164(canonicalPhone);

      const { configured, client } = ctx.getSupabaseClient();
      if (configured && client) {
        const { error } = await client.auth.verifyOtp({
          phone: canonicalPhone,
          token: cleanCode,
          type: 'sms',
        });
        if (error) return { ok: false, error: error.message };
        await hydrateFromSupabase(true);
        const { data: userData } = await client.auth.getUser();
        if (userData.user?.id) {
          await client
            .from('profiles')
            .update({
              phone_hash: phoneHash,
              phone_verified: true,
            })
            .eq('id', userData.user.id);
        }
      } else if (cleanCode !== '123456') {
        return {
          ok: false,
          error: 'Invalid verification code. Use 123456 in demo mode.',
        };
      }

      const db = ctx.getDb();
      db.me.phone = canonicalPhone;
      db.me.phoneVerified = true;
      ctx.persist();
      return { ok: true };
    },

    async sendEmailMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
      const { configured, client } = ctx.getSupabaseClient();
      if (configured && client) {
        const redirectTo =
          typeof window !== 'undefined' ? `${window.location.origin}/chats` : undefined;
        const { error } = await client.auth.signInWithOtp({
          email,
          options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
        });
        if (error) return { ok: false, error: error.message };
      }
      ctx.getDb().me.email = email;
      ctx.persist();
      return { ok: true };
    },

    async verifyEmailOtp(email: string, code: string): Promise<{ ok: boolean; error?: string }> {
      const cleanCode = code.trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        return { ok: false, error: 'Please enter a 6-digit verification code.' };
      }
      const { configured, client } = ctx.getSupabaseClient();
      if (configured && client) {
        const { error } = await client.auth.verifyOtp({
          email,
          token: cleanCode,
          type: 'email',
        });
        if (error) return { ok: false, error: error.message };
        await hydrateFromSupabase(true);
      } else if (cleanCode !== '123456') {
        return {
          ok: false,
          error: 'Invalid verification code. Use 123456 in demo mode.',
        };
      }

      const db = ctx.getDb();
      db.me.email = email;
      db.me.emailVerified = true;
      ctx.persist();
      return { ok: true };
    },

    async verifyEmailMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
      const { configured, client } = ctx.getSupabaseClient();
      if (configured && client) {
        const { data } = await client.auth.getSession();
        if (!data.session) {
          return {
            ok: false,
            error:
              'Click the magic link in your email inbox or enter the 6-digit code above.',
          };
        }
        await hydrateFromSupabase(true);
      }
      const db = ctx.getDb();
      db.me.email = email;
      db.me.emailVerified = true;
      ctx.persist();
      return { ok: true };
    },

    async signOutFromBackend(): Promise<void> {
      const { configured, client } = ctx.getRawSupabaseClient();
      if (configured && client) {
        await client.auth.signOut().catch(() => undefined);
      }
      ctx.setHydrated(false);
    },
  };
}

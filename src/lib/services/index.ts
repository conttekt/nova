import { e2eeCipher } from '@/src/lib/crypto/e2ee';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { createInitialDatabase, type NovaDatabase } from './mockDb';
import type {
  AdminRole,
  AiActionProposal,
  AiChatMessage,
  AiSettings,
  AuditLogEntry,
  CallKind,
  CallRecord,
  Conversation,
  GroupRole,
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
} from '@/src/types/nova';

const DB_STORAGE_KEY = 'nova_chat_db_v1';

export class NovaDataStore {
  private db: NovaDatabase;
  private listeners = new Set<() => void>();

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
    if (code === '000000') {
      return { ok: false, error: 'Invalid verification code. Try 123456 for demo.' };
    }
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: 'sms',
      });
      if (error) return { ok: false, error: error.message };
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

  async verifyEmailMagicLink(email: string): Promise<{ ok: boolean }> {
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

  updateMyProfile(patch: Partial<Pick<Profile, 'displayName' | 'username' | 'about' | 'avatarColor' | 'avatarUrl'>>): Profile {
    this.db.me = { ...this.db.me, ...patch };
    this.db.profiles = this.db.profiles.map((p) => (p.id === this.db.me.id ? this.db.me : p));
    this.persist();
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
    return {
      matchedProfiles: this.db.profiles.filter((p) => matchedIds.includes(p.id)),
    };
  }

  revokeAndDeleteContactSync(): void {
    this.db.contactSync = {
      enabled: false,
      consentedAt: null,
      revokedAt: new Date().toISOString(),
      syncedHashesCount: 0,
      matchedUserIds: [],
    };
    this.persist();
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
      lastMessageText: 'End-to-end encrypted chat created.',
      lastMessageAt: new Date().toISOString(),
    };
    this.db.conversations.unshift(created);
    this.persist();
    return created;
  }

  createGroupConversation(title: string, memberIds: string[]): Conversation {
    const uniqueIds = Array.from(new Set([this.db.me.id, ...memberIds]));
    const created: Conversation = {
      id: `conv-grp-${Date.now()}`,
      type: 'group',
      title: title.trim() || 'New Encrypted Group',
      avatarColor: '#1E40AF',
      inviteCode: `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      onlyAdminsCanSend: false,
      onlyAdminsCanEditInfo: true,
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
    this.db.messages.push({
      id: `msg-sys-${Date.now()}`,
      conversationId: created.id,
      senderId: this.db.me.id,
      senderName: this.db.me.displayName,
      kind: 'system',
      text: `${this.db.me.displayName} created "${created.title}" • E2EE group interface active`,
      deliveryState: 'read',
      reactions: [],
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return created;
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
  }

  togglePinConversation(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.pinned = !conv.pinned;
    this.persist();
  }

  toggleArchiveConversation(conversationId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.archived = !conv.archived;
    this.persist();
  }

  async sendMessage(params: {
    conversationId: string;
    text: string;
    kind?: MessageKind;
    mediaName?: string;
    mediaSize?: string;
    mediaUrl?: string;
    durationSec?: number;
    replyToId?: string;
    forwarded?: boolean;
    simulateFail?: boolean;
  }): Promise<Message> {
    const conv = this.db.conversations.find((c) => c.id === params.conversationId);
    if (!conv) throw new Error('Conversation not found');

    const recipients = conv.members.map((m) => m.userId);
    const envelope = await e2eeCipher.encrypt(params.text, recipients);
    // Verify decrypt roundtrip transparently behind the interface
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
      mediaName: params.mediaName,
      mediaSize: params.mediaSize,
      mediaUrl: params.mediaUrl,
      durationSec: params.durationSec,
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
        : msg.text;
    conv.lastMessageAt = msg.createdAt;
    conv.lastMessageSenderId = this.db.me.id;
    conv.lastMessageState = msg.deliveryState;
    this.persist();

    if (!params.simulateFail) {
      this.progressDeliveryStates(msg.id, conv.id);
    }
    return msg;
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
        if (state === 'read') target.readAt = new Date().toISOString();
        if (conv && conv.lastMessageSenderId === this.db.me.id) {
          conv.lastMessageState = state;
        }
        this.persist();
      }, delay);
    };
    step('sent', 250);
    step('delivered', 750);
    step('read', 1500);
  }

  retryFailedMessage(messageId: string): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    msg.deliveryState = 'sending';
    this.persist();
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
    } else {
      msg.reactions = msg.reactions.filter((r) => r.userId !== this.db.me.id);
      msg.reactions.push({
        userId: this.db.me.id,
        userName: this.db.me.displayName,
        emoji,
      });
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
  }

  deleteMessage(messageId: string, forEveryone: boolean): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    if (forEveryone && msg.senderId === this.db.me.id) {
      msg.deletedForAllAt = new Date().toISOString();
      msg.text = 'This message was deleted';
    } else {
      this.db.messages = this.db.messages.filter((m) => m.id !== messageId);
    }
    this.persist();
  }

  // ===== Group Management =====
  updateGroupInfo(conversationId: string, patch: Partial<Pick<Conversation, 'title' | 'onlyAdminsCanSend' | 'onlyAdminsCanEditInfo'>>): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || conv.type !== 'group') return;
    Object.assign(conv, patch);
    this.persist();
  }

  setGroupMemberRole(conversationId: string, userId: string, role: GroupRole): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    const member = conv.members.find((m) => m.userId === userId);
    if (member) {
      member.role = role;
      this.persist();
    }
  }

  addGroupMember(conversationId: string, userId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    if (!conv.members.some((m) => m.userId === userId)) {
      conv.members.push({ userId, role: 'member', joinedAt: new Date().toISOString() });
      this.persist();
    }
  }

  removeGroupMember(conversationId: string, userId: string): void {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    conv.members = conv.members.filter((m) => m.userId !== userId);
    this.persist();
  }

  resetGroupInviteCode(conversationId: string): string {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv) return '';
    conv.inviteCode = `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    this.persist();
    return conv.inviteCode;
  }

  // ===== Status (24h Ephemeral) =====
  getActiveStatuses(referenceNow = Date.now()): StatusItem[] {
    return this.db.statuses.filter(
      (s) => new Date(s.expiresAt).getTime() > referenceNow
    );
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
    return item;
  }

  markStatusViewed(statusId: string): void {
    const st = this.db.statuses.find((s) => s.id === statusId);
    if (!st) return;
    st.viewedByMe = true;
    if (!st.views.some((v) => v.userId === this.db.me.id)) {
      st.views.unshift({
        userId: this.db.me.id,
        displayName: this.db.me.displayName,
        avatarColor: this.db.me.avatarColor,
        viewedAt: new Date().toISOString(),
      });
    }
    this.persist();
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
    this.db.statuses.forEach((s) => {
      if (s.userId === userId) s.muted = !s.muted;
    });
    this.persist();
  }

  deleteStatus(statusId: string): void {
    this.db.statuses = this.db.statuses.filter((s) => s.id !== statusId);
    this.persist();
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

    // Optional live Cloudflare Worker endpoint if configured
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
          this.db.privacy.readReceipts = p.payload.readReceipts;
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
    }
  }

  unblockUser(userId: string): void {
    this.db.blockedUserIds = this.db.blockedUserIds.filter((id) => id !== userId);
    this.persist();
  }

  submitUserReport(params: {
    targetUserId: string;
    reason: string;
    excerpt: string;
    conversationId?: string;
  }): ReportRecord {
    const target = this.db.profiles.find((p) => p.id === params.targetUserId);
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
          timestamp: new Date().toISOString(),
        },
      ],
      consentRecordedAt: new Date().toISOString(),
      status: 'open',
      priority: 'high',
      createdAt: new Date().toISOString(),
    };
    this.db.reports.unshift(report);
    this.persist();
    return report;
  }

  exportMyDataJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile: this.db.me,
        privacy: this.db.privacy,
        devices: this.db.devices.map((d) => ({ name: d.name, platform: d.platform, fingerprint: d.fingerprint })),
        conversationsCount: this.db.conversations.length,
        note: 'Message ciphertext resides on device; plaintext export reflects local client state only.',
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

  // ===== Admin Operations (Strict E2EE separation + mandatory Audit Log) =====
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

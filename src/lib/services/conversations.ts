import { FEATURE_FLAGS } from '@/src/lib/flags';
import type { Conversation } from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export function createConversationsService(ctx: StoreContext) {
  return {
    getConversations(
      filter: 'all' | 'unread' | 'archived' = 'all',
      search = ''
    ): Conversation[] {
      const db = ctx.getDb();
      const q = search.trim().toLowerCase();
      return [...db.conversations]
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
    },

    getConversation(id: string): Conversation | undefined {
      return ctx.getDb().conversations.find((c) => c.id === id);
    },

    startOrOpenDirectChat(peerId: string): Conversation {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const existing = db.conversations.find(
        (c) => c.type === 'direct' && c.peerUserId === peerId
      );
      if (existing) {
        existing.archived = false;
        ctx.persist();
        return existing;
      }
      const peer = db.profiles.find((p) => p.id === peerId);
      if (!peer) throw new Error('User not found');
      const created: Conversation = {
        id: `conv-${peer.id}`,
        type: 'direct',
        title: peer.displayName,
        avatarColor: peer.avatarColor,
        peerUserId: peer.id,
        members: [
          { userId: db.me.id, role: 'member', joinedAt: new Date().toISOString() },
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
      db.conversations.unshift(created);
      ctx.persist();

      if (configured && client) {
        void client
          .from('conversations')
          .insert({
            id: created.id,
            type: 'direct',
            title: created.title,
            avatar_color: created.avatarColor,
            created_by: db.me.id,
          })
          .then(() =>
            client.from('conversation_members').insert(
              created.members.map((m) => ({
                conversation_id: created.id,
                user_id: m.userId,
                role: m.role,
              }))
            )
          );
      }

      return created;
    },

    markConversationRead(conversationId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (conv && conv.unreadCount > 0) {
        conv.unreadCount = 0;
        ctx.persist();
      }
      if (!db.privacy.readReceipts) return;

      if (configured && client) {
        const unreadMsgs = db.messages.filter(
          (m) =>
            m.conversationId === conversationId &&
            m.senderId !== db.me.id &&
            m.deliveryState !== 'read'
        );
        if (unreadMsgs.length > 0) {
          const readAt = new Date().toISOString();
          void client.from('message_receipts').upsert(
            unreadMsgs.map((m) => ({
              message_id: m.id,
              user_id: db.me.id,
              read_at: readAt,
            }))
          );
        }
      }
    },

    markConversationUnread(conversationId: string): void {
      const db = ctx.getDb();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      conv.unreadCount = Math.max(1, conv.unreadCount);
      ctx.persist();
    },

    muteConversation(conversationId: string, durationHours: number | null): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      conv.mutedUntil =
        durationHours === null
          ? null
          : durationHours < 0
          ? '2099-12-31T23:59:59.000Z'
          : new Date(Date.now() + durationHours * 3_600_000).toISOString();
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .update({ muted_until: conv.mutedUntil })
          .eq('conversation_id', conversationId)
          .eq('user_id', db.me.id);
      }
    },

    togglePinConversation(conversationId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      conv.pinned = !conv.pinned;
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .update({ pinned: conv.pinned })
          .eq('conversation_id', conversationId)
          .eq('user_id', db.me.id);
      }
    },

    toggleArchiveConversation(conversationId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      conv.archived = !conv.archived;
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .update({ archived: conv.archived })
          .eq('conversation_id', conversationId)
          .eq('user_id', db.me.id);
      }
    },
  };
}

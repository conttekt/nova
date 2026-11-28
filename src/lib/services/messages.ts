import { e2eeCipher, encodeEnvelopeToByteaHex } from '@/src/lib/crypto/e2ee';
import { deleteMediaBlob } from '@/src/lib/storage/mediaStore';
import type { Message, MessageKind } from '@/src/types/nova';
import { canPerformGroupAction } from './groups';
import type { StoreContext } from './storeContext';

export function createMessagesService(ctx: StoreContext) {
  const getMessages = (conversationId: string): Message[] =>
    ctx
      .getDb()
      .messages.filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return {
    getMessages,

    searchMessagesInConversation(conversationId: string, query: string): Message[] {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return getMessages(conversationId).filter(
        (m) => !m.deletedForAllAt && m.text.toLowerCase().includes(q)
      );
    },

    toggleStarMessage(messageId: string): boolean {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const msg = db.messages.find((m) => m.id === messageId);
      if (!msg) return false;
      msg.isStarred = !msg.isStarred;
      ctx.persist();
      if (configured && client) {
        if (msg.isStarred) {
          void client.from('starred_messages').upsert({
            user_id: db.me.id,
            message_id: messageId,
          });
        } else {
          void client
            .from('starred_messages')
            .delete()
            .eq('user_id', db.me.id)
            .eq('message_id', messageId);
        }
      }
      return msg.isStarred;
    },

    pinMessageInConversation(conversationId: string, messageId: string | null): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      conv.pinnedMessageId = messageId;
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversations')
          .update({ pinned_message_id: messageId })
          .eq('id', conversationId);
      }
    },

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
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === params.conversationId);
      if (!conv) throw new Error('Conversation not found');
      if (conv.type === 'group' && !canPerformGroupAction(conv, db.me.id, 'send_message')) {
        throw new Error('Only group admins can send messages in this group');
      }

      const recipients = conv.members.map((m) => m.userId);
      const envelope = await e2eeCipher.encrypt(params.text, recipients);
      const decryptedText = await e2eeCipher.decrypt(envelope);

      const replyTarget = params.replyToId
        ? db.messages.find((m) => m.id === params.replyToId)
        : undefined;

      const msg: Message = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conversationId: params.conversationId,
        senderId: db.me.id,
        senderName: db.me.displayName,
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

      db.messages.push(msg);
      conv.lastMessageText =
        msg.kind === 'voice'
          ? `Voice note (${msg.durationSec ?? 8}s)`
          : msg.kind === 'location'
          ? `📍 ${msg.location?.label ?? 'Shared location'}`
          : msg.kind === 'contact'
          ? `👤 ${msg.contactCard?.displayName ?? 'Contact'}`
          : msg.text;
      conv.lastMessageAt = msg.createdAt;
      conv.lastMessageSenderId = db.me.id;
      conv.lastMessageState = msg.deliveryState;
      ctx.persist();

      if (!params.simulateFail && configured && client) {
        const { error } = await client.from('messages').insert({
          id: msg.id,
          conversation_id: msg.conversationId,
          sender_id: db.me.id,
          kind: msg.kind,
          ciphertext: encodeEnvelopeToByteaHex(envelope),
          reply_to: msg.replyToId ?? null,
          forwarded: Boolean(msg.forwarded),
          created_at: msg.createdAt,
        });
        if (error) {
          msg.deliveryState = 'failed';
          conv.lastMessageState = 'failed';
          ctx.persist();
          return msg;
        }
        msg.deliveryState = 'sent';
        conv.lastMessageState = 'sent';
        ctx.persist();
        return msg;
      }

      if (!params.simulateFail) {
        ctx.progressDeliveryStates(msg.id, conv.id);
      }
      return msg;
    },

    toggleReaction(messageId: string, emoji: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const msg = db.messages.find((m) => m.id === messageId);
      if (!msg) return;
      const existingIdx = msg.reactions.findIndex(
        (r) => r.userId === db.me.id && r.emoji === emoji
      );
      if (existingIdx >= 0) {
        msg.reactions.splice(existingIdx, 1);
        if (configured && client) {
          void client
            .from('message_reactions')
            .delete()
            .eq('message_id', messageId)
            .eq('user_id', db.me.id);
        }
      } else {
        msg.reactions = msg.reactions.filter((r) => r.userId !== db.me.id);
        msg.reactions.push({
          userId: db.me.id,
          userName: db.me.displayName,
          emoji,
        });
        if (configured && client) {
          void client.from('message_reactions').upsert({
            message_id: messageId,
            user_id: db.me.id,
            reaction: emoji,
          });
        }
      }
      ctx.persist();
    },

    editMessage(messageId: string, nextText: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const msg = db.messages.find((m) => m.id === messageId);
      if (!msg || msg.senderId !== db.me.id) return;
      msg.text = nextText;
      msg.editedAt = new Date().toISOString();
      const conv = db.conversations.find((c) => c.id === msg.conversationId);
      if (conv) conv.lastMessageText = nextText;
      ctx.persist();

      if (configured && client && conv) {
        void e2eeCipher
          .encrypt(
            nextText,
            conv.members.map((m) => m.userId)
          )
          .then((env) =>
            client
              .from('messages')
              .update({
                ciphertext: encodeEnvelopeToByteaHex(env),
                edited_at: msg.editedAt,
              })
              .eq('id', messageId)
          );
      }
    },

    deleteMessage(messageId: string, forEveryone: boolean): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const msg = db.messages.find((m) => m.id === messageId);
      if (!msg) return;
      if (forEveryone && msg.senderId === db.me.id) {
        msg.deletedForAllAt = new Date().toISOString();
        msg.text = 'This message was deleted';
        if (msg.mediaId) {
          void deleteMediaBlob(msg.mediaId);
        }
        if (configured && client) {
          void client
            .from('messages')
            .update({ deleted_for_all_at: msg.deletedForAllAt })
            .eq('id', messageId);
        }
      } else {
        db.messages = db.messages.filter((m) => m.id !== messageId);
      }
      ctx.persist();
    },
  };
}

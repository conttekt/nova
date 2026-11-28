import {
  demoMediaKeyStore,
  e2eeCipher,
  encodeEnvelopeToByteaHex,
  encryptMediaBytes,
} from '@/src/lib/crypto/e2ee';
import {
  formatBytes,
  validateMediaFileWithBytes,
  type MediaCategory,
} from '@/src/lib/media/mediaUtils';
import { makeIndexedDbMediaRef, saveMediaBlob } from '@/src/lib/storage/mediaStore';
import type { DemoMediaKeyPayload, Message, MessageKind } from '@/src/types/nova';
import { canPerformGroupAction } from './groups';
import type { PendingEncryptedMedia, StoreContext } from './storeContext';

function formatMediaErrorCode(code: string): string {
  switch (code) {
    case 'empty_file':
      return 'Selected file is empty (0 bytes).';
    case 'blocked_executable':
      return 'Executable files and scripts are blocked for security.';
    case 'unsupported_type':
      return 'Unsupported file type. SVG and unknown binary formats are not allowed.';
    case 'mime_magic_mismatch':
      return 'File contents do not match its file extension or MIME type.';
    case 'file_too_large':
      return 'File exceeds the maximum allowed size limit.';
    case 'admins_only':
      return 'Only group admins can send messages in this conversation.';
    case 'signed_upload_url_failed':
      return 'Could not create encrypted upload URL on storage server.';
    default:
      return code.replace(/_/g, ' ');
  }
}

export function createMediaService(
  ctx: StoreContext,
  deps: {
    updateMyProfile: (patch: { avatarUrl?: string }) => void;
    updateGroupInfo: (groupId: string, patch: { avatarUrl?: string }) => void;
  }
) {
  const uploadCiphertextAndInsertMessage = async (
    msg: Message,
    cached: PendingEncryptedMedia
  ): Promise<{ ok: boolean; errorCode?: string }> => {
    const db = ctx.getDb();
    const { configured, client } = ctx.getSupabaseClient();
    const conv = db.conversations.find((c) => c.id === msg.conversationId);

    if (!configured || !client) {
      msg.uploadProgress = undefined;
      ctx.progressDeliveryStates(msg.id, msg.conversationId);
      return { ok: true };
    }

    const { data: signed, error: signedErr } = await client.storage
      .from('attachments')
      .createSignedUploadUrl(cached.storagePath);

    if (signedErr || !signed?.token) {
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      if (conv) conv.lastMessageState = 'failed';
      ctx.persist();
      return { ok: false, errorCode: signedErr?.message || 'signed_upload_url_failed' };
    }

    const cipherCopy = new Uint8Array(cached.ciphertext.byteLength);
    cipherCopy.set(cached.ciphertext);
    const { error: uploadErr } = await client.storage
      .from('attachments')
      .uploadToSignedUrl(cached.storagePath, signed.token, new Blob([cipherCopy]));

    if (uploadErr) {
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      if (conv) conv.lastMessageState = 'failed';
      ctx.persist();
      return { ok: false, errorCode: uploadErr.message };
    }

    if (!msg.envelope) {
      await client.storage.from('attachments').remove([cached.storagePath]);
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      if (conv) conv.lastMessageState = 'failed';
      ctx.persist();
      return { ok: false, errorCode: 'missing_envelope' };
    }

    const { error: msgErr } = await client.from('messages').insert({
      id: msg.id,
      conversation_id: msg.conversationId,
      sender_id: db.me.id,
      kind: msg.kind,
      ciphertext: encodeEnvelopeToByteaHex(msg.envelope),
      reply_to: msg.replyToId ?? null,
      forwarded: Boolean(msg.forwarded),
      created_at: msg.createdAt,
    });

    if (msgErr) {
      // Roll back orphaned storage object when message DB insert fails
      await client.storage.from('attachments').remove([cached.storagePath]);
      msg.deliveryState = 'failed';
      msg.uploadProgress = undefined;
      if (conv) conv.lastMessageState = 'failed';
      ctx.persist();
      return { ok: false, errorCode: msgErr.message };
    }

    await client.from('attachments').insert({
      message_id: msg.id,
      uploader_id: db.me.id,
      bucket: 'attachments',
      storage_path: cached.storagePath,
      size_bytes: cached.sizeBytes,
      mime_type: cached.mimeType,
      encrypted_sha256: cached.sha256,
      duration_sec: cached.durationSec ?? null,
    });

    ctx.pendingEncryptedMedia.delete(msg.id);
    msg.uploadProgress = undefined;
    msg.deliveryState = 'sent';
    if (conv) conv.lastMessageState = 'sent';
    ctx.persist();
    return { ok: true };
  };

  return {
    hasCachedCiphertext(messageId: string): boolean {
      return ctx.pendingEncryptedMedia.has(messageId);
    },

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
    }): Promise<{ ok: boolean; message?: Message; errorCode?: string; errorMessage?: string }> {
      const db = ctx.getDb();
      const validation = await validateMediaFileWithBytes(
        new Blob([params.file], { type: params.mimeType }),
        params.category,
        params.fileName
      );
      if (!validation.ok) {
        const errorCode = validation.errorCode || 'invalid_file';
        return { ok: false, errorCode, errorMessage: formatMediaErrorCode(errorCode) };
      }

      const conv = db.conversations.find((c) => c.id === params.conversationId);
      if (!conv) return { ok: false, errorCode: 'conversation_not_found', errorMessage: 'Conversation not found.' };
      if (conv.type === 'group' && !canPerformGroupAction(conv, db.me.id, 'send_message')) {
        return { ok: false, errorCode: 'admins_only', errorMessage: formatMediaErrorCode('admins_only') };
      }

      const safeName = validation.sanitizedName;
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const mediaId = `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const plainBytes = new Uint8Array(await params.file.arrayBuffer());
      const encMedia = await encryptMediaBytes(plainBytes);
      const localUrl = await saveMediaBlob(mediaId, params.file, safeName);

      const recipients = conv.members.map((m) => m.userId);
      const captionText = params.caption?.trim() || safeName;
      const baseEnvelope = await e2eeCipher.encrypt(captionText, recipients);
      const storagePath = `${db.me.id}/${params.conversationId}/${mediaId}.enc`;

      const demoMediaKey: DemoMediaKeyPayload = {
        keyB64: encMedia.keyB64,
        ivB64: encMedia.ivB64,
        mimeType: params.mimeType || 'application/octet-stream',
        sha256: encMedia.sha256,
        originalName: safeName,
        sizeBytes: params.file.size,
        bucket: 'attachments',
        storagePath,
      };
      demoMediaKeyStore.set(msgId, demoMediaKey);

      const cachedMedia: PendingEncryptedMedia = {
        ciphertext: encMedia.ciphertext,
        storagePath,
        sha256: encMedia.sha256,
        sizeBytes: params.file.size,
        mimeType: params.mimeType || 'application/octet-stream',
        durationSec: params.durationSec,
      };
      ctx.pendingEncryptedMedia.set(msgId, cachedMedia);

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
        senderId: db.me.id,
        senderName: db.me.displayName,
        kind: msgKind,
        text: captionText,
        envelope: baseEnvelope,
        demoMediaKey,
        mediaId,
        mediaUrl: localUrl,
        thumbnailUrl: params.thumbnailUrl,
        mediaMime: params.mimeType,
        mediaName: safeName,
        mediaSize: formatBytes(params.file.size),
        mediaBytes: params.file.size,
        durationSec: params.durationSec,
        uploadProgress: 15,
        deliveryState: 'sending',
        reactions: [],
        createdAt: new Date().toISOString(),
      };

      db.messages.push(msg);
      conv.lastMessageText =
        msgKind === 'voice'
          ? `Voice note (${params.durationSec ?? 8}s)`
          : safeName;
      conv.lastMessageAt = msg.createdAt;
      conv.lastMessageSenderId = db.me.id;
      conv.lastMessageState = 'sending';
      ctx.persist();

      const steps = [40, 75, 100];
      for (const pct of steps) {
        if (ctx.uploadAborts.has(msgId)) {
          ctx.uploadAborts.delete(msgId);
          msg.uploadCancelled = true;
          msg.deliveryState = 'failed';
          msg.uploadProgress = undefined;
          conv.lastMessageState = 'failed';
          ctx.persist();
          return { ok: false, message: msg, errorCode: 'upload_cancelled' };
        }
        await new Promise((r) => setTimeout(r, 90));
        msg.uploadProgress = pct;
        ctx.persist();
      }

      if (params.simulateFail) {
        msg.deliveryState = 'failed';
        msg.uploadProgress = undefined;
        conv.lastMessageState = 'failed';
        ctx.persist();
        return { ok: false, message: msg, errorCode: 'upload_failed' };
      }

      const uploadRes = await uploadCiphertextAndInsertMessage(msg, cachedMedia);
      if (!uploadRes.ok) {
        const code = uploadRes.errorCode || 'upload_failed';
        return {
          ok: false,
          message: msg,
          errorCode: code,
          errorMessage: formatMediaErrorCode(code),
        };
      }
      return { ok: true, message: msg };
    },

    cancelMediaUpload(messageId: string): void {
      ctx.uploadAborts.add(messageId);
      const msg = ctx.getDb().messages.find((m) => m.id === messageId);
      if (msg) {
        msg.uploadCancelled = true;
        msg.deliveryState = 'failed';
        msg.uploadProgress = undefined;
        ctx.persist();
      }
    },

    async retryFailedMessage(messageId: string): Promise<void> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const msg = db.messages.find((m) => m.id === messageId);
      if (!msg) return;
      msg.uploadCancelled = false;
      msg.deliveryState = 'sending';
      ctx.persist();

      const cachedMedia = ctx.pendingEncryptedMedia.get(messageId);
      if (cachedMedia) {
        // Reuse cached ciphertext without re-encrypting
        await uploadCiphertextAndInsertMessage(msg, cachedMedia);
        return;
      }

      if (configured && client && msg.envelope) {
        const { error } = await client.from('messages').insert({
          id: msg.id,
          conversation_id: msg.conversationId,
          sender_id: db.me.id,
          kind: msg.kind,
          ciphertext: encodeEnvelopeToByteaHex(msg.envelope),
          reply_to: msg.replyToId ?? null,
          forwarded: Boolean(msg.forwarded),
          created_at: msg.createdAt,
        });
        msg.deliveryState = error ? 'failed' : 'sent';
        ctx.persist();
        return;
      }

      ctx.progressDeliveryStates(msg.id, msg.conversationId);
    },

    async uploadEncryptedAvatar(
      file: File,
      target: 'me' | { groupId: string }
    ): Promise<{ ok: boolean; url?: string; error?: string }> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const validation = await validateMediaFileWithBytes(file, 'avatar');
      if (!validation.ok) {
        return { ok: false, error: validation.errorCode || 'invalid_avatar' };
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const enc = await encryptMediaBytes(bytes);
      const mediaId = `avatar-${Date.now()}`;
      await saveMediaBlob(mediaId, file, validation.sanitizedName);
      let finalUrl = makeIndexedDbMediaRef(mediaId);

      if (configured && client) {
        const storagePath = `${db.me.id}/${mediaId}.enc`;
        const { data: signed, error: signedErr } = await client.storage
          .from('avatars')
          .createSignedUploadUrl(storagePath);
        if (signedErr || !signed?.token) {
          return { ok: false, error: signedErr?.message || 'signed_upload_url_failed' };
        }
        const cipherCopy = new Uint8Array(enc.ciphertext.byteLength);
        cipherCopy.set(enc.ciphertext);
        const { error: uploadErr } = await client.storage
          .from('avatars')
          .uploadToSignedUrl(storagePath, signed.token, new Blob([cipherCopy]));
        if (uploadErr) {
          return { ok: false, error: uploadErr.message };
        }
        finalUrl = storagePath;
      }

      if (target === 'me') {
        deps.updateMyProfile({ avatarUrl: finalUrl });
      } else {
        deps.updateGroupInfo(target.groupId, { avatarUrl: finalUrl });
      }
      return { ok: true, url: finalUrl };
    },

    removeMyAvatar(): void {
      deps.updateMyProfile({ avatarUrl: undefined });
    },

    removeGroupAvatar(groupId: string): void {
      deps.updateGroupInfo(groupId, { avatarUrl: undefined });
    },
  };
}

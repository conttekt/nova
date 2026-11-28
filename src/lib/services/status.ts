import { encryptMediaBytes } from '@/src/lib/crypto/e2ee';
import { validateMediaFileWithBytes } from '@/src/lib/media/mediaUtils';
import { makeIndexedDbMediaRef, saveMediaBlob } from '@/src/lib/storage/mediaStore';
import type { StatusItem, StatusKind } from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export function createStatusService(ctx: StoreContext) {
  const createStatus = (params: {
    kind: StatusKind;
    text?: string;
    caption?: string;
    bgColor?: string;
    mediaUrl?: string;
    audience: 'contacts' | 'selected' | 'hidden_from';
    id?: string;
  }): StatusItem => {
    const db = ctx.getDb();
    const { configured, client } = ctx.getSupabaseClient();
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const item: StatusItem = {
      id: params.id ?? `st-${Date.now()}`,
      userId: db.me.id,
      userName: db.me.displayName,
      userAvatarColor: db.me.avatarColor,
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
    db.statuses.unshift(item);
    ctx.persist();

    if (configured && client) {
      void client.from('statuses').insert({
        id: item.id,
        user_id: db.me.id,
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
  };

  return {
    getActiveStatuses(referenceNow = Date.now()): StatusItem[] {
      return ctx
        .getDb()
        .statuses.filter((s) => new Date(s.expiresAt).getTime() > referenceNow);
    },

    async createStatusWithMedia(params: {
      kind: StatusKind;
      text?: string;
      caption?: string;
      bgColor?: string;
      mediaUrl?: string;
      file?: File;
      audience: 'contacts' | 'selected' | 'hidden_from';
    }): Promise<{ ok: boolean; item?: StatusItem; errorCode?: string }> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      let mediaUrl = params.mediaUrl;
      const statusId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `st-${Date.now()}`;

      if (params.file && (params.kind === 'photo' || params.kind === 'video')) {
        const cat = params.kind === 'photo' ? 'image' : 'video';
        const val = await validateMediaFileWithBytes(params.file, cat);
        if (!val.ok) {
          return { ok: false, errorCode: val.errorCode || 'invalid_file' };
        }
        const bytes = new Uint8Array(await params.file.arrayBuffer());
        const enc = await encryptMediaBytes(bytes);
        const stMediaId = `stmed-${Date.now()}`;
        await saveMediaBlob(stMediaId, params.file, val.sanitizedName);
        mediaUrl = makeIndexedDbMediaRef(stMediaId);
        if (configured && client) {
          const storagePath = `${db.me.id}/${statusId}`;
          const { data: signed, error: signedErr } = await client.storage
            .from('status-media')
            .createSignedUploadUrl(storagePath);
          if (signedErr || !signed?.token) {
            return { ok: false, errorCode: signedErr?.message || 'signed_upload_url_failed' };
          }
          const cipherCopy = new Uint8Array(enc.ciphertext.byteLength);
          cipherCopy.set(enc.ciphertext);
          const { error: uploadErr } = await client.storage
            .from('status-media')
            .uploadToSignedUrl(storagePath, signed.token, new Blob([cipherCopy]));
          if (uploadErr) {
            return { ok: false, errorCode: uploadErr.message };
          }
          mediaUrl = storagePath;
        }
      }

      const item = createStatus({
        id: statusId,
        kind: params.kind,
        text: params.text,
        caption: params.caption,
        bgColor: params.bgColor,
        mediaUrl,
        audience: params.audience,
      });
      return { ok: true, item };
    },

    createStatus,

    markStatusViewed(statusId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const st = db.statuses.find((s) => s.id === statusId);
      if (!st) return;
      st.viewedByMe = true;
      const viewedAt = new Date().toISOString();
      if (!st.views.some((v) => v.userId === db.me.id)) {
        st.views.unshift({
          userId: db.me.id,
          displayName: db.me.displayName,
          avatarColor: db.me.avatarColor,
          viewedAt,
        });
      }
      ctx.persist();
      if (configured && client) {
        void client.from('status_views').upsert({
          status_id: statusId,
          viewer_id: db.me.id,
          viewed_at: viewedAt,
        });
      }
    },

    reactToStatus(statusId: string, reaction: string): void {
      const db = ctx.getDb();
      const st = db.statuses.find((s) => s.id === statusId);
      if (!st) return;
      const existing = st.views.find((v) => v.userId === db.me.id);
      if (existing) {
        existing.reaction = reaction;
      } else {
        st.views.unshift({
          userId: db.me.id,
          displayName: db.me.displayName,
          avatarColor: db.me.avatarColor,
          viewedAt: new Date().toISOString(),
          reaction,
        });
      }
      ctx.persist();
    },

    toggleMuteStatusUser(userId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      let mutedNow = false;
      db.statuses.forEach((s) => {
        if (s.userId === userId) {
          s.muted = !s.muted;
          mutedNow = Boolean(s.muted);
        }
      });
      ctx.persist();
      if (configured && client) {
        if (mutedNow) {
          void client.from('status_mutes').upsert({
            user_id: db.me.id,
            muted_user_id: userId,
          });
        } else {
          void client
            .from('status_mutes')
            .delete()
            .eq('user_id', db.me.id)
            .eq('muted_user_id', userId);
        }
      }
    },

    deleteStatus(statusId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      db.statuses = db.statuses.filter((s) => s.id !== statusId);
      ctx.persist();
      if (configured && client) {
        void client.from('statuses').delete().eq('id', statusId);
      }
    },
  };
}

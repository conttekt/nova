import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { NovaDatabase } from './mockDb';
import type { MessageKind, ReportRecord, ReportStatus, StatusKind } from '@/src/types/nova';

export const DB_STORAGE_KEY = 'nova_chat_db_v1';

export interface SupabaseProfileRow {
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

export interface SupabasePublicProfileRow {
  id: string;
  username: string;
  display_name: string;
  avatar_path?: string | null;
}

export interface SupabasePrivacyRow {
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

export interface SupabaseConversationRow {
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

export interface SupabaseConversationMemberRow {
  conversation_id: string;
  user_id: string;
  role?: string | null;
  pinned?: boolean | null;
  archived?: boolean | null;
  muted_until?: string | null;
  joined_at?: string | null;
}

export interface SupabaseMessageRow {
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

export interface SupabaseReceiptRow {
  message_id: string;
  user_id: string;
  delivered_at?: string | null;
  read_at?: string | null;
}

export interface SupabaseStatusRow {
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

export interface SupabaseReportRow {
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

export interface PendingEncryptedMedia {
  ciphertext: Uint8Array;
  storagePath: string;
  sha256: string;
  sizeBytes: number;
  mimeType: string;
  durationSec?: number;
}

export interface StoreContext {
  getDb(): NovaDatabase;
  setDb(next: NovaDatabase): void;
  persist(): void;
  pushSystemMessage(conversationId: string, text: string): void;
  progressDeliveryStates(messageId: string, convId: string): void;
  getSupabaseClient(): { configured: boolean; client: SupabaseClient | null };
  getRawSupabaseClient(): { configured: boolean; client: SupabaseClient | null };
  activeChannels: Map<string, RealtimeChannel>;
  uploadAborts: Set<string>;
  pendingEncryptedMedia: Map<string, PendingEncryptedMedia>;
  lookupTimestamps: number[];
  lookupDailyState: { date: string; count: number };
  isHydrated(): boolean;
  setHydrated(val: boolean): void;
}

export type LanguageCode = 'en' | 'ur';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentTheme = 'green' | 'blue';
export type ChatWallpaper = 'default' | 'subtle' | 'solid' | 'mint';
export type ChatFontSize = 'sm' | 'md' | 'lg';

export type UserAccountStatus = 'active' | 'flagged' | 'suspended' | 'banned' | 'deleted';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  phone?: string;
  email?: string;
  avatarColor: string;
  avatarUrl?: string;
  about: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  language: LanguageCode;
  theme: ThemeMode;
  status: UserAccountStatus;
  online: boolean;
  lastSeen: string;
  publicKeyFingerprint: string;
  createdAt: string;
  trustScore?: number;
  riskFlags?: number;
}

export interface PrivacySettings {
  lastSeen: 'everyone' | 'contacts' | 'nobody';
  online: 'everyone' | 'same_as_last_seen';
  photo: 'everyone' | 'contacts' | 'nobody';
  about: 'everyone' | 'contacts' | 'nobody';
  statusAudience: 'contacts' | 'selected' | 'hidden_from';
  readReceipts: boolean;
  discoverableByPhone: boolean;
  discoverableByUsername: boolean;
  lockScreenPreview: boolean;
}

export interface DeviceSession {
  id: string;
  name: string;
  platform: string;
  location: string;
  isCurrent: boolean;
  isPrimary: boolean;
  fingerprint: string;
  lastActive: string;
  suspicious?: boolean;
}

export type MessageKind =
  | 'text'
  | 'image'
  | 'video'
  | 'document'
  | 'voice'
  | 'audio'
  | 'poll'
  | 'location'
  | 'contact'
  | 'system';
export type MessageDeliveryState = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface MessageReaction {
  userId: string;
  userName: string;
  emoji: string;
}

/**
 * Demo-mode media encryption metadata kept separate from E2EE message envelopes.
 *
 * TODO (Phase 4 — E2EE Media Key Transport):
 * When `FEATURE_FLAGS.ENABLE_REAL_E2EE` is enabled with `libsignal`, media AES-GCM keys
 * MUST be serialized inside each recipient device's Signal Double Ratchet / Sender Key
 * `EncryptedEnvelope` ciphertext rather than stored on `Message.demoMediaKey` or plaintext metadata.
 */
export interface DemoMediaKeyPayload {
  keyB64: string;
  ivB64: string;
  mimeType: string;
  sha256: string;
  originalName: string;
  sizeBytes: number;
  bucket?: 'attachments' | 'avatars' | 'status-media';
  storagePath?: string;
}

/** @deprecated Use DemoMediaKeyPayload — kept for backwards compatibility with existing imports. */
export type EncryptedMediaKeyPayload = DemoMediaKeyPayload;

export interface EncryptedEnvelope {
  cipherVersion: 'placeholder-v1' | 'libsignal-pqxdh-v1';
  ciphertext: string;
  recipients: string[];
  senderDeviceId: string;
  isPlaceholder: boolean;
}

export interface AttachmentMetadata {
  id: string;
  messageId: string;
  uploaderId: string;
  bucket: 'attachments' | 'avatars' | 'status-media';
  storagePath: string;
  thumbnailPath?: string;
  sizeBytes: number;
  mimeType: string;
  encryptedSha256: string;
  width?: number;
  height?: number;
  durationSec?: number;
  createdAt: string;
}

export interface GroupInviteRecord {
  id: string;
  conversationId: string;
  code: string;
  createdBy: string;
  expiresAt?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  kind: MessageKind;
  /** Decrypted client-side display text (in real Supabase mode decrypted via E2EECipher) */
  text: string;
  envelope?: EncryptedEnvelope;
  /**
   * Demo-mode media key storage (NOT end-to-end encrypted).
   * TODO: Remove once libsignal envelopes carry encrypted media keys per recipient device.
   */
  demoMediaKey?: DemoMediaKeyPayload;
  mediaId?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  mediaMime?: string;
  mediaName?: string;
  mediaSize?: string;
  mediaBytes?: number;
  durationSec?: number;
  uploadProgress?: number;
  uploadCancelled?: boolean;
  location?: { lat: number; lng: number; label: string };
  contactCard?: { userId?: string; displayName: string; username?: string; phone?: string };
  poll?: {
    question: string;
    options: Array<{ id: string; text: string; voterIds: string[] }>;
    allowMultiple?: boolean;
  };
  mentions?: string[];
  replyToId?: string;
  replyPreview?: { senderName: string; text: string };
  forwarded?: boolean;
  editedAt?: string;
  deletedForAllAt?: string;
  deliveryState: MessageDeliveryState;
  deliveredAt?: string;
  readAt?: string;
  reactions: MessageReaction[];
  createdAt: string;
  isStarred?: boolean;
}

export type GroupRole = 'owner' | 'admin' | 'member';

export interface ConversationMember {
  userId: string;
  role: GroupRole;
  joinedAt: string;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  title: string;
  description?: string;
  avatarColor: string;
  avatarUrl?: string;
  peerUserId?: string;
  members: ConversationMember[];
  inviteCode?: string;
  onlyAdminsCanSend?: boolean;
  onlyAdminsCanEditInfo?: boolean;
  onlyAdminsCanAdd?: boolean;
  pinnedMessageId?: string | null;
  pinned: boolean;
  archived: boolean;
  isFavourite?: boolean;
  disappearingSeconds?: number | null;
  mutedUntil?: string | null;
  unreadCount: number;
  lastMessageText: string;
  lastMessageAt: string;
  lastMessageSenderId?: string;
  lastMessageState?: MessageDeliveryState;
  typingUserIds?: string[];
}

export type StatusKind = 'text' | 'photo' | 'video';

export interface StatusViewerEntry {
  userId: string;
  displayName: string;
  avatarColor: string;
  viewedAt: string;
  reaction?: string;
  replyText?: string;
}

export interface StatusItem {
  id: string;
  userId: string;
  userName: string;
  userAvatarColor: string;
  userRoleBadge?: string;
  kind: StatusKind;
  text?: string;
  caption?: string;
  mediaUrl?: string;
  bgColor?: string;
  audience: 'contacts' | 'selected' | 'hidden_from';
  createdAt: string;
  expiresAt: string;
  viewedByMe: boolean;
  muted?: boolean;
  views: StatusViewerEntry[];
}

export type CallKind = 'voice' | 'video';
export type CallState = 'ringing' | 'connecting' | 'active' | 'reconnecting' | 'ended' | 'missed' | 'declined' | 'failed';

export interface CallParticipant {
  userId: string;
  displayName: string;
  avatarColor: string;
  muted: boolean;
  cameraOn: boolean;
  speaking: boolean;
}

export interface CallRecord {
  id: string;
  conversationId: string;
  peerName: string;
  peerUserId?: string;
  avatarColor: string;
  kind: CallKind;
  direction: 'incoming' | 'outgoing';
  isGroup: boolean;
  state: CallState;
  startedAt: string;
  durationSec: number;
  participants: CallParticipant[];
}

export interface AiSettings {
  assistantEnabled: boolean;
  smartRepliesEnabled: boolean;
  translationEnabled: boolean;
  saveAiHistory: boolean;
}

export interface AiActionProposal {
  id: string;
  actionType: 'send_message' | 'translate_and_send' | 'update_privacy' | 'delete_draft';
  title: string;
  summary: string;
  targetLabel: string;
  payload: Record<string, string | boolean>;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  aiGenerated?: boolean;
  isDemoFallback?: boolean;
  errorDetail?: string;
  suggestions?: string[];
  selectedContextCount?: number;
  proposal?: AiActionProposal;
  state?: 'generating' | 'complete' | 'stopped' | 'unavailable' | 'error';
  createdAt: string;
}

export type AdminRole = 'super_admin' | 'moderator' | 'support' | 'analyst';

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  mfaEnrolled: boolean;
  active: boolean;
}

export type ReportStatus = 'open' | 'in_review' | 'resolved' | 'dismissed' | 'escalated';

export interface ReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string;
  targetUserName: string;
  targetHandle: string;
  targetConversationId?: string;
  reason: string;
  /** ONLY user-submitted evidence with explicit consent — never E2EE server plaintext */
  userSubmittedEvidence: Array<{
    senderLabel: string;
    excerpt: string;
    timestamp: string;
  }>;
  consentRecordedAt: string;
  status: ReportStatus;
  priority: 'low' | 'medium' | 'high' | 'critical';
  assignedTo?: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
}

export interface RiskSignalRecord {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  signal: string;
  score: number;
  metadataSummary: string;
  reviewed: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  adminId: string;
  adminName: string;
  adminRole: AdminRole;
  action: string;
  targetType: 'user' | 'report' | 'group' | 'ai' | 'system' | 'role';
  targetId: string;
  result: 'success' | 'denied';
  details: string;
  ip: string;
  createdAt: string;
}

export interface SystemSettingsState {
  maintenanceMode: boolean;
  rateLimitOtpPerHour: number;
  rateLimitMessagesPerMin: number;
  maxGroupParticipants: number;
  maxGroupCallParticipants: number;
  aiGlobalEnabled: boolean;
  aiDailySpendCapUsd: number;
  contactHashRetentionDays: number;
}

export interface NotificationSettings {
  messageNotifications: boolean;
  groupNotifications: boolean;
  callRingtone: string;
  vibrate: boolean;
  inAppSounds: boolean;
  hidePreviewOnLockScreen: boolean;
}

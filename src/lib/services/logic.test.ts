import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import enJson from '@/src/i18n/en.json';
import urJson from '@/src/i18n/ur.json';
import { demoMediaKeyStore } from '@/src/lib/crypto/e2ee';
import { normalizeBaseUrl } from '@/src/lib/flags';
import {
  createSilentWavBytes,
  detectMagicSignature,
  extensionForAudioMime,
  MEDIA_LIMITS,
  normalizeE164Phone,
  sanitizeFileName,
  validateMediaFile,
  validateMediaFileBytes,
  validateMediaFileWithBytes,
  validateUsernameInput,
} from '@/src/lib/media/mediaUtils';
import {
  makeIndexedDbMediaRef,
  parseIndexedDbMediaRef,
} from '@/src/lib/storage/mediaStore';
import { createInitialDatabase } from './mockDb';
import { checkSystemStatus, probeBackendReadiness } from './systemStatus';
import { NovaDataStore } from './index';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

const PNG_HEADER: Uint8Array<ArrayBuffer> = new Uint8Array(
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]).buffer
);
const JPEG_HEADER: Uint8Array<ArrayBuffer> = new Uint8Array(
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).buffer
);
const PDF_HEADER = new TextEncoder().encode('%PDF-1.7\n%demo');

describe('NOVA Service Layer Core Logic', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('supports username availability check and profile updates', () => {
    const store = new NovaDataStore(createInitialDatabase());
    expect(store.checkUsernameAvailability('elena_rostova').available).toBe(false);
    expect(store.checkUsernameAvailability('new_unique_99').available).toBe(true);
    expect(store.checkUsernameAvailability('ab').valid).toBe(false);
  });

  it('filters expired 24-hour statuses accurately', () => {
    const store = new NovaDataStore(createInitialDatabase());
    const activeNow = store.getActiveStatuses(Date.now());
    expect(activeNow.length).toBeGreaterThanOrEqual(4);
    const future26h = Date.now() + 26 * 3_600_000;
    const afterExpiry = store.getActiveStatuses(future26h);
    expect(afterExpiry.length).toBe(0);
  });

  it('enforces optional contact sync consent, revoke, and data deletion', () => {
    const store = new NovaDataStore(createInitialDatabase());
    expect(store.snapshot().contactSync.enabled).toBe(false);
    const { matchedProfiles } = store.enableContactSync();
    expect(store.snapshot().contactSync.enabled).toBe(true);
    expect(matchedProfiles.length).toBeGreaterThan(0);
    expect(store.snapshot().contactSync.syncedHashesCount).toBeGreaterThan(0);

    store.revokeAndDeleteContactSync();
    expect(store.snapshot().contactSync.enabled).toBe(false);
    expect(store.snapshot().contactSync.syncedHashesCount).toBe(0);
    expect(store.snapshot().contactSync.matchedUserIds.length).toBe(0);
  });

  it('never executes AI actions without explicit user confirmation', async () => {
    const store = new NovaDataStore(createInitialDatabase());
    const initialMsgCount = store.getMessages('conv-elena').length;
    const aiReply = await store.askNovaAi({
      prompt: 'Draft a reply to send to Elena',
    });
    expect(aiReply.aiGenerated).toBe(true);
    expect(aiReply.proposal).toBeDefined();
    expect(aiReply.proposal?.status).toBe('pending');
    expect(store.getMessages('conv-elena').length).toBe(initialMsgCount);

    const cancelRes = await store.resolveAiProposal(aiReply.id, 'cancelled');
    expect(cancelRes.executed).toBe(false);
    expect(store.getMessages('conv-elena').length).toBe(initialMsgCount);

    const aiReply2 = await store.askNovaAi({ prompt: 'Draft a reply to send to Elena' });
    const confirmRes = await store.resolveAiProposal(aiReply2.id, 'confirmed');
    expect(confirmRes.executed).toBe(true);
    expect(store.getMessages('conv-elena').length).toBe(initialMsgCount + 1);
  });

  it('appends immutable audit log entries when admins resolve reports or update users', () => {
    const store = new NovaDataStore(createInitialDatabase());
    const initialAuditLen = store.snapshot().auditLog.length;
    store.adminResolveReport({
      reportId: 'REP-8921-A',
      status: 'resolved',
      resolutionNotes: 'Issued warning based on user-submitted report.',
      adminId: 'adm-1',
      adminName: 'Elena Ops',
      adminRole: 'super_admin',
    });
    expect(store.snapshot().auditLog.length).toBe(initialAuditLen + 1);
    expect(store.snapshot().auditLog[0].action).toBe('report.resolved');
  });

  it('rejects demo admin credentials when VITE_DEMO_MODE is not enabled', async () => {
    const store = new NovaDataStore(createInitialDatabase());
    const res = await store.adminSignIn({
      email: 'secops@novachat.example',
      password: 'nova-admin-demo',
      mfaCode: '123456',
    });
    expect(res.ok).toBe(false);
  });

  it('keeps English and Urdu i18n translation key trees 100% identical', () => {
    const enKeys = collectKeys(enJson as Record<string, unknown>);
    const urKeys = collectKeys(urJson as Record<string, unknown>);
    expect(urKeys).toEqual(enKeys);
  });

  it('enforces group roles (owner, admin, member), settings, leave ownership transfer, and owner-only delete', async () => {
    const store = new NovaDataStore(createInitialDatabase());
    const grp = store.createGroupConversation('Core Security', ['usr-elena', 'usr-david'], {
      description: 'Audit squad',
    });
    expect(grp.members.find((m) => m.userId === 'usr-me')?.role).toBe('owner');

    store.updateGroupInfo(grp.id, { onlyAdminsCanSend: true, onlyAdminsCanAdd: true });
    const sendOk = await store.sendMessage({ conversationId: grp.id, text: 'Owner announcement' });
    expect(sendOk.deliveryState).toBe('sending');

    const dbMember = structuredClone(store.snapshot());
    dbMember.me.id = 'usr-elena';
    const memberStore = new NovaDataStore(dbMember);
    await expect(
      memberStore.sendMessage({ conversationId: grp.id, text: 'Member blocked' })
    ).rejects.toThrow(/admins/i);

    const roleRes = store.setGroupMemberRole(grp.id, 'usr-david', 'admin');
    expect(roleRes.ok).toBe(true);
    expect(
      store
        .snapshot()
        .conversations.find((c) => c.id === grp.id)
        ?.members.find((m) => m.userId === 'usr-david')?.role
    ).toBe('admin');

    const sysMsgs = store.getMessages(grp.id).filter((m) => m.kind === 'system');
    expect(sysMsgs.length).toBeGreaterThanOrEqual(2);

    const dbWithNonOwner = structuredClone(store.snapshot());
    dbWithNonOwner.me.id = 'usr-david';
    const nonOwnerStore = new NovaDataStore(dbWithNonOwner);
    expect(nonOwnerStore.deleteGroup(grp.id).ok).toBe(false);
    await expect(
      nonOwnerStore.sendMessage({ conversationId: grp.id, text: 'Admin ok' })
    ).resolves.toMatchObject({ deliveryState: 'sending' });

    expect(store.leaveGroup(grp.id).ok).toBe(true);
    const afterLeave = store.snapshot().conversations.find((c) => c.id === grp.id)!;
    expect(afterLeave.members.some((m) => m.role === 'owner')).toBe(true);
    expect(afterLeave.members.some((m) => m.userId === 'usr-me')).toBe(false);
  });

  it('validates E.164 phones, usernames, resolves lookups, and enforces 20/min and 200/day limits', async () => {
    expect(normalizeE164Phone('+92', '0300 5550112')).toEqual({
      valid: true,
      e164: '+923005550112',
      digitsOnly: '923005550112',
    });
    expect(normalizeE164Phone('+92', '12')).toMatchObject({ valid: false });
    expect(validateUsernameInput(' @Elena_Rostova ')).toEqual({
      valid: true,
      clean: 'elena_rostova',
    });

    const store = new NovaDataStore(createInitialDatabase());
    const foundPhone = await store.lookupByPhone('+1', '415 555 0142');
    expect(foundPhone.ok).toBe(true);
    expect(foundPhone.profile?.id).toBe('usr-elena');

    const notFoundPhone = await store.lookupByPhone('+1', '415 5559999');
    expect(notFoundPhone.ok).toBe(true);
    expect(notFoundPhone.profile).toBeUndefined();

    const foundUser = await store.lookupByUsername('@david_kim');
    expect(foundUser.ok).toBe(true);
    expect(foundUser.profile?.id).toBe('usr-david');

    // Trigger per-minute rate limit (> 20 lookups in 60s)
    let hitRateLimit = false;
    for (let i = 0; i < 22; i += 1) {
      const r = await store.lookupByUsername(`unknown_user_${i}`);
      if (r.rateLimited) {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);

    // Trigger daily lookup cap (200 lookups/day across separate 2-minute windows)
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-10T00:00:00.000Z'));
    const dailyStore = new NovaDataStore(createInitialDatabase());
    let hitDailyCap = false;
    for (let batch = 0; batch < 11; batch += 1) {
      for (let i = 0; i < 19; i += 1) {
        const res = await dailyStore.lookupByUsername(`daily_user_${batch}_${i}`);
        if (res.rateLimited && /daily/i.test(res.error || '')) {
          hitDailyCap = true;
          break;
        }
      }
      if (hitDailyCap) break;
      vi.advanceTimersByTime(65_000);
    }
    expect(hitDailyCap).toBe(true);
  });

  it('validates attachment size/type limits and respects profile photo privacy', () => {
    expect(
      validateMediaFile({ name: 'malware.exe', size: 1024, type: 'application/octet-stream' }).errorCode
    ).toBe('blocked_executable');
    expect(
      validateMediaFile({ name: 'big.jpg', size: MEDIA_LIMITS.IMAGE_MAX_BYTES + 1, type: 'image/jpeg' }).errorCode
    ).toBe('file_too_large');
    expect(
      validateMediaFile({ name: 'big.mp4', size: MEDIA_LIMITS.VIDEO_MAX_BYTES + 1, type: 'video/mp4' }).errorCode
    ).toBe('file_too_large');
    expect(
      validateMediaFile({ name: 'big.pdf', size: MEDIA_LIMITS.DOCUMENT_MAX_BYTES + 1, type: 'application/pdf' }).errorCode
    ).toBe('file_too_large');
    expect(
      validateMediaFile({ name: 'ava.png', size: MEDIA_LIMITS.AVATAR_MAX_BYTES + 1, type: 'image/png' }, 'avatar').errorCode
    ).toBe('file_too_large');
    expect(
      validateMediaFile({ name: 'ok.pdf', size: 2048, type: 'application/pdf' }).ok
    ).toBe(true);

    const store = new NovaDataStore(createInitialDatabase());
    const elena = store.snapshot().profiles.find((p) => p.id === 'usr-elena')!;
    elena.avatarUrl = 'https://example.com/elena.jpg';
    store.updatePrivacy({ photo: 'nobody' });
    expect(store.resolveVisibleAvatarUrl(elena)).toBeUndefined();
    store.updatePrivacy({ photo: 'everyone' });
    expect(store.resolveVisibleAvatarUrl(elena)).toBe('https://example.com/elena.jpg');
    store.blockUser('usr-elena');
    expect(store.resolveVisibleAvatarUrl(elena)).toBeUndefined();
  });

  it('validates magic bytes, rejects MIME mismatches/unknowns/executables/SVGs, and sanitizes filenames', async () => {
    // Valid magic signatures
    expect(detectMagicSignature(JPEG_HEADER)).toBe('jpeg');
    expect(detectMagicSignature(PNG_HEADER)).toBe('png');
    expect(detectMagicSignature(new TextEncoder().encode('RIFF1234WEBP'))).toBe('webp');
    expect(detectMagicSignature(new TextEncoder().encode('GIF89a'))).toBe('gif');
    expect(
      detectMagicSignature(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]))
    ).toBe('heic');
    expect(
      detectMagicSignature(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]))
    ).toBe('mp4');
    expect(
      detectMagicSignature(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]))
    ).toBe('mov');
    expect(detectMagicSignature(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe('webm');
    expect(detectMagicSignature(new TextEncoder().encode('OggS'))).toBe('ogg');
    expect(detectMagicSignature(new TextEncoder().encode('ID3'))).toBe('mp3');
    expect(detectMagicSignature(createSilentWavBytes(1))).toBe('wav');
    expect(detectMagicSignature(PDF_HEADER)).toBe('pdf');

    // Valid byte-level checks
    expect(
      validateMediaFileBytes({ name: 'photo.png', size: PNG_HEADER.length, type: 'image/png', bytes: PNG_HEADER }).ok
    ).toBe(true);
    expect(
      validateMediaFileBytes({ name: 'doc.pdf', size: PDF_HEADER.length, type: 'application/pdf', bytes: PDF_HEADER }).ok
    ).toBe(true);
    expect(
      (await validateMediaFileWithBytes(new Blob([createSilentWavBytes(1)], { type: 'audio/wav' }), 'voice', 'voice.wav')).ok
    ).toBe(true);

    // MIME vs magic mismatches
    expect(
      validateMediaFileBytes({ name: 'spoof.jpg', size: PNG_HEADER.length, type: 'image/jpeg', bytes: PNG_HEADER }).errorCode
    ).toBe('mime_magic_mismatch');
    expect(
      validateMediaFileBytes({ name: 'fake.pdf', size: JPEG_HEADER.length, type: 'application/pdf', bytes: JPEG_HEADER }).errorCode
    ).toBe('mime_magic_mismatch');
    expect(
      validateMediaFileBytes({
        name: 'random.jpg',
        size: 16,
        type: 'image/jpeg',
        bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
      }).errorCode
    ).toBe('mime_magic_mismatch');

    // Empty/unknown MIME rejected for image/video/voice/avatar
    expect(
      validateMediaFileBytes({ name: 'photo.png', size: PNG_HEADER.length, type: '', bytes: PNG_HEADER }, 'image').errorCode
    ).toBe('unsupported_type');
    expect(
      validateMediaFileBytes({ name: 'clip.mp4', size: 128, type: '', bytes: new Uint8Array(16) }, 'video').errorCode
    ).toBe('unsupported_type');
    expect(
      validateMediaFileBytes({ name: 'clip.wav', size: 128, type: '', bytes: createSilentWavBytes(1) }, 'voice').errorCode
    ).toBe('unsupported_type');
    expect(
      validateMediaFileBytes({ name: 'ava.png', size: PNG_HEADER.length, type: '', bytes: PNG_HEADER }, 'avatar').errorCode
    ).toBe('unsupported_type');

    // Blocked executables (extensions + binary signatures)
    for (const ext of ['exe', 'bat', 'cmd', 'msi', 'scr', 'js', 'vbs', 'ps1', 'sh', 'apk']) {
      expect(
        validateMediaFileBytes({ name: `payload.${ext}`, size: 64, type: 'application/octet-stream' }).errorCode
      ).toBe('blocked_executable');
    }
    expect(
      validateMediaFileBytes({
        name: 'disguised.pdf',
        size: 64,
        type: 'application/pdf',
        bytes: new Uint8Array([0x4d, 0x5a, 0x90, 0x00]),
      }).errorCode
    ).toBe('blocked_executable');
    expect(
      validateMediaFileBytes({
        name: 'script.txt',
        size: 64,
        type: 'text/plain',
        bytes: new TextEncoder().encode('#!/bin/sh\necho hi'),
      }).errorCode
    ).toBe('blocked_executable');

    // SVGs rejected everywhere
    expect(
      validateMediaFileBytes({ name: 'vector.svg', size: 64, type: 'image/svg+xml' }).errorCode
    ).toBe('unsupported_type');
    expect(
      validateMediaFileBytes({
        name: 'disguised.txt',
        size: 64,
        type: 'text/plain',
        bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      }).errorCode
    ).toBe('unsupported_type');

    // Filename sanitization
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\evil\\dir\\trojan\x00\n.pdf')).toBe('trojan.pdf');
    expect(sanitizeFileName('   ...   ')).toBe('file');
    const longName = `${'a'.repeat(160)}.pdf`;
    const cleanLong = sanitizeFileName(longName);
    expect(cleanLong.length).toBeLessThanOrEqual(120);
    expect(cleanLong.endsWith('.pdf')).toBe(true);
  });

  it('keeps media keys out of EncryptedEnvelope, fails before DB insert on upload error, rolls back on DB failure, and retries without re-encrypting', async () => {
    const subtleEncryptSpy = vi.spyOn(globalThis.crypto.subtle, 'encrypt');

    // 1) Signed upload URL failure -> never inserts into messages
    let msgInsertCalls = 0;
    const mockFailSignedUrl = {
      storage: {
        from: () => ({
          createSignedUploadUrl: async () => ({ data: null, error: { message: 'signed_url_denied' } }),
          uploadToSignedUrl: async () => ({ error: null }),
          remove: async () => ({ error: null }),
        }),
      },
      from: (table: string) => ({
        insert: async () => {
          if (table === 'messages') msgInsertCalls += 1;
          return { error: null };
        },
      }),
    } as unknown as SupabaseClient;

    const store1 = new NovaDataStore(createInitialDatabase(), {
      configured: true,
      client: mockFailSignedUrl,
    });
    const blob = new Blob([PNG_HEADER], { type: 'image/png' });
    const res1 = await store1.sendEncryptedMediaMessage({
      conversationId: 'conv-elena',
      file: blob,
      fileName: '../../secret/photo.png',
      mimeType: 'image/png',
      category: 'image',
    });
    expect(res1.ok).toBe(false);
    expect(res1.message?.deliveryState).toBe('failed');
    expect(res1.message?.mediaName).toBe('photo.png');
    expect(msgInsertCalls).toBe(0);
    // Media key kept out of EncryptedEnvelope
    expect(res1.message?.envelope).toBeDefined();
    expect('mediaKey' in (res1.message?.envelope as object)).toBe(false);
    expect(res1.message?.demoMediaKey?.storagePath).toContain('usr-me/conv-elena/');
    expect(demoMediaKeyStore.get(res1.message!.id)?.keyB64).toBe(res1.message?.demoMediaKey?.keyB64);

    // 2) Message DB insert failure after upload -> deletes uploaded storage object & retries WITHOUT re-encrypting
    subtleEncryptSpy.mockClear();
    const removedPaths: string[] = [];
    let shouldFailMsgInsert = true;
    let attachmentInsertCalls = 0;
    let uploadCalls = 0;

    const mockRollbackThenRecover = {
      storage: {
        from: () => ({
          createSignedUploadUrl: async () => ({ data: { token: 'tok-123' }, error: null }),
          uploadToSignedUrl: async () => {
            uploadCalls += 1;
            return { error: null };
          },
          remove: async (paths: string[]) => {
            removedPaths.push(...paths);
            return { error: null };
          },
        }),
      },
      from: (table: string) => ({
        insert: async () => {
          if (table === 'messages' && shouldFailMsgInsert) {
            return { error: { message: 'rls_violation' } };
          }
          if (table === 'attachments') {
            attachmentInsertCalls += 1;
          }
          return { error: null };
        },
      }),
    } as unknown as SupabaseClient;

    const store2 = new NovaDataStore(createInitialDatabase(), {
      configured: true,
      client: mockRollbackThenRecover,
    });
    const res2 = await store2.sendEncryptedMediaMessage({
      conversationId: 'conv-elena',
      file: blob,
      fileName: 'evidence.png',
      mimeType: 'image/png',
      category: 'image',
    });

    expect(res2.ok).toBe(false);
    expect(res2.message?.deliveryState).toBe('failed');
    expect(removedPaths.length).toBe(1);
    expect(removedPaths[0]).toBe(res2.message?.demoMediaKey?.storagePath);
    expect(store2.hasCachedCiphertext(res2.message!.id)).toBe(true);
    expect(subtleEncryptSpy).toHaveBeenCalledTimes(1);

    // Now allow message insert to succeed on retry
    shouldFailMsgInsert = false;
    await store2.retryFailedMessage(res2.message!.id);
    expect(subtleEncryptSpy).toHaveBeenCalledTimes(1); // Must NOT re-encrypt on retry
    expect(uploadCalls).toBe(2);
    expect(attachmentInsertCalls).toBe(1);
    expect(store2.hasCachedCiphertext(res2.message!.id)).toBe(false);
    expect(
      store2.getMessages('conv-elena').find((m) => m.id === res2.message!.id)?.deliveryState
    ).toBe('sent');
  });

  it('normalizes worker base URLs, IndexedDB media refs, and audio extensions', () => {
    expect(normalizeBaseUrl('nova.bilawalrasheed747.workers.dev')).toBe(
      'https://nova.bilawalrasheed747.workers.dev'
    );
    expect(normalizeBaseUrl('nova.bilawalrasheed747.workers.dev/')).toBe(
      'https://nova.bilawalrasheed747.workers.dev'
    );
    expect(normalizeBaseUrl('http://localhost:8787/')).toBe('http://localhost:8787');
    expect(normalizeBaseUrl('localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeBaseUrl('')).toBe('');

    const ref = makeIndexedDbMediaRef('media-abc-123');
    expect(ref).toBe('nova-idb://media-abc-123');
    expect(parseIndexedDbMediaRef(ref)).toBe('media-abc-123');
    expect(parseIndexedDbMediaRef('blob:http://localhost:3000/123')).toBeNull();

    expect(extensionForAudioMime('audio/mp4')).toBe('m4a');
    expect(extensionForAudioMime('audio/ogg;codecs=opus')).toBe('ogg');
    expect(extensionForAudioMime('audio/wav')).toBe('wav');
    expect(extensionForAudioMime('audio/webm;codecs=opus')).toBe('webm');
  });

  it('seeds at least 8 peer contacts and supports offline phone and username discovery', async () => {
    const store = new NovaDataStore(createInitialDatabase(), { configured: false, client: null });
    const peers = store.searchPeople('');
    expect(peers.length).toBeGreaterThanOrEqual(8);

    const byPhone = await store.lookupByPhone('+92', '312 5550134');
    expect(byPhone.ok).toBe(true);
    expect(byPhone.valid).toBe(true);
    expect(byPhone.profile?.username).toBe('bilal_ahmed');

    const byUsername = await store.lookupByUsername('@fatima_noor');
    expect(byUsername.ok).toBe(true);
    expect(byUsername.valid).toBe(true);
    expect(byUsername.profile?.displayName).toBe('Fatima Noor');

    const unknownPhone = await store.lookupByPhone('+1', '415 555 9999');
    expect(unknownPhone.ok).toBe(true);
    expect(unknownPhone.valid).toBe(true);
    expect(unknownPhone.profile).toBeUndefined();

    const unknownUser = await store.lookupByUsername('@unknown_person_99');
    expect(unknownUser.ok).toBe(true);
    expect(unknownUser.valid).toBe(true);
    expect(unknownUser.profile).toBeUndefined();
  });

  it('answers English, Urdu, translate, summarize, and smart_reply queries in Demo AI fallback mode', async () => {
    const store = new NovaDataStore(createInitialDatabase(), { configured: false, client: null });

    const enReply = await store.askNovaAi({ prompt: 'What is NOVA Chat?' });
    expect(enReply.aiGenerated).toBe(true);
    expect(enReply.isDemoFallback).toBe(true);
    expect(enReply.text.length).toBeGreaterThan(20);

    const urReply = await store.askNovaAi({ prompt: 'نووا چیٹ کیا ہے؟' });
    expect(urReply.aiGenerated).toBe(true);
    expect(urReply.isDemoFallback).toBe(true);
    expect(/[\u0600-\u06FF]/.test(urReply.text)).toBe(true);

    const sampleMsgs = store.getMessages('conv-elena').slice(0, 2);
    const smartReplies = await store.askNovaAi({
      prompt: 'Suggest 3 concise replies',
      mode: 'smart_reply',
      targetConversationId: 'conv-elena',
      selectedMessages: sampleMsgs.slice(0, 1),
    });
    expect(smartReplies.aiGenerated).toBe(true);
    expect(smartReplies.isDemoFallback).toBe(true);
    expect(smartReplies.suggestions?.length).toBe(3);

    const summary = await store.askNovaAi({
      prompt: 'Summarize selected messages',
      mode: 'summarize',
      targetConversationId: 'conv-elena',
      selectedMessages: sampleMsgs,
    });
    expect(summary.aiGenerated).toBe(true);
    expect(summary.text.length).toBeGreaterThan(10);
  });

  it('detects missing Supabase schema/RPCs in probeBackendReadiness and checkSystemStatus', async () => {
    const missingClient = {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
      },
      from: (table: string) => ({
        select: () => ({
          limit: async () => ({
            data: null,
            error: {
              code: 'PGRST205',
              message: `Could not find the table 'public.${table}' in the schema cache`,
            },
          }),
          then: (resolve: (val: unknown) => void) =>
            resolve({
              data: null,
              error: {
                code: 'PGRST205',
                message: `Could not find the table 'public.${table}' in the schema cache`,
              },
            }),
        }),
      }),
      rpc: async (fn: string) => ({
        data: null,
        error: {
          code: 'PGRST202',
          message: `Could not find the function public.${fn}(p_phone_hash) in the schema cache`,
        },
      }),
      storage: {
        listBuckets: async () => ({ data: [], error: null }),
      },
      channel: () => ({
        subscribe: (cb: (status: string) => void) => {
          cb('SUBSCRIBED');
          return {};
        },
      }),
      removeChannel: async () => 'ok',
    } as unknown as SupabaseClient;

    const probe = await probeBackendReadiness(missingClient, true);
    expect(probe.ready).toBe(false);
    expect(probe.reason).toContain('PGRST205');

    const report = await checkSystemStatus(missingClient, true);
    expect(report.supabaseConfigured).toBe(true);
    expect(report.backendReady).toBe(false);
    const tablesCheck = report.checks.find((c) => c.id === 'required_tables');
    const phoneRpcCheck = report.checks.find((c) => c.id === 'rpc_phone');
    const bucketsCheck = report.checks.find((c) => c.id === 'storage_buckets');
    expect(tablesCheck?.status).toBe('fail');
    expect(phoneRpcCheck?.status).toBe('fail');
    expect(bucketsCheck?.status).toBe('fail');
    expect(tablesCheck?.fixHint).toContain('supabase_schema.sql');
    expect(phoneRpcCheck?.fixHint).toContain('supabase_schema.sql');
  });
});

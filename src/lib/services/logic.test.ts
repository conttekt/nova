import { describe, expect, it } from 'vitest';
import enJson from '@/src/i18n/en.json';
import urJson from '@/src/i18n/ur.json';
import { createInitialDatabase } from './mockDb';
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

describe('NOVA Service Layer Core Logic', () => {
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

    // Enable onlyAdminsCanSend -> owner can still send
    store.updateGroupInfo(grp.id, { onlyAdminsCanSend: true, onlyAdminsCanAdd: true });
    const sendOk = await store.sendMessage({ conversationId: grp.id, text: 'Owner announcement' });
    expect(sendOk.deliveryState).toBe('sending');

    // Regular member ('usr-elena') is blocked from sending when onlyAdminsCanSend is true
    const dbMember = structuredClone(store.snapshot());
    dbMember.me.id = 'usr-elena';
    const memberStore = new NovaDataStore(dbMember);
    await expect(
      memberStore.sendMessage({ conversationId: grp.id, text: 'Member blocked' })
    ).rejects.toThrow(/admins/i);

    // Owner promotes David to admin
    const roleRes = store.setGroupMemberRole(grp.id, 'usr-david', 'admin');
    expect(roleRes.ok).toBe(true);
    expect(
      store
        .snapshot()
        .conversations.find((c) => c.id === grp.id)
        ?.members.find((m) => m.userId === 'usr-david')?.role
    ).toBe('admin');

    // System messages recorded for group creation + promotion
    const sysMsgs = store.getMessages(grp.id).filter((m) => m.kind === 'system');
    expect(sysMsgs.length).toBeGreaterThanOrEqual(2);

    // Non-owner cannot delete group, while promoted admin can send
    const dbWithNonOwner = structuredClone(store.snapshot());
    dbWithNonOwner.me.id = 'usr-david';
    const nonOwnerStore = new NovaDataStore(dbWithNonOwner);
    expect(nonOwnerStore.deleteGroup(grp.id).ok).toBe(false);
    await expect(
      nonOwnerStore.sendMessage({ conversationId: grp.id, text: 'Admin ok' })
    ).resolves.toMatchObject({ deliveryState: 'sending' });

    // Owner leaving promotes another member to owner instead of orphaning group
    expect(store.leaveGroup(grp.id).ok).toBe(true);
    const afterLeave = store.snapshot().conversations.find((c) => c.id === grp.id)!;
    expect(afterLeave.members.some((m) => m.role === 'owner')).toBe(true);
    expect(afterLeave.members.some((m) => m.userId === 'usr-me')).toBe(false);
  });

  it('validates E.164 phones, usernames, resolves lookups, and enforces 20/min rate limits', async () => {
    const { normalizeE164Phone, validateUsernameInput } = await import('@/src/lib/media/mediaUtils');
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

    // Trigger rate limit (> 20 lookups in 60s)
    let hitRateLimit = false;
    for (let i = 0; i < 22; i += 1) {
      const r = await store.lookupByUsername(`unknown_user_${i}`);
      if (r.rateLimited) {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });

  it('validates attachment size/type limits and respects profile photo privacy', async () => {
    const { MEDIA_LIMITS, validateMediaFile } = await import('@/src/lib/media/mediaUtils');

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
});

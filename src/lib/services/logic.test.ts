import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from './mockDb.ts';
import { NovaDataStore } from './index.ts';

describe('NOVA Service Layer Core Logic', () => {
  it('supports username availability check and profile updates', () => {
    const store = new NovaDataStore(createInitialDatabase());
    assert.equal(store.checkUsernameAvailability('elena_rostova').available, false);
    assert.equal(store.checkUsernameAvailability('new_unique_99').available, true);
    assert.equal(store.checkUsernameAvailability('ab').valid, false);
  });

  it('filters expired 24-hour statuses accurately', () => {
    const store = new NovaDataStore(createInitialDatabase());
    const activeNow = store.getActiveStatuses(Date.now());
    assert.ok(activeNow.length >= 4);
    const future26h = Date.now() + 26 * 3_600_000;
    const afterExpiry = store.getActiveStatuses(future26h);
    assert.equal(afterExpiry.length, 0);
  });

  it('enforces optional contact sync consent, revoke, and data deletion', () => {
    const store = new NovaDataStore(createInitialDatabase());
    assert.equal(store.snapshot().contactSync.enabled, false);
    const { matchedProfiles } = store.enableContactSync();
    assert.equal(store.snapshot().contactSync.enabled, true);
    assert.ok(matchedProfiles.length > 0);
    assert.ok(store.snapshot().contactSync.syncedHashesCount > 0);

    store.revokeAndDeleteContactSync();
    assert.equal(store.snapshot().contactSync.enabled, false);
    assert.equal(store.snapshot().contactSync.syncedHashesCount, 0);
    assert.equal(store.snapshot().contactSync.matchedUserIds.length, 0);
  });

  it('never executes AI actions without explicit user confirmation', async () => {
    const store = new NovaDataStore(createInitialDatabase());
    const initialMsgCount = store.getMessages('conv-elena').length;
    const aiReply = await store.askNovaAi({
      prompt: 'Draft a reply to send to Elena',
    });
    assert.equal(aiReply.aiGenerated, true);
    assert.ok(aiReply.proposal);
    assert.equal(aiReply.proposal?.status, 'pending');
    // Message count must remain unchanged until confirmed
    assert.equal(store.getMessages('conv-elena').length, initialMsgCount);

    // Cancel first
    const cancelRes = await store.resolveAiProposal(aiReply.id, 'cancelled');
    assert.equal(cancelRes.executed, false);
    assert.equal(store.getMessages('conv-elena').length, initialMsgCount);

    // Ask again and confirm
    const aiReply2 = await store.askNovaAi({ prompt: 'Draft a reply to send to Elena' });
    const confirmRes = await store.resolveAiProposal(aiReply2.id, 'confirmed');
    assert.equal(confirmRes.executed, true);
    assert.equal(store.getMessages('conv-elena').length, initialMsgCount + 1);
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
    assert.equal(store.snapshot().auditLog.length, initialAuditLen + 1);
    assert.equal(store.snapshot().auditLog[0].action, 'report.resolved');
  });
});

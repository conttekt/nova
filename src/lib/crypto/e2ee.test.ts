import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PlaceholderSignalCipher } from './e2ee.ts';

describe('E2EE Cipher Interface (PlaceholderSignalCipher)', () => {
  const cipher = new PlaceholderSignalCipher();

  it('clearly flags itself as a placeholder pending libsignal integration', () => {
    assert.equal(cipher.isPlaceholder, true);
  });

  it('roundtrips ASCII and Urdu UTF-8 text through encrypt() and decrypt()', async () => {
    const sample = 'Hello Elena — اردو ٹیسٹ 🔐';
    const envelope = await cipher.encrypt(sample, ['usr-me', 'usr-elena']);
    assert.equal(envelope.isPlaceholder, true);
    assert.notEqual(envelope.ciphertext, sample);
    const decrypted = await cipher.decrypt(envelope);
    assert.equal(decrypted, sample);
  });

  it('throws on tampered or malformed ciphertext envelopes', async () => {
    await assert.rejects(
      () =>
        cipher.decrypt({
          cipherVersion: 'placeholder-v1',
          ciphertext: 'INVALID_PAYLOAD',
          recipients: ['usr-me'],
          senderDeviceId: 'dev-1',
          isPlaceholder: true,
        }),
      /Malformed/
    );
  });

  it('generates symmetric deterministic 60-digit safety numbers regardless of party order', () => {
    const a = cipher.generateSafetyNumber('0x94A1...F82C', '0x4E8D...92B1');
    const b = cipher.generateSafetyNumber('0x4E8D...92B1', '0x94A1...F82C');
    assert.equal(a, b);
    const blocks = a.split(' ');
    assert.equal(blocks.length, 12);
    blocks.forEach((blk) => assert.match(blk, /^\d{5}$/));
  });
});

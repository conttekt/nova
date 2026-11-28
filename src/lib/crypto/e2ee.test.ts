import { describe, expect, it } from 'vitest';
import {
  PlaceholderSignalCipher,
  decodeEnvelopeFromBytea,
  encodeEnvelopeToByteaHex,
} from './e2ee';

describe('E2EE Cipher Interface (PlaceholderSignalCipher)', () => {
  const cipher = new PlaceholderSignalCipher();

  it('clearly flags itself as a placeholder pending libsignal integration', () => {
    expect(cipher.isPlaceholder).toBe(true);
    expect(cipher.protocolLabel).toContain('Demo');
  });

  it('roundtrips ASCII and Urdu UTF-8 text through encrypt() and decrypt()', async () => {
    const sample = 'Hello Elena — اردو ٹیسٹ 🔐';
    const envelope = await cipher.encrypt(sample, ['usr-me', 'usr-elena']);
    expect(envelope.isPlaceholder).toBe(true);
    expect(envelope.ciphertext).not.toBe(sample);
    const decrypted = await cipher.decrypt(envelope);
    expect(decrypted).toBe(sample);
  });

  it('roundtrips cipher envelopes through PostgreSQL bytea hex encoding', async () => {
    const envelope = await cipher.encrypt('Ciphertext-only payload', ['usr-me', 'usr-elena']);
    const hex = encodeEnvelopeToByteaHex(envelope);
    expect(hex.startsWith('\\x')).toBe(true);
    const decoded = decodeEnvelopeFromBytea(hex);
    expect(decoded.ciphertext).toBe(envelope.ciphertext);
    const plaintext = await cipher.decrypt(decoded);
    expect(plaintext).toBe('Ciphertext-only payload');
  });

  it('throws on tampered or malformed ciphertext envelopes', async () => {
    await expect(
      cipher.decrypt({
        cipherVersion: 'placeholder-v1',
        ciphertext: 'INVALID_PAYLOAD',
        recipients: ['usr-me'],
        senderDeviceId: 'dev-1',
        isPlaceholder: true,
      })
    ).rejects.toThrow(/Malformed/);
  });

  it('generates symmetric deterministic 60-digit safety numbers regardless of party order', () => {
    const a = cipher.generateSafetyNumber('0x94A1...F82C', '0x4E8D...92B1');
    const b = cipher.generateSafetyNumber('0x4E8D...92B1', '0x94A1...F82C');
    expect(a).toBe(b);
    const blocks = a.split(' ');
    expect(blocks.length).toBe(12);
    blocks.forEach((blk) => expect(blk).toMatch(/^\d{5}$/));
  });

  it('encrypts and decrypts binary media bytes with 256-bit AES-GCM and rejects tampering', async () => {
    const { encryptMediaBytes, decryptMediaBytes } = await import('./e2ee');
    const plain = new Uint8Array([10, 20, 30, 40, 255, 0, 77, 88]);
    const enc = await encryptMediaBytes(plain);

    expect(enc.ciphertext.byteLength).toBeGreaterThan(plain.byteLength);
    expect(enc.sha256).toMatch(/^[a-f0-9]{64}$/);

    const decrypted = await decryptMediaBytes(enc.ciphertext, enc.keyB64, enc.ivB64);
    expect(Array.from(decrypted)).toEqual(Array.from(plain));

    const tampered = new Uint8Array(enc.ciphertext);
    tampered[0] ^= 0xff;
    await expect(decryptMediaBytes(tampered, enc.keyB64, enc.ivB64)).rejects.toThrow();
  });
});

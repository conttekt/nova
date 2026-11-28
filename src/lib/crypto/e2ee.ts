import type { DemoMediaKeyPayload, EncryptedEnvelope } from '@/src/types/nova';

/**
 * E2EE Cipher interface required by NOVA_02_TRD and NOVA_06_Implementation_Plan.
 * All messaging flows go through encrypt() and decrypt() so a reviewed Signal-protocol
 * implementation can be plugged in without rewriting UI code.
 */
export interface E2EECipher {
  readonly isPlaceholder: boolean;
  readonly protocolLabel: string;
  encrypt(
    plaintext: string,
    recipients: string[],
    senderDeviceId?: string
  ): Promise<EncryptedEnvelope>;
  decrypt(envelope: EncryptedEnvelope): Promise<string>;
  generateSafetyNumber(localFingerprint: string, remoteFingerprint: string): string;
}

/**
 * Separate Demo Media Key Store.
 *
 * TODO (Phase 4 — E2EE Media Key Transport):
 * Replace this separate key store by embedding `{ keyB64, ivB64, sha256 }` directly inside
 * each recipient device's Signal `EncryptedEnvelope` payload once `libsignal` is wired.
 * Until `FEATURE_FLAGS.ENABLE_REAL_E2EE` is true, storage blobs are AES-GCM encrypted locally,
 * but media key transport is demo-only and NOT end-to-end encrypted.
 */
export interface MediaKeyStore {
  set(messageId: string, payload: DemoMediaKeyPayload): void;
  get(messageId: string): DemoMediaKeyPayload | undefined;
  delete(messageId: string): void;
}

export class DemoMediaKeyStore implements MediaKeyStore {
  private readonly keys = new Map<string, DemoMediaKeyPayload>();

  set(messageId: string, payload: DemoMediaKeyPayload): void {
    this.keys.set(messageId, payload);
  }

  get(messageId: string): DemoMediaKeyPayload | undefined {
    return this.keys.get(messageId);
  }

  delete(messageId: string): void {
    this.keys.delete(messageId);
  }
}

export const demoMediaKeyStore = new DemoMediaKeyStore();

/**
 * CLEARLY NAMED PLACEHOLDER CIPHER (NOT REAL END-TO-END ENCRYPTION)
 *
 * TODO (Phase 4 — Security Critical):
 * Replace PlaceholderSignalCipher with an audited Signal-protocol library
 * (e.g., libsignal-protocol-typescript / PQ-XDH + Double Ratchet + Sender Keys)
 * running inside a dedicated Web Worker with IndexedDB key storage wrapped by a
 * non-extractable WebCrypto key. Never invent custom cryptography.
 */
export class PlaceholderSignalCipher implements E2EECipher {
  readonly isPlaceholder = true;
  readonly protocolLabel = 'Demo Encryption Interface (Placeholder)';

  async encrypt(
    plaintext: string,
    recipients: string[],
    senderDeviceId = 'dev-web-primary'
  ): Promise<EncryptedEnvelope> {
    // Reversible UTF-8 base64 envelope solely to exercise the encrypt()->decrypt() interface boundary.
    // This is NOT cryptographic confidentiality; do NOT ship to production without libsignal.
    const bytes = new TextEncoder().encode(plaintext);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const encoded = typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(plaintext, 'utf8').toString('base64');

    return {
      cipherVersion: 'placeholder-v1',
      ciphertext: `NOVA_PLACEHOLDER_ENV_V1:${encoded}`,
      recipients: [...recipients],
      senderDeviceId,
      isPlaceholder: true,
    };
  }

  async decrypt(envelope: EncryptedEnvelope): Promise<string> {
    if (!envelope.ciphertext.startsWith('NOVA_PLACEHOLDER_ENV_V1:')) {
      throw new Error('Malformed or tampered ciphertext envelope');
    }
    const payload = envelope.ciphertext.slice('NOVA_PLACEHOLDER_ENV_V1:'.length);
    if (typeof atob === 'function') {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(payload, 'base64').toString('utf8');
  }

  generateSafetyNumber(localFingerprint: string, remoteFingerprint: string): string {
    const ordered = [localFingerprint, remoteFingerprint].sort().join('|');
    // Deterministic 60-digit visual fingerprint grouped in 12 blocks of 5 digits
    let acc = 2166136261;
    const digits: string[] = [];
    for (let block = 0; block < 12; block += 1) {
      let chunk = '';
      for (let d = 0; d < 5; d += 1) {
        const ch = ordered.charCodeAt((block * 5 + d) % ordered.length) || 49;
        acc = (acc ^ ch) * 16777619;
        acc = acc >>> 0;
        chunk += String((acc + block * 7 + d * 13) % 10);
      }
      digits.push(chunk);
    }
    return digits.join(' ');
  }
}

/**
 * Encodes an EncryptedEnvelope into PostgreSQL bytea hex format (`\x...`) for Supabase `messages.ciphertext`.
 */
export function encodeEnvelopeToByteaHex(envelope: EncryptedEnvelope): string {
  const bytes = new TextEncoder().encode(JSON.stringify(envelope));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `\\x${hex}`;
}

/**
 * Decodes PostgreSQL bytea (`\x...` hex or raw JSON string) back into an EncryptedEnvelope.
 */
export function decodeEnvelopeFromBytea(raw: string): EncryptedEnvelope {
  let jsonText = raw;
  if (raw.startsWith('\\x')) {
    const hex = raw.slice(2);
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
    }
    jsonText = new TextDecoder().decode(bytes);
  }
  return JSON.parse(jsonText) as EncryptedEnvelope;
}

export const e2eeCipher: E2EECipher = new PlaceholderSignalCipher();

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Encrypts binary media/file bytes client-side with a fresh random 256-bit AES-GCM key
 * BEFORE upload so storage buckets only ever hold ciphertext.
 */
export async function encryptMediaBytes(plainBytes: Uint8Array): Promise<{
  ciphertext: Uint8Array;
  keyB64: string;
  ivB64: string;
  sha256: string;
}> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto SubtleCrypto unavailable');
  }
  const rawKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
  const plainCopy = new Uint8Array(plainBytes.byteLength);
  plainCopy.set(plainBytes);
  const encryptedBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plainCopy);
  const cipherBytes = new Uint8Array(encryptedBuf);
  const digestBuf = await subtle.digest('SHA-256', cipherBytes);
  return {
    ciphertext: cipherBytes,
    keyB64: bytesToBase64(rawKey),
    ivB64: bytesToBase64(iv),
    sha256: toHex(new Uint8Array(digestBuf)),
  };
}

export async function decryptMediaBytes(
  cipherBytes: Uint8Array,
  keyB64: string,
  ivB64: string
): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto SubtleCrypto unavailable');
  }
  const rawKey = base64ToBytes(keyB64);
  const iv = base64ToBytes(ivB64);
  const keyCopy = new Uint8Array(rawKey.byteLength);
  keyCopy.set(rawKey);
  const ivCopy = new Uint8Array(iv.byteLength);
  ivCopy.set(iv);
  const cipherCopy = new Uint8Array(cipherBytes.byteLength);
  cipherCopy.set(cipherBytes);
  const aesKey = await subtle.importKey('raw', keyCopy, 'AES-GCM', false, ['decrypt']);
  const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv: ivCopy }, aesKey, cipherCopy);
  return new Uint8Array(plainBuf);
}

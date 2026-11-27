import type { EncryptedEnvelope } from '@/src/types/nova';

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
  readonly protocolLabel = 'Signal PQ-XDH Interface (Demo Placeholder)';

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

export const e2eeCipher: E2EECipher = new PlaceholderSignalCipher();

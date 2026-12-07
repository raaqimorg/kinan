import { describe, expect, it } from 'vitest';
import {
  byteCount,
  decryptErrorMessage,
  encryptErrorMessage,
  keyFacts,
  keyLabel,
} from './messages';
import { InvalidCiphertext, InvalidKey, MessageTooLong } from './rsa';

describe('messages', () => {
  it('names a key by its place and where it came from', () => {
    expect(keyLabel(1, 'generated')).toBe('المفتاح ١ (مولد)');
    expect(keyLabel(12, 'pasted')).toBe('المفتاح ١٢ (ملصق)');
  });

  it('states the key size, the exponent, and the longest message', () => {
    expect(
      keyFacts({
        privateKeyPem: '',
        publicKeyPem: '',
        modulusBits: 2048,
        publicExponent: 65_537,
        maxMessageBytes: 190,
      })
    ).toBe('طوله ٢٠٤٨ بت، وأسه العام ٦٥٥٣٧، وأطول رسالة يشفرها ١٩٠ بايت');
  });

  it('counts bytes against the limit', () => {
    expect(byteCount(12, 190)).toBe('١٢ من ١٩٠ بايت');
  });

  it('explains each error in Arabic', () => {
    expect(encryptErrorMessage(new MessageTooLong({ bytes: 200, maxBytes: 190 }))).toBe(
      'الرسالة ٢٠٠ بايت، وأطول ما يشفره هذا المفتاح ١٩٠ بايت'
    );
    expect(encryptErrorMessage(new InvalidKey({ problem: 'pkcs1' }))).toContain('PKCS #8');
    expect(decryptErrorMessage(new InvalidCiphertext({ problem: 'notBase64' }))).toContain(
      'Base64'
    );
    expect(decryptErrorMessage(new InvalidKey({ problem: 'notPem' }))).toContain('PEM');
  });
});

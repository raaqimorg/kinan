import { describe, expect, it } from 'vitest';
import {
  byteCount,
  decryptErrorMessage,
  encryptErrorMessage,
  friendKeyMessage,
  keyLabel,
  removeFriendQuestion,
  shareKeyText,
  shareMessageText,
  STATUS,
} from './messages';
import { InvalidCiphertext, InvalidKey, MessageTooLong } from './rsa';

describe('messages', () => {
  it('names a key by its place and where it came from', () => {
    expect(keyLabel(1, 'generated')).toBe('مفتاح ١');
    expect(keyLabel(12, 'pasted')).toBe('مفتاح ١٢ (مستورد)');
  });

  it('counts bytes against the limit', () => {
    expect(byteCount(12, 190)).toBe('١٢ من ١٩٠ بايت');
  });

  it('explains each error in Arabic', () => {
    expect(encryptErrorMessage(new MessageTooLong({ bytes: 200, maxBytes: 190 }))).toBe(
      'الرسالة ٢٠٠ بايت، والحد ١٩٠ بايت. اختصرها قليلا'
    );
    expect(encryptErrorMessage(new InvalidKey({ problem: 'pkcs1' }))).toContain('PKCS #8');
    expect(decryptErrorMessage(new InvalidCiphertext({ problem: 'notBase64' }))).toContain(
      'Base64'
    );
    expect(decryptErrorMessage(new InvalidKey({ problem: 'notPem' }))).toContain('PEM');
    expect(friendKeyMessage(new InvalidKey({ problem: 'privateKey' }))).toContain('مفتاح خاص');
    expect(friendKeyMessage(new InvalidKey({ problem: 'pkcs1' }))).toContain('-pubout');
  });

  it('puts the link and the text to paste on their own lines when sharing', () => {
    expect(shareKeyText('https://kinan.raaqim.org/#send', 'PEM').split('\n').slice(1)).toEqual([
      'https://kinan.raaqim.org/#send',
      '',
      'PEM',
    ]);
    expect(shareMessageText('https://kinan.raaqim.org/#open', 'AQID').split('\n').at(-1)).toBe(
      'AQID'
    );
  });

  it('has no diacritics and no em-dashes', () => {
    const texts = [
      ...Object.values(STATUS),
      keyLabel(1, 'generated'),
      keyLabel(2, 'pasted'),
      encryptErrorMessage(new MessageTooLong({ bytes: 200, maxBytes: 190 })),
      ...(['notPem', 'pkcs1', 'unreadable', 'privateKey', 'weak'] as const).flatMap((problem) => [
        encryptErrorMessage(new InvalidKey({ problem })),
        friendKeyMessage(new InvalidKey({ problem })),
      ]),
      removeFriendQuestion('سارة'),
      shareKeyText('u', 'k'),
      shareMessageText('u', 'c'),
      ...(['notBase64', 'undecryptable'] as const).map((problem) =>
        decryptErrorMessage(new InvalidCiphertext({ problem }))
      ),
    ];
    for (const text of texts) expect(text).not.toMatch(/[\u064B-\u0652\u0670\u2014]/u);
  });
});

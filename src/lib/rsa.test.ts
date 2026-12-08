import { Effect, Exit } from 'effect';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  byteLength,
  decrypt,
  decryptWithAny,
  encrypt,
  generateKeyPair,
  importPrivateKeyPem,
  importPublicKeyPem,
  InvalidCiphertext,
  InvalidKey,
  type KeyPair,
  maxMessageBytesFor,
  MessageTooLong,
} from './rsa';
import { toPem } from './pem';

const problemOf = (text: string) => Effect.runPromise(Effect.flip(importPrivateKeyPem(text)));

const publicProblemOf = (text: string) => Effect.runPromise(Effect.flip(importPublicKeyPem(text)));

let pair: KeyPair;
let otherPair: KeyPair;

beforeAll(async () => {
  [pair, otherPair] = await Promise.all([
    Effect.runPromise(generateKeyPair()),
    Effect.runPromise(generateKeyPair()),
  ]);
});

describe('generateKeyPair', () => {
  it('makes a 2048-bit key with the public exponent 65537', () => {
    expect(pair.modulusBits).toBe(2048);
    expect(pair.publicExponent).toBe(65_537);
    expect(pair.maxMessageBytes).toBe(190);
    expect(pair.privateKeyPem).toMatch(/^-----BEGIN PRIVATE KEY-----\n/u);
    expect(pair.publicKeyPem).toMatch(/^-----BEGIN PUBLIC KEY-----\n/u);
  });

  it('makes a new key each time', () => {
    expect(otherPair.privateKeyPem).not.toBe(pair.privateKeyPem);
  });
});

describe('maxMessageBytesFor', () => {
  it('leaves room for the OAEP padding with SHA-256', () => {
    expect(maxMessageBytesFor(2048)).toBe(190);
    expect(maxMessageBytesFor(4096)).toBe(446);
  });
});

describe('importPrivateKeyPem', () => {
  it('reads a pasted key back to the same pair', async () => {
    const pasted = `  ${pair.privateKeyPem.replaceAll('\n', '\r\n')}\n\n`;
    expect(await Effect.runPromise(importPrivateKeyPem(pasted))).toEqual(pair);
  });

  it('names what is wrong with a key it cannot use', async () => {
    expect(await problemOf('hello')).toEqual(new InvalidKey({ problem: 'notPem' }));
    expect(await problemOf(pair.publicKeyPem)).toEqual(new InvalidKey({ problem: 'notPem' }));
    expect(
      await problemOf('-----BEGIN RSA PRIVATE KEY-----\nAQID\n-----END RSA PRIVATE KEY-----')
    ).toEqual(new InvalidKey({ problem: 'pkcs1' }));
    expect(await problemOf('-----BEGIN PRIVATE KEY-----\nAQID\n-----END PRIVATE KEY-----')).toEqual(
      new InvalidKey({ problem: 'unreadable' })
    );
  });
});

describe('importPublicKeyPem', () => {
  it('reads a friend key, also inside a longer shared message', async () => {
    const shared = `هذا مفتاحي العام\nhttps://kinan.raaqim.org/#send\n\n${pair.publicKeyPem}\n`;
    expect(await Effect.runPromise(importPublicKeyPem(shared))).toEqual({
      publicKeyPem: pair.publicKeyPem,
      modulusBits: 2048,
      maxMessageBytes: 190,
    });
  });

  it('names what is wrong with a key it cannot use', async () => {
    expect(await publicProblemOf('hello')).toEqual(new InvalidKey({ problem: 'notPem' }));
    expect(await publicProblemOf(pair.privateKeyPem)).toEqual(
      new InvalidKey({ problem: 'privateKey' })
    );
    expect(
      await publicProblemOf('-----BEGIN RSA PRIVATE KEY-----\nAQID\n-----END RSA PRIVATE KEY-----')
    ).toEqual(new InvalidKey({ problem: 'privateKey' }));
    expect(
      await publicProblemOf('-----BEGIN RSA PUBLIC KEY-----\nAQID\n-----END RSA PUBLIC KEY-----')
    ).toEqual(new InvalidKey({ problem: 'pkcs1' }));
    expect(
      await publicProblemOf('-----BEGIN PUBLIC KEY-----\nAQID\n-----END PUBLIC KEY-----')
    ).toEqual(new InvalidKey({ problem: 'unreadable' }));
  });

  it('refuses a key shorter than 2048 bits', async () => {
    const weak = await crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        hash: 'SHA-256',
        modulusLength: 1024,
        publicExponent: new Uint8Array([1, 0, 1]),
      },
      true,
      ['encrypt', 'decrypt']
    );
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', weak.publicKey));
    expect(await publicProblemOf(toPem('PUBLIC KEY', spki))).toEqual(
      new InvalidKey({ problem: 'weak' })
    );
  });
});

describe('encrypt and decrypt', () => {
  it('locks with a friend key so only the friend private key opens it', async () => {
    const friend = await Effect.runPromise(importPublicKeyPem(otherPair.publicKeyPem));
    const ciphertext = await Effect.runPromise(encrypt(friend, 'سر بيننا'));
    expect(await Effect.runPromise(decrypt(otherPair, ciphertext))).toBe('سر بيننا');
    expect(await Effect.runPromise(Effect.flip(decrypt(pair, ciphertext)))).toEqual(
      new InvalidCiphertext({ problem: 'undecryptable' })
    );
  });

  it('opens with whichever of the keys it was locked for', async () => {
    const ciphertext = await Effect.runPromise(encrypt(otherPair, 'secret'));
    expect(await Effect.runPromise(decryptWithAny([pair, otherPair], ciphertext))).toBe('secret');
    expect(await Effect.runPromise(Effect.flip(decryptWithAny([pair], ciphertext)))).toEqual(
      new InvalidCiphertext({ problem: 'undecryptable' })
    );
    expect(
      await Effect.runPromise(Effect.flip(decryptWithAny([pair, otherPair], 'not base64!')))
    ).toEqual(new InvalidCiphertext({ problem: 'notBase64' }));
  });

  it('decrypts what it encrypted, Arabic included', async () => {
    const message = 'السلام عليكم, hello';
    const ciphertext = await Effect.runPromise(encrypt(pair, message));
    expect(await Effect.runPromise(decrypt(pair, ciphertext))).toBe(message);
  });

  it('gives a new ciphertext each time, because OAEP adds randomness', async () => {
    const first = await Effect.runPromise(encrypt(pair, 'same'));
    const second = await Effect.runPromise(encrypt(pair, 'same'));
    expect(first).not.toBe(second);
  });

  it('accepts a message of exactly the longest length', async () => {
    const longest = 'a'.repeat(pair.maxMessageBytes);
    const ciphertext = await Effect.runPromise(encrypt(pair, longest));
    expect(await Effect.runPromise(decrypt(pair, ciphertext))).toBe(longest);
  });

  it('refuses a message one byte too long, counting bytes, not letters', async () => {
    const tooLong = 'س'.repeat(pair.maxMessageBytes / 2 + 1);
    expect(byteLength(tooLong)).toBe(pair.maxMessageBytes + 2);
    expect(await Effect.runPromise(Effect.flip(encrypt(pair, tooLong)))).toEqual(
      new MessageTooLong({ bytes: pair.maxMessageBytes + 2, maxBytes: pair.maxMessageBytes })
    );
  });

  it('cannot decrypt with another private key', async () => {
    const ciphertext = await Effect.runPromise(encrypt(pair, 'secret'));
    expect(await Effect.runPromise(Effect.flip(decrypt(otherPair, ciphertext)))).toEqual(
      new InvalidCiphertext({ problem: 'undecryptable' })
    );
  });

  it('refuses a ciphertext that is not base64', async () => {
    expect(await Effect.runPromise(Effect.flip(decrypt(pair, 'not base64!')))).toEqual(
      new InvalidCiphertext({ problem: 'notBase64' })
    );
  });

  it('refuses a ciphertext someone changed', async () => {
    const ciphertext = await Effect.runPromise(encrypt(pair, 'secret'));
    const changed = `${ciphertext.startsWith('A') ? 'B' : 'A'}${ciphertext.slice(1)}`;
    expect(Exit.isFailure(await Effect.runPromiseExit(decrypt(pair, changed)))).toBe(true);
  });
});

import { Effect, Exit } from 'effect';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  byteLength,
  decrypt,
  encrypt,
  generateKeyPair,
  importPrivateKeyPem,
  InvalidCiphertext,
  InvalidKey,
  type KeyPair,
  maxMessageBytesFor,
  MessageTooLong,
} from './rsa';

const problemOf = (text: string) => Effect.runPromise(Effect.flip(importPrivateKeyPem(text)));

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

describe('encrypt and decrypt', () => {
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

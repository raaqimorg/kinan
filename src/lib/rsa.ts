import { type Array as Arr, Data, Effect, Option } from 'effect';
import {
  base64ToBytes,
  bytesToBase64,
  fromPem,
  hasPrivateKey,
  isPkcs1PrivateKey,
  isPkcs1PublicKey,
  toPem,
} from './pem';

export const MODULUS_BITS = 2048;
const PUBLIC_EXPONENT_BYTES = new Uint8Array([1, 0, 1]);
const HASH_BYTES = 32;
const ALGORITHM = { name: 'RSA-OAEP', hash: 'SHA-256' } as const;

export type PublicKey = {
  readonly publicKeyPem: string;
  readonly modulusBits: number;
  readonly maxMessageBytes: number;
};

export type KeyPair = PublicKey & {
  readonly privateKeyPem: string;
  readonly publicExponent: number;
};

export type KeyProblem = 'notPem' | 'pkcs1' | 'unreadable' | 'privateKey' | 'weak';

export class InvalidKey extends Data.TaggedError('InvalidKey')<{
  readonly problem: KeyProblem;
}> {}

export class GenerateFailed extends Data.TaggedError('GenerateFailed')<{
  readonly cause: unknown;
}> {}

export class MessageTooLong extends Data.TaggedError('MessageTooLong')<{
  readonly bytes: number;
  readonly maxBytes: number;
}> {}

export type CiphertextProblem = 'notBase64' | 'undecryptable';

export class InvalidCiphertext extends Data.TaggedError('InvalidCiphertext')<{
  readonly problem: CiphertextProblem;
}> {}

const unreadableKey = (): InvalidKey => new InvalidKey({ problem: 'unreadable' });

const undecryptable = (): InvalidCiphertext => new InvalidCiphertext({ problem: 'undecryptable' });

export const byteLength = (message: string): number => new TextEncoder().encode(message).length;

export const maxMessageBytesFor = (modulusBits: number): number =>
  modulusBits / 8 - 2 * HASH_BYTES - 2;

const base64UrlToBytes = (text: string): Option.Option<Uint8Array> =>
  base64ToBytes(
    text
      .replaceAll('-', '+')
      .replaceAll('_', '/')
      .padEnd(Math.ceil(text.length / 4) * 4, '=')
  );

const bytesToNumber = (bytes: Uint8Array): number =>
  bytes.reduce((value, byte) => value * 256 + byte, 0);

const pairFromPrivateKey = (privateKey: CryptoKey): Effect.Effect<KeyPair, InvalidKey> =>
  Effect.gen(function* () {
    const pkcs8 = yield* Effect.tryPromise({
      try: () => crypto.subtle.exportKey('pkcs8', privateKey),
      catch: unreadableKey,
    });
    const jwk = yield* Effect.tryPromise({
      try: () => crypto.subtle.exportKey('jwk', privateKey),
      catch: unreadableKey,
    });
    const { n, e } = jwk;
    const modulus = Option.flatMap(Option.fromNullishOr(n), base64UrlToBytes);
    const exponent = Option.flatMap(Option.fromNullishOr(e), base64UrlToBytes);
    if (n === undefined || e === undefined || Option.isNone(modulus) || Option.isNone(exponent)) {
      return yield* Effect.fail(unreadableKey());
    }
    const publicKey = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.importKey('jwk', { kty: 'RSA', n, e, ext: true }, ALGORITHM, true, [
          'encrypt',
        ]),
      catch: unreadableKey,
    });
    const spki = yield* Effect.tryPromise({
      try: () => crypto.subtle.exportKey('spki', publicKey),
      catch: unreadableKey,
    });
    const modulusBits = modulus.value.length * 8;
    return {
      privateKeyPem: toPem('PRIVATE KEY', new Uint8Array(pkcs8)),
      publicKeyPem: toPem('PUBLIC KEY', new Uint8Array(spki)),
      modulusBits,
      publicExponent: bytesToNumber(exponent.value),
      maxMessageBytes: maxMessageBytesFor(modulusBits),
    };
  });

export const generateKeyPair = (): Effect.Effect<KeyPair, GenerateFailed> =>
  Effect.tryPromise({
    try: () =>
      crypto.subtle.generateKey(
        { ...ALGORITHM, modulusLength: MODULUS_BITS, publicExponent: PUBLIC_EXPONENT_BYTES },
        true,
        ['encrypt', 'decrypt']
      ),
    catch: (cause) => new GenerateFailed({ cause }),
  }).pipe(
    Effect.flatMap((keys) => pairFromPrivateKey(keys.privateKey)),
    Effect.mapError((cause) => new GenerateFailed({ cause }))
  );

export const importPrivateKeyPem = (text: string): Effect.Effect<KeyPair, InvalidKey> =>
  Option.match(fromPem('PRIVATE KEY', text), {
    onNone: () =>
      Effect.fail(new InvalidKey({ problem: isPkcs1PrivateKey(text) ? 'pkcs1' : 'notPem' })),
    onSome: (pkcs8) =>
      Effect.tryPromise({
        try: () => crypto.subtle.importKey('pkcs8', pkcs8, ALGORITHM, true, ['decrypt']),
        catch: unreadableKey,
      }).pipe(Effect.flatMap(pairFromPrivateKey)),
  });

const publicKeyProblem = (text: string): KeyProblem => {
  if (hasPrivateKey(text)) return 'privateKey';
  if (isPkcs1PublicKey(text)) return 'pkcs1';
  return 'notPem';
};

export const importPublicKeyPem = (text: string): Effect.Effect<PublicKey, InvalidKey> =>
  Option.match(fromPem('PUBLIC KEY', text), {
    onNone: () => Effect.fail(new InvalidKey({ problem: publicKeyProblem(text) })),
    onSome: (spki) =>
      Effect.gen(function* () {
        const publicKey = yield* Effect.tryPromise({
          try: () => crypto.subtle.importKey('spki', spki, ALGORITHM, true, ['encrypt']),
          catch: unreadableKey,
        });
        const jwk = yield* Effect.tryPromise({
          try: () => crypto.subtle.exportKey('jwk', publicKey),
          catch: unreadableKey,
        });
        const modulus = Option.flatMap(Option.fromNullishOr(jwk.n), base64UrlToBytes);
        if (Option.isNone(modulus)) return yield* Effect.fail(unreadableKey());
        const modulusBits = modulus.value.length * 8;
        if (modulusBits < MODULUS_BITS) {
          return yield* Effect.fail(new InvalidKey({ problem: 'weak' }));
        }
        const exported = yield* Effect.tryPromise({
          try: () => crypto.subtle.exportKey('spki', publicKey),
          catch: unreadableKey,
        });
        return {
          publicKeyPem: toPem('PUBLIC KEY', new Uint8Array(exported)),
          modulusBits,
          maxMessageBytes: maxMessageBytesFor(modulusBits),
        };
      }),
  });

const importPublicKey = (recipient: PublicKey): Effect.Effect<CryptoKey, InvalidKey> =>
  Option.match(fromPem('PUBLIC KEY', recipient.publicKeyPem), {
    onNone: () => Effect.fail(unreadableKey()),
    onSome: (spki) =>
      Effect.tryPromise({
        try: () => crypto.subtle.importKey('spki', spki, ALGORITHM, false, ['encrypt']),
        catch: unreadableKey,
      }),
  });

const importPrivateKey = (pair: KeyPair): Effect.Effect<CryptoKey, InvalidKey> =>
  Option.match(fromPem('PRIVATE KEY', pair.privateKeyPem), {
    onNone: () => Effect.fail(unreadableKey()),
    onSome: (pkcs8) =>
      Effect.tryPromise({
        try: () => crypto.subtle.importKey('pkcs8', pkcs8, ALGORITHM, false, ['decrypt']),
        catch: unreadableKey,
      }),
  });

export const encrypt = (
  recipient: PublicKey,
  message: string
): Effect.Effect<string, MessageTooLong | InvalidKey> =>
  Effect.gen(function* () {
    const plaintext = new TextEncoder().encode(message);
    if (plaintext.length > recipient.maxMessageBytes) {
      return yield* Effect.fail(
        new MessageTooLong({ bytes: plaintext.length, maxBytes: recipient.maxMessageBytes })
      );
    }
    const publicKey = yield* importPublicKey(recipient);
    const ciphertext = yield* Effect.tryPromise({
      try: () => crypto.subtle.encrypt(ALGORITHM, publicKey, plaintext),
      catch: unreadableKey,
    });
    return bytesToBase64(new Uint8Array(ciphertext));
  });

export const decrypt = (
  pair: KeyPair,
  ciphertextBase64: string
): Effect.Effect<string, InvalidCiphertext | InvalidKey> =>
  Effect.gen(function* () {
    const ciphertext = base64ToBytes(ciphertextBase64);
    if (Option.isNone(ciphertext)) {
      return yield* Effect.fail(new InvalidCiphertext({ problem: 'notBase64' }));
    }
    const privateKey = yield* importPrivateKey(pair);
    const plaintext = yield* Effect.tryPromise({
      try: () => crypto.subtle.decrypt(ALGORITHM, privateKey, ciphertext.value),
      catch: undecryptable,
    });
    return yield* Effect.try({
      try: () => new TextDecoder('utf-8', { fatal: true }).decode(plaintext),
      catch: undecryptable,
    });
  });

export const decryptWithAny = (
  pairs: Arr.NonEmptyReadonlyArray<KeyPair>,
  ciphertextBase64: string
): Effect.Effect<string, InvalidCiphertext | InvalidKey> =>
  Effect.firstSuccessOf(pairs.map((pair) => decrypt(pair, ciphertextBase64)));

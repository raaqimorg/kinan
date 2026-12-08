import { Option } from 'effect';

export type PemLabel = 'PRIVATE KEY' | 'PUBLIC KEY';

const LINE_LENGTH = 64;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCodePoint(byte);
  return btoa(binary);
};

export const base64ToBytes = (text: string): Option.Option<Uint8Array<ArrayBuffer>> => {
  const compact = text.replaceAll(/\s/gu, '');
  if (compact.length === 0 || !BASE64_PATTERN.test(compact)) return Option.none();
  return Option.some(Uint8Array.from(atob(compact), (char) => char.codePointAt(0) ?? 0));
};

export const toPem = (label: PemLabel, bytes: Uint8Array): string => {
  const body = bytesToBase64(bytes);
  const lines = Array.from({ length: Math.ceil(body.length / LINE_LENGTH) }, (_, index) =>
    body.slice(index * LINE_LENGTH, (index + 1) * LINE_LENGTH)
  );
  return [`-----BEGIN ${label}-----`, ...lines, `-----END ${label}-----`].join('\n');
};

export const fromPem = (label: PemLabel, text: string): Option.Option<Uint8Array<ArrayBuffer>> => {
  const match = new RegExp(`-----BEGIN ${label}-----([^-]*)-----END ${label}-----`, 'u').exec(text);
  return Option.flatMap(Option.fromNullishOr(match?.[1]), base64ToBytes);
};

export const isPkcs1PrivateKey = (text: string): boolean =>
  text.includes('-----BEGIN RSA PRIVATE KEY-----');

export const isPkcs1PublicKey = (text: string): boolean =>
  text.includes('-----BEGIN RSA PUBLIC KEY-----');

export const hasPrivateKey = (text: string): boolean => text.includes('PRIVATE KEY-----');

const BASE64_LINE = /^[A-Za-z0-9+/]+={0,2}$/u;

export const findBase64 = (text: string): string => {
  let longest = '';
  let current = '';
  for (const line of text.split('\n').map((part) => part.trim())) {
    current = BASE64_LINE.test(line) ? current + line : '';
    if (current.length > longest.length) longest = current;
  }
  return longest === '' ? text : longest;
};

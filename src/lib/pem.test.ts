import { Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, fromPem, isPkcs1PrivateKey, toPem } from './pem';

const everyByte = Uint8Array.from({ length: 256 }, (_, index) => index);

describe('base64', () => {
  it('reads back every byte it wrote', () => {
    expect(base64ToBytes(bytesToBase64(everyByte))).toEqual(Option.some(everyByte));
  });

  it('ignores whitespace and line breaks', () => {
    expect(base64ToBytes(' AQI\r\nD ')).toEqual(Option.some(new Uint8Array([1, 2, 3])));
  });

  it('refuses text that is not base64', () => {
    expect(base64ToBytes('')).toEqual(Option.none());
    expect(base64ToBytes('not base64!')).toEqual(Option.none());
    expect(base64ToBytes('AQI')).toEqual(Option.none());
    expect(base64ToBytes('A===')).toEqual(Option.none());
  });
});

describe('PEM', () => {
  it('wraps the body at 64 characters between its labels', () => {
    const pem = toPem('PUBLIC KEY', everyByte);
    const lines = pem.split('\n');
    expect(lines.at(0)).toBe('-----BEGIN PUBLIC KEY-----');
    expect(lines.at(-1)).toBe('-----END PUBLIC KEY-----');
    expect(lines.slice(1, -1).every((line) => line.length <= 64)).toBe(true);
    expect(fromPem('PUBLIC KEY', pem)).toEqual(Option.some(everyByte));
  });

  it('finds the block inside other text', () => {
    const pem = toPem('PRIVATE KEY', everyByte);
    expect(fromPem('PRIVATE KEY', `my key:\r\n${pem.replaceAll('\n', '\r\n')}\n`)).toEqual(
      Option.some(everyByte)
    );
  });

  it('refuses a block with another label', () => {
    expect(fromPem('PRIVATE KEY', toPem('PUBLIC KEY', everyByte))).toEqual(Option.none());
  });

  it('tells a PKCS #1 private key apart', () => {
    expect(isPkcs1PrivateKey('-----BEGIN RSA PRIVATE KEY-----\nAQID\n')).toBe(true);
    expect(isPkcs1PrivateKey(toPem('PRIVATE KEY', everyByte))).toBe(false);
  });
});

import { Effect, Option } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decodeSavedKeyring,
  encodeSavedKeyring,
  KEYRING_KEY,
  loadSavedKeyring,
  pruneStorage,
  saveKeyring,
  type SavedKeyring,
} from './storage';

type FakeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> & {
  readonly keys: () => ReadonlyArray<string>;
};

const fakeStorage = (initial: Readonly<Record<string, string>> = {}): FakeStorage => {
  const valuesByKey = new Map(Object.entries(initial));
  return {
    getItem: (key) => valuesByKey.get(key) ?? null,
    setItem: (key, value) => {
      valuesByKey.set(key, value);
    },
    removeItem: (key) => {
      valuesByKey.delete(key);
    },
    key: (index) => [...valuesByKey.keys()].at(index) ?? null,
    get length() {
      return valuesByKey.size;
    },
    keys: () => [...valuesByKey.keys()],
  };
};

const blockedStorage = new Proxy(
  {},
  {
    get: () => {
      throw new DOMException('blocked', 'SecurityError');
    },
  }
);

const saved: SavedKeyring = {
  version: 2,
  selectedId: 'one',
  keys: [{ id: 'one', source: 'generated', privateKeyPem: '-----BEGIN PRIVATE KEY-----' }],
  selectedFriendId: 'sara',
  friends: [{ id: 'sara', name: 'سارة', publicKeyPem: '-----BEGIN PUBLIC KEY-----' }],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('decodeSavedKeyring', () => {
  it('reads back what it wrote', () => {
    expect(decodeSavedKeyring(encodeSavedKeyring(saved))).toEqual(Option.some(saved));
  });

  it('drops fields it does not know', () => {
    const extra = JSON.stringify({ ...saved, theme: 'dark' });
    expect(decodeSavedKeyring(extra)).toEqual(Option.some(saved));
  });

  it('refuses anything else', () => {
    for (const text of [
      '',
      'not json',
      'null',
      '[]',
      JSON.stringify({ ...saved, version: 1 }),
      JSON.stringify({ ...saved, version: '2' }),
      JSON.stringify({ ...saved, keys: 'none' }),
      JSON.stringify({ ...saved, keys: [{ id: '', source: 'generated', privateKeyPem: 'x' }] }),
      JSON.stringify({ ...saved, keys: [{ id: 'one', source: 'stolen', privateKeyPem: 'x' }] }),
      JSON.stringify({ ...saved, friends: [{ id: 'sara', name: '', publicKeyPem: 'x' }] }),
      JSON.stringify({ ...saved, friends: undefined }),
      JSON.stringify({ version: 2, keys: [] }),
    ]) {
      expect(decodeSavedKeyring(text)).toEqual(Option.none());
    }
  });
});

describe('loadSavedKeyring', () => {
  it('reads back what was saved', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    Effect.runSync(saveKeyring(saved));
    expect(Effect.runSync(loadSavedKeyring())).toEqual(Option.some(saved));
  });

  it('reads nothing when nothing was saved', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(Effect.runSync(loadSavedKeyring())).toEqual(Option.none());
  });

  it('deletes a saved value it cannot read', () => {
    const storage = fakeStorage({ [KEYRING_KEY]: '{"version":0}' });
    vi.stubGlobal('localStorage', storage);
    expect(Effect.runSync(loadSavedKeyring())).toEqual(Option.none());
    expect(storage.keys()).toEqual([]);
  });

  it('reads nothing and saves quietly when the browser blocks storage', () => {
    vi.stubGlobal('localStorage', blockedStorage);
    expect(() => {
      Effect.runSync(saveKeyring(saved));
      Effect.runSync(pruneStorage());
    }).not.toThrow();
    expect(Effect.runSync(loadSavedKeyring())).toEqual(Option.none());
  });
});

describe('pruneStorage', () => {
  it('deletes every other key of this app, and nothing of other apps', () => {
    const storage = fakeStorage({
      'kinan.privateKey': 'old',
      [KEYRING_KEY]: 'current',
      'kinan.keyring.v0': 'old',
      'other.app': 'theirs',
    });
    vi.stubGlobal('localStorage', storage);
    Effect.runSync(pruneStorage());
    expect(storage.keys()).toEqual([KEYRING_KEY, 'other.app']);
  });
});

import { Effect, Option } from 'effect';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addKey,
  type KeyEntry,
  type Keyring,
  newEntry,
  restoreKeyring,
  selectedEntry,
  selectKey,
  toSaved,
} from './keyring';
import { generateKeyPair } from './rsa';
import type { SavedKeyring } from './storage';

let first: KeyEntry;
let second: KeyEntry;
let keyring: Keyring;

beforeAll(async () => {
  const [firstPair, secondPair] = await Promise.all([
    Effect.runPromise(generateKeyPair()),
    Effect.runPromise(generateKeyPair()),
  ]);
  first = newEntry('generated', firstPair);
  second = newEntry('pasted', secondPair);
  keyring = { entries: [first, second], selectedId: first.id };
});

describe('selectKey', () => {
  it('selects a key on the list', () => {
    expect(selectedEntry(selectKey(keyring, second.id))).toBe(second);
  });

  it('keeps the selection for an unknown id', () => {
    expect(selectKey(keyring, 'unknown')).toBe(keyring);
  });

  it('falls back to the first key when the selected id is gone', () => {
    expect(selectedEntry({ ...keyring, selectedId: 'gone' })).toBe(first);
  });
});

describe('addKey', () => {
  it('adds a new key at the end and selects it', () => {
    const single: Keyring = { entries: [first], selectedId: first.id };
    expect(addKey(single, second)).toEqual({ entries: [first, second], selectedId: second.id });
  });

  it('selects the known key instead of adding the same key twice', () => {
    const again = newEntry('pasted', first.pair);
    expect(addKey({ ...keyring, selectedId: second.id }, again)).toEqual(keyring);
  });
});

describe('restoreKeyring', () => {
  it('restores the saved keys and the selection', async () => {
    const saved = toSaved({ ...keyring, selectedId: second.id });
    expect(await Effect.runPromise(restoreKeyring(Option.some(saved)))).toEqual({
      ...keyring,
      selectedId: second.id,
    });
  });

  it('drops a key it cannot read, a repeated id, and a repeated key', async () => {
    const saved: SavedKeyring = {
      ...toSaved(keyring),
      keys: [
        { id: 'broken', source: 'pasted', privateKeyPem: 'not a key' },
        ...toSaved(keyring).keys,
        { id: first.id, source: 'pasted', privateKeyPem: second.pair.privateKeyPem },
        { id: 'copy', source: 'pasted', privateKeyPem: first.pair.privateKeyPem },
      ],
    };
    expect(await Effect.runPromise(restoreKeyring(Option.some(saved)))).toEqual(keyring);
  });

  it('selects the first key when the saved selection is gone', async () => {
    const saved = { ...toSaved(keyring), selectedId: 'gone' };
    expect((await Effect.runPromise(restoreKeyring(Option.some(saved)))).selectedId).toBe(first.id);
  });

  it('generates a key when nothing usable was saved', async () => {
    const saved: SavedKeyring = {
      ...toSaved(keyring),
      keys: [{ id: 'broken', source: 'pasted', privateKeyPem: 'not a key' }],
    };
    for (const restored of await Promise.all([
      Effect.runPromise(restoreKeyring(Option.none())),
      Effect.runPromise(restoreKeyring(Option.some(saved))),
    ])) {
      const entry = selectedEntry(restored);
      expect(restored.entries).toHaveLength(1);
      expect(entry.source).toBe('generated');
      expect(entry.pair.modulusBits).toBe(2048);
    }
  });
});

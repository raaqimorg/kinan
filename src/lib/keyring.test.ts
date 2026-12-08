import { Effect, Option } from 'effect';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addFriend,
  addKey,
  type Friend,
  type KeyEntry,
  type Keyring,
  newEntry,
  newFriend,
  removeFriend,
  restoreKeyring,
  selectedEntry,
  selectedFriend,
  selectFriend,
  selectKey,
  toSaved,
} from './keyring';
import { generateKeyPair, importPublicKeyPem } from './rsa';
import type { SavedKeyring } from './storage';

let first: KeyEntry;
let second: KeyEntry;
let sara: Friend;
let omar: Friend;
let keyring: Keyring;

beforeAll(async () => {
  const [firstPair, secondPair] = await Promise.all([
    Effect.runPromise(generateKeyPair()),
    Effect.runPromise(generateKeyPair()),
  ]);
  first = newEntry('generated', firstPair);
  second = newEntry('pasted', secondPair);
  const [saraKey, omarKey] = await Promise.all([
    Effect.runPromise(importPublicKeyPem(firstPair.publicKeyPem)),
    Effect.runPromise(importPublicKeyPem(secondPair.publicKeyPem)),
  ]);
  sara = newFriend('  سارة ', saraKey);
  omar = newFriend('عمر', omarKey);
  keyring = {
    entries: [first, second],
    selectedId: first.id,
    friends: [sara, omar],
    selectedFriendId: sara.id,
  };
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
    const single: Keyring = { ...keyring, entries: [first], selectedId: first.id };
    expect(addKey(single, second)).toEqual({
      ...keyring,
      entries: [first, second],
      selectedId: second.id,
    });
  });

  it('selects the known key instead of adding the same key twice', () => {
    const again = newEntry('pasted', first.pair);
    expect(addKey({ ...keyring, selectedId: second.id }, again)).toEqual(keyring);
  });
});

describe('friends', () => {
  it('trims the name', () => {
    expect(sara.name).toBe('سارة');
  });

  it('selects a friend on the list, and keeps the selection for an unknown id', () => {
    expect(selectedFriend(selectFriend(keyring, omar.id))).toEqual(Option.some(omar));
    expect(selectFriend(keyring, 'unknown')).toBe(keyring);
  });

  it('falls back to the first friend, and to none when there is no friend', () => {
    expect(selectedFriend({ ...keyring, selectedFriendId: 'gone' })).toEqual(Option.some(sara));
    expect(selectedFriend({ ...keyring, friends: [] })).toEqual(Option.none());
  });

  it('adds a new friend at the end and selects them', () => {
    const alone: Keyring = { ...keyring, friends: [sara] };
    expect(addFriend(alone, omar)).toEqual({ ...keyring, selectedFriendId: omar.id });
  });

  it('selects the known friend instead of adding the same key twice', () => {
    const again = newFriend('سارة الثانية', sara.key);
    expect(addFriend({ ...keyring, selectedFriendId: omar.id }, again)).toEqual(keyring);
  });

  it('removes a friend', () => {
    expect(removeFriend(keyring, sara.id).friends).toEqual([omar]);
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

  it('drops a friend it cannot read, a repeated id, and a repeated key', async () => {
    const saved: SavedKeyring = {
      ...toSaved(keyring),
      friends: [
        { id: 'broken', name: 'x', publicKeyPem: 'not a key' },
        { id: 'secret', name: 'y', publicKeyPem: first.pair.privateKeyPem },
        ...toSaved(keyring).friends,
        { id: sara.id, name: 'z', publicKeyPem: omar.key.publicKeyPem },
        { id: 'copy', name: 'w', publicKeyPem: sara.key.publicKeyPem },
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

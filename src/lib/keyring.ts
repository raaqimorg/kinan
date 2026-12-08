import { Array as Arr, Effect, Option } from 'effect';
import {
  type GenerateFailed,
  generateKeyPair,
  importPrivateKeyPem,
  importPublicKeyPem,
  type KeyPair,
  type PublicKey,
} from './rsa';
import { KEYRING_VERSION, type KeySource, type SavedKeyring } from './storage';

export type KeyEntry = {
  readonly id: string;
  readonly source: KeySource;
  readonly pair: KeyPair;
};

export type Friend = {
  readonly id: string;
  readonly name: string;
  readonly key: PublicKey;
};

export type Keyring = {
  readonly entries: Arr.NonEmptyReadonlyArray<KeyEntry>;
  readonly selectedId: string;
  readonly friends: ReadonlyArray<Friend>;
  readonly selectedFriendId: string;
};

export const newEntry = (source: KeySource, pair: KeyPair): KeyEntry => ({
  id: crypto.randomUUID(),
  source,
  pair,
});

export const newFriend = (name: string, key: PublicKey): Friend => ({
  id: crypto.randomUUID(),
  name: name.trim(),
  key,
});

export const selectedEntry = (keyring: Keyring): KeyEntry =>
  Option.getOrElse(
    Arr.findFirst(keyring.entries, (entry) => entry.id === keyring.selectedId),
    () => Arr.headNonEmpty(keyring.entries)
  );

export const selectKey = (keyring: Keyring, id: string): Keyring =>
  keyring.entries.some((entry) => entry.id === id) ? { ...keyring, selectedId: id } : keyring;

export const addKey = (keyring: Keyring, entry: KeyEntry): Keyring =>
  Option.match(
    Arr.findFirst(
      keyring.entries,
      (known) => known.pair.privateKeyPem === entry.pair.privateKeyPem
    ),
    {
      onNone: () => ({
        ...keyring,
        entries: Arr.append(keyring.entries, entry),
        selectedId: entry.id,
      }),
      onSome: (known) => ({ ...keyring, selectedId: known.id }),
    }
  );

export const selectedFriend = (keyring: Keyring): Option.Option<Friend> =>
  Option.orElse(
    Arr.findFirst(keyring.friends, (friend) => friend.id === keyring.selectedFriendId),
    () => Arr.head(keyring.friends)
  );

export const selectFriend = (keyring: Keyring, id: string): Keyring =>
  keyring.friends.some((friend) => friend.id === id)
    ? { ...keyring, selectedFriendId: id }
    : keyring;

export const addFriend = (keyring: Keyring, friend: Friend): Keyring =>
  Option.match(
    Arr.findFirst(keyring.friends, (known) => known.key.publicKeyPem === friend.key.publicKeyPem),
    {
      onNone: () => ({
        ...keyring,
        friends: Arr.append(keyring.friends, friend),
        selectedFriendId: friend.id,
      }),
      onSome: (known) => ({ ...keyring, selectedFriendId: known.id }),
    }
  );

export const removeFriend = (keyring: Keyring, id: string): Keyring => ({
  ...keyring,
  friends: keyring.friends.filter((friend) => friend.id !== id),
});

export const toSaved = (keyring: Keyring): SavedKeyring => ({
  version: KEYRING_VERSION,
  selectedId: keyring.selectedId,
  keys: keyring.entries.map((entry) => ({
    id: entry.id,
    source: entry.source,
    privateKeyPem: entry.pair.privateKeyPem,
  })),
  selectedFriendId: keyring.selectedFriendId,
  friends: keyring.friends.map((friend) => ({
    id: friend.id,
    name: friend.name,
    publicKeyPem: friend.key.publicKeyPem,
  })),
});

const restoreFriends = (saved: Option.Option<SavedKeyring>): Effect.Effect<ReadonlyArray<Friend>> =>
  Effect.forEach(
    Option.match(saved, { onNone: () => [], onSome: ({ friends }) => friends }),
    (friend) =>
      importPublicKeyPem(friend.publicKeyPem).pipe(
        Effect.map((key): Friend => ({ id: friend.id, name: friend.name, key })),
        Effect.option
      )
  ).pipe(
    Effect.map((imported) =>
      Arr.dedupeWith(
        Arr.getSomes(imported),
        (first, second) =>
          first.id === second.id || first.key.publicKeyPem === second.key.publicKeyPem
      )
    )
  );

export const restoreKeyring = (
  saved: Option.Option<SavedKeyring>
): Effect.Effect<Keyring, GenerateFailed> =>
  Effect.gen(function* () {
    const savedKeys = Option.match(saved, { onNone: () => [], onSome: ({ keys }) => keys });
    const imported = yield* Effect.forEach(savedKeys, (key) =>
      importPrivateKeyPem(key.privateKeyPem).pipe(
        Effect.map((pair): KeyEntry => ({ id: key.id, source: key.source, pair })),
        Effect.option
      )
    );
    const entries = Arr.dedupeWith(
      Arr.getSomes(imported),
      (first, second) =>
        first.id === second.id || first.pair.privateKeyPem === second.pair.privateKeyPem
    );
    const friends = yield* restoreFriends(saved);
    const selectedFriendId = Option.match(saved, {
      onNone: () => '',
      onSome: (record) => record.selectedFriendId,
    });
    if (Arr.isReadonlyArrayNonEmpty(entries)) {
      const restored: Keyring = {
        entries,
        selectedId: Arr.headNonEmpty(entries).id,
        friends,
        selectedFriendId,
      };
      return Option.match(saved, {
        onNone: () => restored,
        onSome: ({ selectedId }) => selectKey(restored, selectedId),
      });
    }
    const first = newEntry('generated', yield* generateKeyPair());
    return { entries: [first], selectedId: first.id, friends, selectedFriendId };
  });

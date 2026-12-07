import { Array as Arr, Effect, Option } from 'effect';
import { type GenerateFailed, generateKeyPair, importPrivateKeyPem, type KeyPair } from './rsa';
import { KEYRING_VERSION, type KeySource, type SavedKeyring } from './storage';

export type KeyEntry = {
  readonly id: string;
  readonly source: KeySource;
  readonly pair: KeyPair;
};

export type Keyring = {
  readonly entries: Arr.NonEmptyReadonlyArray<KeyEntry>;
  readonly selectedId: string;
};

export const newEntry = (source: KeySource, pair: KeyPair): KeyEntry => ({
  id: crypto.randomUUID(),
  source,
  pair,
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
      onNone: () => ({ entries: Arr.append(keyring.entries, entry), selectedId: entry.id }),
      onSome: (known) => ({ ...keyring, selectedId: known.id }),
    }
  );

export const toSaved = (keyring: Keyring): SavedKeyring => ({
  version: KEYRING_VERSION,
  selectedId: keyring.selectedId,
  keys: keyring.entries.map((entry) => ({
    id: entry.id,
    source: entry.source,
    privateKeyPem: entry.pair.privateKeyPem,
  })),
});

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
    if (Arr.isReadonlyArrayNonEmpty(entries)) {
      const restored: Keyring = { entries, selectedId: Arr.headNonEmpty(entries).id };
      return Option.match(saved, {
        onNone: () => restored,
        onSome: ({ selectedId }) => selectKey(restored, selectedId),
      });
    }
    const first = newEntry('generated', yield* generateKeyPair());
    return { entries: [first], selectedId: first.id };
  });

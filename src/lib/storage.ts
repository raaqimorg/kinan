import { Effect, Option, Schema } from 'effect';

export const STORAGE_PREFIX = 'kinan.';
export const KEYRING_KEY = `${STORAGE_PREFIX}keyring`;
export const KEYRING_VERSION = 2;

export const KeySourceSchema = Schema.Literals(['generated', 'pasted']);
export type KeySource = typeof KeySourceSchema.Type;

export const SavedKeySchema = Schema.Struct({
  id: Schema.NonEmptyString,
  source: KeySourceSchema,
  privateKeyPem: Schema.NonEmptyString,
});
export type SavedKey = typeof SavedKeySchema.Type;

export const SavedFriendSchema = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  publicKeyPem: Schema.NonEmptyString,
});
export type SavedFriend = typeof SavedFriendSchema.Type;

export const SavedKeyringSchema = Schema.Struct({
  version: Schema.Literal(KEYRING_VERSION),
  selectedId: Schema.String,
  keys: Schema.Array(SavedKeySchema),
  selectedFriendId: Schema.String,
  friends: Schema.Array(SavedFriendSchema),
});
export type SavedKeyring = typeof SavedKeyringSchema.Type;

const SavedKeyringJsonSchema = Schema.fromJsonString(SavedKeyringSchema);

export const decodeSavedKeyring = (text: string): Option.Option<SavedKeyring> =>
  Schema.decodeUnknownOption(SavedKeyringJsonSchema)(text);

export const encodeSavedKeyring = (saved: SavedKeyring): string =>
  Schema.encodeSync(SavedKeyringJsonSchema)(saved);

const removeKey = (key: string): Effect.Effect<void> =>
  Effect.try(() => {
    localStorage.removeItem(key);
  }).pipe(Effect.ignore);

export const pruneStorage = (): Effect.Effect<void> =>
  Effect.try(() =>
    Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
      (key): key is string => key !== null && key.startsWith(STORAGE_PREFIX) && key !== KEYRING_KEY
    )
  ).pipe(
    Effect.flatMap((staleKeys) => Effect.forEach(staleKeys, removeKey, { discard: true })),
    Effect.ignore
  );

export const loadSavedKeyring = (): Effect.Effect<Option.Option<SavedKeyring>> =>
  Effect.gen(function* () {
    const text = yield* Effect.try(() => localStorage.getItem(KEYRING_KEY)).pipe(
      Effect.map(Option.fromNullishOr),
      Effect.orElseSucceed(() => Option.none<string>())
    );
    if (Option.isNone(text)) return Option.none();
    const saved = decodeSavedKeyring(text.value);
    if (Option.isNone(saved)) yield* removeKey(KEYRING_KEY);
    return saved;
  });

export const saveKeyring = (saved: SavedKeyring): Effect.Effect<void> =>
  Effect.try(() => {
    localStorage.setItem(KEYRING_KEY, encodeSavedKeyring(saved));
  }).pipe(Effect.ignore);

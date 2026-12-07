# Kinan Agent Guidelines

Kinan (كنان) is a static Arabic page that teaches RSA: it makes a key pair on the first visit, keeps a list of generated and pasted private keys in `localStorage`, and encrypts and decrypts short messages with the chosen key. Astro builds it: no server, no client framework, and one client script, written in [Effect](https://effect.website). The browser's Web Crypto API does all the cryptography.

## Layout

- `src/lib/rsa.ts`: RSA-OAEP with SHA-256 through `crypto.subtle`, as Effects with tagged errors (`InvalidKey`, `GenerateFailed`, `MessageTooLong`, `InvalidCiphertext`). `generateKeyPair` makes a 2048-bit key with the exponent 65537. `importPrivateKeyPem` reads a PKCS #8 PEM and names the problem when it cannot (`notPem`, `pkcs1`, `unreadable`). Both return a `KeyPair`: the private and public keys in PEM, the modulus length, the public exponent, and the longest message, `maxMessageBytesFor` (the modulus in bytes, less 66 for the padding). The public key is always derived from the private key. `encrypt` checks the length in UTF-8 bytes first, and returns base64. `decrypt` takes base64.
- `src/lib/pem.ts`: base64 and PEM, both ways. `fromPem` finds the block inside other text and ignores whitespace. `isPkcs1PrivateKey` spots a `BEGIN RSA PRIVATE KEY` block, which Web Crypto cannot import.
- `src/lib/storage.ts`: the one `localStorage` key, `kinan.keyring`, and its schema, `SavedKeyringSchema`: a `version`, the `selectedId`, and the `keys` (`id`, `source`, `privateKeyPem`). `loadSavedKeyring` decodes the record and deletes one it cannot decode. `pruneStorage` deletes every other key that starts with `kinan.`. Every storage Effect never fails, also when the browser blocks storage.
- `src/lib/keyring.ts`: the key list as pure functions: `selectKey`, `addKey` (a key already on the list is selected, not added), `selectedEntry` (the first key when the chosen id is gone), and `toSaved`. `restoreKeyring` imports each saved key, drops what fails and repeats, and generates a key when none is left.
- `src/lib/messages.ts`: every Arabic text the script shows: key labels, the byte counter, statuses, and one message for each error. `src/lib/arabic.ts`: Arabic-Indic digits.
- Each file in `src/lib/` has its test beside it (`*.test.ts`). The tests run real Web Crypto under Node.
- `src/scripts/app.ts`: the client script. It stops with a message outside a secure context. Otherwise it prunes storage, restores the key list, saves it back, and keeps it in a `Ref`. Each change goes through `update`, which saves and redraws. Buttons that start work are disabled while it runs. The panels stay hidden until the first draw, and a boot line shows in their place. Encrypting writes the ciphertext into the decrypt field and sets `data-locked` on the message panel, which closes its padlock; decrypting shows the message and opens it.
- `src/components/`: two panels. `KeyPanel.astro` (the key list and generate on one row, then the two keys and the paste form in closed folds) and `MessagePanel.astro` (message, encrypt, ciphertext, decrypt, and the result, with one `PixelLock.astro` sprite and one status line). `Lesson.astro` sits in the footer: how RSA works in a closed fold, and the warning that keys stay in this browser. Fields have no `name`, so a form never sends a key anywhere, also with scripts off. PEM and base64 fields are `dir="ltr"` and monospace.
- `src/layouts/Page.astro`, `src/styles/global.css`: one centered column in a pixel style, light and dark through `light-dark()`. Panels and buttons have notched borders: `--edge` draws four `box-shadow` strips of `--px` (4px), so an edged element needs `margin: var(--px)` and a `forced-colors` outline. Fields use a plain border. Text is IBM Plex Sans Arabic; the wordmark and panel titles are Handjet. Both fonts come from pinned `@fontsource` packages and are served from the site. The page is `noindex` until it is published.

## Storage rules

- Never trust `localStorage`. Read it only through `src/lib/storage.ts`, decode it with the schema, and validate each key with Web Crypto before use.
- Keep one key, `kinan.keyring`. To change the record's shape, bump `KEYRING_VERSION` and change the schema; a record with an old version is then deleted on load. Add a decoder for the old version only if the user asks to keep old keys.
- Any new key goes under the `kinan.` prefix and into `pruneStorage`'s allowed list, or the next load deletes it.

## Commands

```bash
bun install      # also turns on the git hooks
bun run dev      # the local site
bun run ci       # the full gate: format, lint, types, tests, build
```

## Hard rules

- Never push, deploy, or publish unless the user asks for that action in that request. The repo is private for now.
- Never start subagents, workflows, or other multi-agent tooling unless the user asks in that request.
- Never write cryptography by hand. Use `crypto.subtle`; a new library needs the user's decision first.
- Code has no comments.
- No em-dashes anywhere: code, docs, commits, or chat. Use a period, a comma, or parentheses.
- No page makes a third-party request: no analytics, no fonts or scripts from another origin.
- No tashkeel anywhere: no Arabic diacritics in code, content, or docs.

## Keep it boring

- Write what an experienced Astro developer expects.
- Keep `src/lib/` free of the DOM, and test every behavior there.
- Give a schema the `Schema` suffix and its type the plain name (`SavedKeyringSchema`, `SavedKeyring`).
- Unusual code is a warning sign. Before you build it, say it is unusual and why, show the normal way, and wait for the user's decision.

## Workflow

- Run `bun run ci` before you call a change done, and report each failure from its output.
- Update `README.md` and `AGENTS.md` in the same change as what they describe.
- Commits: the hooks refuse any author, committer, or trailer email but `kinan.allowedEmail` ([CONTRIBUTING.md](.github/CONTRIBUTING.md#keeping-your-email-private)).

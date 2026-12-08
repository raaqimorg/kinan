# Kinan Agent Guidelines

Kinan (كنان) is a static Arabic page that teaches RSA: it makes a key pair on the first visit, keeps a list of generated and pasted private keys in `localStorage`, and encrypts and decrypts short messages with the chosen key. Astro builds it: no server, no client framework, and one client script, written in [Effect](https://effect.website). The browser's Web Crypto API does all the cryptography.

## Layout

- `src/lib/rsa.ts`: RSA-OAEP with SHA-256 through `crypto.subtle`, as Effects with tagged errors (`InvalidKey`, `GenerateFailed`, `MessageTooLong`, `InvalidCiphertext`). `generateKeyPair` makes a 2048-bit key with the exponent 65537. `importPrivateKeyPem` reads a PKCS #8 PEM and names the problem when it cannot (`notPem`, `pkcs1`, `unreadable`). Both return a `KeyPair`: the private and public keys in PEM, the modulus length, the public exponent, and the longest message, `maxMessageBytesFor` (the modulus in bytes, less 66 for the padding). The public key is always derived from the private key. `encrypt` checks the length in UTF-8 bytes first, and returns base64. `decrypt` takes base64.
- `src/lib/pem.ts`: base64 and PEM, both ways. `fromPem` finds the block inside other text and ignores whitespace. `isPkcs1PrivateKey` spots a `BEGIN RSA PRIVATE KEY` block, which Web Crypto cannot import.
- `src/lib/storage.ts`: the one `localStorage` key, `kinan.keyring`, and its schema, `SavedKeyringSchema`: a `version`, the `selectedId`, and the `keys` (`id`, `source`, `privateKeyPem`). `loadSavedKeyring` decodes the record and deletes one it cannot decode. `pruneStorage` deletes every other key that starts with `kinan.`. Every storage Effect never fails, also when the browser blocks storage.
- `src/lib/keyring.ts`: the key list as pure functions: `selectKey`, `addKey` (a key already on the list is selected, not added), `selectedEntry` (the first key when the chosen id is gone), and `toSaved`. `restoreKeyring` imports each saved key, drops what fails and repeats, and generates a key when none is left.
- `src/lib/messages.ts`: every Arabic text the script shows: key labels, the byte counter, statuses, and one message for each error. `src/lib/arabic.ts`: Arabic-Indic digits through `Intl.NumberFormat`.
- Each file in `src/lib/` has its test beside it (`*.test.ts`). The tests run real Web Crypto under Node.
- `src/scripts/app.ts`: the client script. Every button that starts work is disabled in the markup, and the encrypt status line shows a boot line. Outside a secure context the script puts its message in that line and stops. Otherwise it prunes storage, restores the key list, saves it back, keeps it in a `Ref`, and enables the buttons. Each change goes through `update`, which saves and redraws. `whileBusy` disables the buttons while work runs, sets `aria-busy` on the button that started it, and puts focus back on that button if it was lost. Four status lines (encrypt, decrypt, generate, paste) each take a text and a tone (`good`, `bad`, `busy`). The message panel's `data-state` is `idle`, `locked`, or `opened`: encrypting writes the ciphertext into the decrypt field, sets `locked`, which closes the padlock, and moves focus to the decrypt button; decrypting shows the message, sets `opened`, and moves focus to the result. Editing the ciphertext or a failed decrypt clears the result and both status lines' old text and sets `locked` (`idle` for an empty field). A failed encrypt, decrypt, or paste moves focus to the field that needs the fix. The key row opens the key sheet with `showModal()`.
- `src/components/`: `KeyRow.astro` (one button that names the key in use and opens the key sheet, with the note that keys stay in this browser). `KeySheet.astro` (a native modal `<dialog>` with `autofocus`, so opening it focuses the sheet and not its first button: the key list, the two keys in PEM with copy buttons, generate, and the paste form; a bottom sheet on a phone, a centered dialog from 40rem). The two keys are `<pre>` blocks shown in full, with no scroll of their own, so every drag scrolls the sheet; `showPem` in `app.ts` puts each PEM line in its own `.pem-line` block, and `text-wrap: balance` splits a long line into even rows. `MessagePanel.astro` (three numbered steps under a visually hidden heading: message with a byte counter and a meter, ciphertext, and the result; both fields are three rows). `Lesson.astro` (how RSA works, three numbered points on the page background, no card, always open). `Icon.astro` (the inline SVG icons, hand-drawn, among them the padlock), `StatusLine.astro` (one `role="status"` line with its tone icons), and `CopyButton.astro`. Fields have no `name`, so a form never sends a key anywhere, also with scripts off. PEM and base64 text is `dir="ltr"` and uses `--font-code` (Cascadia Mono). Text fields are 16px, so iOS Safari does not zoom on focus; the two key blocks are not fields and use the footnote size.
- `src/layouts/Page.astro`, `src/pages/index.astro`, `src/styles/tokens.css`, `src/styles/global.css`: `tokens.css` holds every color, size, space, radius, and duration; colors are light and dark through `light-dark()`. `global.css` holds the reset and the shared classes (`.button`, `.field`, `.field-code`, `.select`, `.status`, `.step`, `.note`). The page is one column that becomes two at 64rem: the tool, and beside it the lesson and the source link. The filled button follows `data-state` through `data-fill`. Text is IBM Plex Sans Arabic, weights 400 and 600, and code is Cascadia Mono, weight 400, Latin only. Both come through the Astro fonts API in `astro.config.ts`: `fontProviders.local()` reads the files of the pinned `@fontsource` packages, and the site serves them with `font-display: optional` and a preload. Fields and cards have borders and no shadows. `site` in `astro.config.ts` is `https://kinan.raaqim.org`, and `Page.astro` builds every absolute URL from it: the canonical link, `og:url`, and `og:image`. The head carries the Open Graph tags and `twitter:card` (`summary_large_image`); X reads the rest from Open Graph. The title puts the subject first and the site name last, and `og:title` and `og:image:alt` repeat it. `public/og.png` is the 1200 by 630 share image, a static PNG drawn in the page's style; redraw it when the title changes. `public/robots.txt` allows every crawler, and the site has no sitemap while it has one page. The site is live at `https://kinan.raaqim.org` on Cloudflare Workers static assets, and search engines may index it. The Worker is `kinan`: assets only, no code, `workers.dev` off, with `kinan.raaqim.org` attached as a custom domain. The repo has no Wrangler configuration; a deploy goes through the Workers direct upload API ([Direct Uploads](https://developers.cloudflare.com/workers/static-assets/direct-upload/)): build, open an upload session with the manifest of `dist/` (leave `_headers` out of it), upload the files the session asks for, then update the Worker with the completion token and the asset config (`html_handling: auto-trailing-slash`, `not_found_handling: none`, and the text of `_headers` as `_headers`). `public/_headers` caches every file under `/_astro/` for a year as immutable (Astro puts a hash in each of those names) and leaves the HTML, `og.png`, `favicon.svg`, and `robots.txt` on Cloudflare's default, which checks for a new version on every load.
- Layout stability: no action moves anything on the page. Every status line reserves room for its longest message: `.status` is a size container, and container queries in `em` in `global.css` raise the reserved lines (`min-block-size` in `lh`) as the line gets narrower against its text, so a message fits at every width and text size, with Plex or the fallback font. After you add or lengthen a status message, check the longest message of each status line at narrow widths and large text, and raise the thresholds if it wraps past them. The key name in the key row has a fixed flex basis and one line reserved, so filling it in does not rewrap the row. The result box has a fixed block size, the ciphertext field does not grow, and the key sheet opens over the page. Keep the layout shift at zero when you change a component.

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

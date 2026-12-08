<h1 align="center">Kinan <sub dir="rtl">كنان</sub></h1>

<p align="center" dir="rtl"><b>جرب تشفير RSA في متصفحك</b></p>
<p align="center">Learn RSA encryption in Arabic, in your browser</p>

<p align="center">
  <a href="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

Try it at [kinan.raaqim.org](https://kinan.raaqim.org). Kinan is a playful way to pass secret messages between two friends. Each of you opens the page, which makes you an RSA key pair, and you swap public keys once. Then you lock a message with your friend's public key, send it over any chat app, and only your friend's private key opens it. The page explains how it works as you go. It has no accounts, no tracking, and no third-party requests.

Kinan is for learning. It keeps your private keys in this browser's local storage, in plain text, so you can see them. Do not put a real secret in it.

## What it does

- **Two choices first**: the home page asks what you want to do, send a secret message or open one you got, and each choice is its own page (`/send/` and `/open/`), with a link back.
- **A key pair on the first visit**: RSA-OAEP, 2048 bits, public exponent 65537, with SHA-256. The home page shows your public key with a copy button and a share button, which opens the phone's share sheet (or copies, where the browser has none) with a short note, a link to `/send/`, and the key.
- **Friends**: on the send page, save a friend's public key under a name, then pick the friend from a list. Pasting the whole shared note works, since the page finds the key inside it. A private key, a PKCS #1 key, or a key under 2048 bits is refused with a message that says what to ask your friend for. A key already saved is selected, not added twice.
- **Send**: write the message, and lock it with the chosen friend's public key. A counter shows the length in bytes against the key's limit (190 bytes for 2048 bits), because RSA counts bytes, not letters, and an Arabic letter takes two. The share button sends the locked message with a link to `/open/`.
- **Open**: paste what your friend sent, the whole note or only the locked text, and the page tries every private key you have, so you never pick one. A message locked for someone else, or one someone changed, fails with a clear message.
- **Your keys**: a key row on the home page opens the key sheet, which shows both keys in PEM, each with a copy button. Generate another key, or paste a private key you already have (PKCS #8 PEM, `BEGIN PRIVATE KEY`), and pick the one to share.
- **Works offline** after the first visit: a service worker keeps the three pages and their files, and always asks the network first, so a new version shows on the next load.
- **How RSA works**, in three short points under the tool, and beside it on a wide screen: why the public key cannot reveal the private one, the OAEP padding that makes each ciphertext different, and the length limit with why real apps encrypt an AES key with RSA instead of the message.
- **Errors in plain Arabic**: a key that is not PEM, a PKCS #1 key (with the `openssl` command that converts it), a message that is too long, a ciphertext that is not base64.

## How it works

The browser's own [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto) does all the cryptography, so the page ships no crypto library. [`src/lib/rsa.ts`](src/lib/rsa.ts) generates and imports keys, and encrypts and decrypts, as [Effect](https://effect.website) programs with typed errors. [`src/lib/pem.ts`](src/lib/pem.ts) reads and writes PEM and base64.

### Storage

The page never trusts what it finds in local storage. [`src/lib/storage.ts`](src/lib/storage.ts) keeps one record under one key, `kinan.keyring`: a version number, your keys (an id, where the key came from, and its private key in PEM), the chosen key's id, your friends (an id, a name, and their public key in PEM), and the chosen friend's id. On every load:

1. It deletes every other key that starts with `kinan.`, so a key an older version used never lingers.
2. It decodes the record with an Effect schema. A record that is not JSON, has another version, or has the wrong shape is deleted, and the page starts fresh.
3. [`src/lib/keyring.ts`](src/lib/keyring.ts) imports each saved private key with Web Crypto. It drops a key that does not import, and a repeated id or key, and does the same for each friend's public key. If no key of yours is left, it generates one. If a chosen id is gone, it chooses the first.
4. It writes the clean record back.

The page saves only your private key and derives the public key from it, so the two can never disagree.

## Develop

You need [Bun](https://bun.sh) 1.4 or later.

```bash
bun install      # also turns on the git hooks
bun run dev      # http://localhost:4321
bun run ci       # format, lint, types, tests, and build
```

Astro builds three static pages and a 404 page into `dist/`, with the service worker `sw.js`. Web Crypto works only in a secure context, so open the page on `localhost` or over HTTPS, not by a LAN address over HTTP.

## Contributing

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md). An AI agent follows [AGENTS.md](AGENTS.md).

## License

The code is under the [MIT License](LICENSE). IBM Plex Sans Arabic, Markazi Text, and Cascadia Mono are under the SIL Open Font License 1.1.

<br>

<p align="center">Made by <a href="https://raaqim.org">Raaqim</a></p>

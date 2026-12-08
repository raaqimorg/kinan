<h1 align="center">Kinan <sub dir="rtl">كنان</sub></h1>

<p align="center" dir="rtl"><b>جرب تشفير RSA في متصفحك</b></p>
<p align="center">Learn RSA encryption in Arabic, in your browser</p>

<p align="center">
  <a href="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

Try it at [kinan.raaqim.org](https://kinan.raaqim.org). Open the page and it makes you an RSA key pair. Encrypt a message with the public key, decrypt it with the private key, and read how it works on the same page. It has no accounts, no tracking, and no third-party requests.

Kinan is for learning. It keeps your private keys in this browser's local storage, in plain text, so you can see them. Do not put a real secret in it.

## What it does

- **A key pair on the first visit**: RSA-OAEP, 2048 bits, public exponent 65537, with SHA-256. A key row at the top names the key in use and opens the key sheet, which shows both keys in PEM, each with a copy button.
- **A list of keys**: in the key sheet, generate another key, or paste a private key you already have (PKCS #8 PEM, `BEGIN PRIVATE KEY`). The page saves every key, and you pick the one to use from a list. A pasted key that is already on the list is selected, not added twice.
- **Encrypt** with the chosen key's public key: the button names its key, and a padlock closes. A counter shows the message's length in bytes against the key's limit (190 bytes for 2048 bits), because RSA counts bytes, not letters, and an Arabic letter takes two.
- **Decrypt** with the chosen key's private key: the button names its key, and the padlock opens. Encrypting fills the decrypt field for you, and you can paste any ciphertext there. A ciphertext from another key, or one someone changed, fails with a clear message.
- **How RSA works**, in three short points under the tool, and beside it on a wide screen: why the public key cannot reveal the private one, the OAEP padding that makes each ciphertext different, and the length limit with why real apps encrypt an AES key with RSA instead of the message.
- **Errors in plain Arabic**: a key that is not PEM, a PKCS #1 key (with the `openssl` command that converts it), a message that is too long, a ciphertext that is not base64.

## How it works

The browser's own [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto) does all the cryptography, so the page ships no crypto library. [`src/lib/rsa.ts`](src/lib/rsa.ts) generates and imports keys, and encrypts and decrypts, as [Effect](https://effect.website) programs with typed errors. [`src/lib/pem.ts`](src/lib/pem.ts) reads and writes PEM and base64.

### Storage

The page never trusts what it finds in local storage. [`src/lib/storage.ts`](src/lib/storage.ts) keeps one record under one key, `kinan.keyring`: a version number, the keys (an id, where the key came from, and its private key in PEM), and the chosen key's id. On every load:

1. It deletes every other key that starts with `kinan.`, so a key an older version used never lingers.
2. It decodes the record with an Effect schema. A record that is not JSON, has another version, or has the wrong shape is deleted, and the page starts fresh.
3. [`src/lib/keyring.ts`](src/lib/keyring.ts) imports each saved private key with Web Crypto. It drops a key that does not import, and a repeated id or key. If no key is left, it generates one. If the chosen id is gone, it chooses the first key.
4. It writes the clean record back.

The page saves only the private key and derives the public key from it, so the two can never disagree.

## Develop

You need [Bun](https://bun.sh) 1.4 or later.

```bash
bun install      # also turns on the git hooks
bun run dev      # http://localhost:4321
bun run ci       # format, lint, types, tests, and build
```

Astro builds one static page into `dist/`. Web Crypto works only in a secure context, so open the page on `localhost` or over HTTPS, not by a LAN address over HTTP.

## Contributing

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md). An AI agent follows [AGENTS.md](AGENTS.md).

## License

The code is under the [MIT License](LICENSE). IBM Plex Sans Arabic and Cascadia Mono are under the SIL Open Font License 1.1.

<br>

<p align="center">Made by <a href="https://raaqim.org">Raaqim</a></p>

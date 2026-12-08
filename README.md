<h1 align="center">Kinan <sub dir="rtl">كنان</sub></h1>

<p align="center" dir="rtl"><b>جرب تشفير RSA في متصفحك</b></p>
<p align="center">Learn RSA encryption in Arabic, in your browser</p>

<p align="center">
  <a href="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/raaqimorg/kinan/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-blue.svg"></a>
</p>

Kinan is a playful way to pass secret messages between two friends, in Arabic. Each of you opens the page, which makes you an RSA key pair, and you swap public keys once. Then you lock a message with your friend's public key, send it over any chat app, and only your friend's private key opens it. Use it at [kinan.raaqim.org](https://kinan.raaqim.org). It has no accounts, no tracking, and no third-party requests.

> [!WARNING]
> Kinan is for learning. It keeps your private keys in this browser's local storage, in plain text, so you can see them. Do not put a real secret in it.

## What it does

- **Two choices first.** The home page asks what you want to do, send a secret message or open one you got, and each choice is its own page (`/send/` and `/open/`), with a link back.
- **A key pair on the first visit.** RSA-OAEP, 2048 bits, public exponent 65537, with SHA-256. The home page shows your public key with a copy button and a share button, which opens the phone's share sheet (or copies, where the browser has none) with a short note, a link to `/send/`, and the key.
- **Friends.** On the send page, save a friend's public key under a name, then pick the friend from a list. Pasting the whole shared note works, since the page finds the key inside it. A private key, a PKCS #1 key, or a key under 2048 bits is refused with a message that says what to ask your friend for. A key already saved is selected, not added twice.
- **Send.** Write the message, and lock it with the chosen friend's public key. A counter shows the length in bytes against the key's limit (190 bytes for 2048 bits), because RSA counts bytes, not letters, and an Arabic letter takes two. The share button sends the locked message with a link to `/open/`.
- **Open.** Paste what your friend sent, the whole note or only the locked text, and the page tries every private key you have, so you never pick one. A message locked for someone else, or one someone changed, fails with a clear message.
- **Your keys.** A key row on the home page opens the key sheet, which shows both keys in PEM, each with a copy button. Generate another key, or paste a private key you already have (PKCS #8 PEM, `BEGIN PRIVATE KEY`), and pick the one to share.
- **How RSA works.** Three short points sit under the tool, and beside it on a wide screen: why the public key cannot reveal the private one, the OAEP padding that makes each ciphertext different, and the length limit with why real apps encrypt an AES key with RSA instead of the message.
- **Errors in plain Arabic.** Each error says what went wrong: a key that is not PEM, a PKCS #1 key (with the `openssl` command that converts it), a message that is too long, or a ciphertext that is not base64.

## How it works

The browser's own [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto) does all the cryptography, so the page ships no crypto library. [`src/lib/rsa.ts`](src/lib/rsa.ts) generates and imports keys, and encrypts and decrypts, as [Effect](https://effect.website) programs with typed errors. [`src/lib/pem.ts`](src/lib/pem.ts) reads and writes PEM and base64.

| Part                                         | Role                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| [`src/lib/rsa.ts`](src/lib/rsa.ts)           | Generates and imports keys, and encrypts and decrypts, with typed errors |
| [`src/lib/pem.ts`](src/lib/pem.ts)           | PEM and base64, both ways, and finds a key inside pasted text            |
| [`src/lib/storage.ts`](src/lib/storage.ts)   | The one local storage record, its schema, and its cleanup                |
| [`src/lib/keyring.ts`](src/lib/keyring.ts)   | Your keys and your friends, as pure functions                            |
| [`src/lib/messages.ts`](src/lib/messages.ts) | Every Arabic text the page shows                                         |
| [`src/scripts/`](src/scripts)                | One script for each page, and what they share                            |
| [`src/components/`](src/components)          | The panels, the key sheet, and the buttons                               |
| [`src/pages/`](src/pages)                    | The home page, `/send/`, `/open/`, and `404`                             |
| [`scripts/check/`](scripts/check)            | The git guards for the commit email and forbidden terms                  |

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
git clone https://github.com/raaqimorg/kinan.git
cd kinan
bun install      # also turns on the git hooks
bun run dev      # http://localhost:4321
bun run ci       # format, lint, types, tests, and build
```

Astro builds three static pages into `dist/`. Web Crypto works only in a secure context, so open the page on `localhost` or over HTTPS, not by a LAN address over HTTP.

## Contributing

Report a problem or suggest a change with the [issue forms](https://github.com/raaqimorg/kinan/issues/new/choose). To change code:

1. Open an issue.
2. Fork the repo, and branch off `main`.
3. Run `bun run ci`.
4. Open a pull request into `main`, with `Closes #<issue>` in its description.

[`CONTRIBUTING.md`](.github/CONTRIBUTING.md) gives the full steps. [`AGENTS.md`](AGENTS.md) gives the layout and the rules, written for AI agents and useful to anyone.

## Contact

[Raaqim](https://raaqim.org) maintains Kinan.

| For                                                             | Use                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A problem or an idea                                            | The [issue forms](https://github.com/raaqimorg/kinan/issues/new/choose) |
| A security report, kept private ([policy](.github/SECURITY.md)) | **Report a vulnerability** on the repository's Security tab             |
| Anything else                                                   | contact@raaqim.org                                                      |

## License

The code is [MIT](LICENSE). [`NOTICE`](NOTICE) lists any third-party material and its terms. The code of conduct is adapted from the [Contributor Covenant](https://www.contributor-covenant.org) 2.1.

<br>

<p align="center" dir="rtl">قَالَ رَسُولُ اللَّهِ ﷺ: «مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ»<br><sub>رواه مسلم (٢٦٩٩)</sub></p>

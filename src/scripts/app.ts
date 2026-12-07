import { Effect, Ref } from 'effect';
import {
  addKey,
  type Keyring,
  newEntry,
  restoreKeyring,
  selectedEntry,
  selectKey,
  toSaved,
} from '../lib/keyring';
import {
  byteCount,
  decryptErrorMessage,
  encryptErrorMessage,
  invalidKeyMessage,
  keyLabel,
  STATUS,
} from '../lib/messages';
import { byteLength, decrypt, encrypt, generateKeyPair, importPrivateKeyPem } from '../lib/rsa';
import { loadSavedKeyring, pruneStorage, saveKeyring } from '../lib/storage';

type Tone = 'good' | 'bad';

const getElement = <T extends Element>(selector: string, elementType: new () => T): T => {
  const element = document.querySelector(selector);
  if (!(element instanceof elementType)) throw new TypeError(`Missing ${selector}`);
  return element;
};

const panels = getElement('[data-app]', HTMLElement);
const keySelect = getElement('[data-key-select]', HTMLSelectElement);
const publicKeyField = getElement('[data-public-key]', HTMLTextAreaElement);
const privateKeyField = getElement('[data-private-key]', HTMLTextAreaElement);
const generateButton = getElement('[data-generate]', HTMLButtonElement);
const pasteForm = getElement('[data-paste-form]', HTMLFormElement);
const pasteField = getElement('[data-paste-field]', HTMLTextAreaElement);
const encryptForm = getElement('[data-encrypt-form]', HTMLFormElement);
const messageField = getElement('[data-message-field]', HTMLTextAreaElement);
const messageBytes = getElement('[data-message-bytes]', HTMLElement);
const decryptForm = getElement('[data-decrypt-form]', HTMLFormElement);
const ciphertextField = getElement('[data-ciphertext-field]', HTMLTextAreaElement);
const plaintextOutput = getElement('[data-plaintext-output]', HTMLTextAreaElement);
const messagePanel = getElement('[data-message-panel]', HTMLElement);
const busyButtons = document.querySelectorAll<HTMLButtonElement>('[data-busy-disable]');
const copyButtons = document.querySelectorAll<HTMLButtonElement>('[data-copy]');

type StatusLine = {
  readonly show: (text: string, tone: Tone) => void;
  readonly clear: () => void;
};

const statusLine = (selector: string): StatusLine => {
  const element = getElement(selector, HTMLElement);
  return {
    show: (text, tone) => {
      element.textContent = text;
      element.dataset['tone'] = tone;
    },
    clear: () => {
      element.textContent = '';
      delete element.dataset['tone'];
    },
  };
};

const keyStatus = statusLine('[data-key-status]');
const messageStatus = statusLine('[data-message-status]');

const setBusy = (isBusy: boolean): void => {
  for (const button of busyButtons) button.disabled = isBusy;
};

const whileBusy = <A, E>(effect: Effect.Effect<A, E>): Effect.Effect<A, E> =>
  Effect.sync(() => {
    setBusy(true);
  }).pipe(
    Effect.andThen(effect),
    Effect.ensuring(
      Effect.sync(() => {
        setBusy(false);
      })
    )
  );

const showMessageBytes = (keyring: Keyring): void => {
  const bytes = byteLength(messageField.value);
  const { maxMessageBytes } = selectedEntry(keyring).pair;
  messageBytes.textContent = byteCount(bytes, maxMessageBytes);
  messageBytes.toggleAttribute('data-over', bytes > maxMessageBytes);
};

const showPlaintext = (plaintext?: string): void => {
  plaintextOutput.value = plaintext ?? '';
  plaintextOutput.hidden = plaintext === undefined;
};

const setLocked = (isLocked: boolean): void => {
  messagePanel.toggleAttribute('data-locked', isLocked);
};

const showKeyring = (keyring: Keyring): void => {
  const selected = selectedEntry(keyring);
  keySelect.replaceChildren(
    ...keyring.entries.map((entry, index) => {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = keyLabel(index + 1, entry.source);
      return option;
    })
  );
  keySelect.value = selected.id;
  publicKeyField.value = selected.pair.publicKeyPem;
  privateKeyField.value = selected.pair.privateKeyPem;
  ciphertextField.value = '';
  showPlaintext();
  setLocked(false);
  messageStatus.clear();
  showMessageBytes(keyring);
};

const listen = <K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => Effect.Effect<void>
): void => {
  target.addEventListener(type, (event) => {
    Effect.runFork(handler(event));
  });
};

const copyField = (button: HTMLButtonElement): Effect.Effect<void> => {
  const field = document.querySelector(`#${CSS.escape(button.dataset['copy'] ?? '')}`);
  if (!(field instanceof HTMLTextAreaElement) || field.value === '') return Effect.void;
  const label = button.textContent;
  return Effect.tryPromise(() => navigator.clipboard.writeText(field.value)).pipe(
    Effect.match({
      onFailure: () => {
        field.select();
        (messagePanel.contains(button) ? messageStatus : keyStatus).show(STATUS.copyFailed, 'bad');
      },
      onSuccess: () => {
        button.replaceChildren(STATUS.copied);
      },
    }),
    Effect.andThen(Effect.sleep('1500 millis')),
    Effect.andThen(
      Effect.sync(() => {
        button.replaceChildren(label);
      })
    )
  );
};

const start = Effect.gen(function* () {
  if (!window.isSecureContext) {
    setBusy(true);
    keyStatus.show(STATUS.insecure, 'bad');
    panels.dataset['ready'] = '';
    return;
  }

  yield* pruneStorage();
  const keyring = yield* restoreKeyring(yield* loadSavedKeyring());
  yield* saveKeyring(toSaved(keyring));
  const state = yield* Ref.make(keyring);
  showKeyring(keyring);
  panels.dataset['ready'] = '';

  const update = (change: (current: Keyring) => Keyring): Effect.Effect<Keyring> =>
    Ref.updateAndGet(state, change).pipe(
      Effect.tap((next) => saveKeyring(toSaved(next))),
      Effect.tap((next) =>
        Effect.sync(() => {
          showKeyring(next);
        })
      )
    );

  const currentPair = Ref.get(state).pipe(Effect.map((current) => selectedEntry(current).pair));

  listen(keySelect, 'change', () =>
    update((current) => selectKey(current, keySelect.value)).pipe(
      Effect.andThen(
        Effect.sync(() => {
          keyStatus.clear();
        })
      )
    )
  );

  listen(generateButton, 'click', () =>
    Effect.sync(() => {
      keyStatus.show(STATUS.generating, 'good');
    }).pipe(
      Effect.andThen(whileBusy(generateKeyPair())),
      Effect.flatMap((pair) => update((current) => addKey(current, newEntry('generated', pair)))),
      Effect.match({
        onFailure: () => {
          keyStatus.show(STATUS.generateFailed, 'bad');
        },
        onSuccess: () => {
          keyStatus.show(STATUS.generated, 'good');
        },
      })
    )
  );

  listen(pasteForm, 'submit', (event) => {
    event.preventDefault();
    return Effect.gen(function* () {
      const pair = yield* whileBusy(importPrivateKeyPem(pasteField.value));
      const before = yield* Ref.get(state);
      const after = yield* update((current) => addKey(current, newEntry('pasted', pair)));
      pasteField.value = '';
      return after.entries.length > before.entries.length ? STATUS.added : STATUS.known;
    }).pipe(
      Effect.match({
        onFailure: (error) => {
          keyStatus.show(invalidKeyMessage(error), 'bad');
        },
        onSuccess: (text) => {
          keyStatus.show(text, 'good');
        },
      })
    );
  });

  listen(messageField, 'input', () => Ref.get(state).pipe(Effect.map(showMessageBytes)));

  listen(encryptForm, 'submit', (event) => {
    event.preventDefault();
    return currentPair.pipe(
      Effect.flatMap((pair) => whileBusy(encrypt(pair, messageField.value))),
      Effect.match({
        onFailure: (error) => {
          messageStatus.show(encryptErrorMessage(error), 'bad');
        },
        onSuccess: (ciphertext) => {
          ciphertextField.value = ciphertext;
          showPlaintext();
          setLocked(true);
          messageStatus.show(STATUS.encrypted, 'good');
        },
      })
    );
  });

  listen(decryptForm, 'submit', (event) => {
    event.preventDefault();
    return currentPair.pipe(
      Effect.flatMap((pair) => whileBusy(decrypt(pair, ciphertextField.value))),
      Effect.match({
        onFailure: (error) => {
          showPlaintext();
          messageStatus.show(decryptErrorMessage(error), 'bad');
        },
        onSuccess: (plaintext) => {
          showPlaintext(plaintext);
          setLocked(false);
          messageStatus.show(STATUS.decrypted, 'good');
        },
      })
    );
  });

  for (const button of copyButtons) listen(button, 'click', () => copyField(button));
}).pipe(
  Effect.catchTag('GenerateFailed', () =>
    Effect.sync(() => {
      setBusy(true);
      keyStatus.show(STATUS.generateFailed, 'bad');
      panels.dataset['ready'] = '';
    })
  )
);

Effect.runFork(start);

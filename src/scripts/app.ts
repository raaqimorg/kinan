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

type Tone = 'good' | 'bad' | 'busy';

type PanelState = 'idle' | 'locked' | 'opened';

const FADE_MILLIS = 200;
const REDUCED_FADE_MILLIS = 120;

const getElement = <T extends Element>(selector: string, elementType: new () => T): T => {
  const element = document.querySelector(selector);
  if (!(element instanceof elementType)) throw new TypeError(`Missing ${selector}`);
  return element;
};

const keyRow = getElement('[data-key-row]', HTMLButtonElement);
const keyCurrent = getElement('[data-key-current]', HTMLElement);
const keySheet = getElement('[data-key-sheet]', HTMLDialogElement);
const keySelect = getElement('[data-key-select]', HTMLSelectElement);
const publicKeyField = getElement('[data-public-key]', HTMLPreElement);
const privateKeyField = getElement('[data-private-key]', HTMLPreElement);
const generateButton = getElement('[data-generate]', HTMLButtonElement);
const pasteForm = getElement('[data-paste-form]', HTMLFormElement);
const pasteField = getElement('[data-paste-field]', HTMLTextAreaElement);
const pasteButton = getElement('[data-paste-form] [type="submit"]', HTMLButtonElement);
const messagePanel = getElement('[data-message-panel]', HTMLElement);
const encryptForm = getElement('[data-encrypt-form]', HTMLFormElement);
const encryptButton = getElement('[data-encrypt-form] [type="submit"]', HTMLButtonElement);
const messageField = getElement('[data-message-field]', HTMLTextAreaElement);
const messageBytes = getElement('[data-message-bytes]', HTMLElement);
const messageMeter = getElement('[data-message-meter]', HTMLElement);
const decryptForm = getElement('[data-decrypt-form]', HTMLFormElement);
const decryptButton = getElement('[data-decrypt-form] [type="submit"]', HTMLButtonElement);
const ciphertextField = getElement('[data-ciphertext-field]', HTMLTextAreaElement);
const result = getElement('[data-result]', HTMLElement);
const plaintextOutput = getElement('[data-plaintext-output]', HTMLElement);
const panelAnnouncer = getElement('[data-message-panel] [data-announcer]', HTMLElement);
const sheetAnnouncer = getElement('[data-key-sheet] [data-announcer]', HTMLElement);
const busyButtons = document.querySelectorAll<HTMLButtonElement>('[data-busy-disable]');
const copyButtons = document.querySelectorAll<HTMLButtonElement>('[data-copy]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

type StatusLine = {
  readonly show: (text: string, tone: Tone) => void;
  readonly clear: () => void;
};

const statusLine = (selector: string): StatusLine => {
  const element = getElement(selector, HTMLElement);
  const textElement = getElement(`${selector} [data-status-text]`, HTMLElement);
  return {
    show: (text, tone) => {
      textElement.textContent = text;
      element.dataset['tone'] = tone;
    },
    clear: () => {
      textElement.textContent = '';
      delete element.dataset['tone'];
    },
  };
};

const encryptStatus = statusLine('[data-encrypt-status]');
const decryptStatus = statusLine('[data-decrypt-status]');
const generateStatus = statusLine('[data-generate-status]');
const pasteStatus = statusLine('[data-paste-status]');

const setBusy = (isBusy: boolean): void => {
  for (const button of busyButtons) button.disabled = isBusy;
};

const whileBusy = <A, E>(
  effect: Effect.Effect<A, E>,
  trigger: HTMLButtonElement
): Effect.Effect<A, E> =>
  Effect.sync(() => {
    const hadFocus = document.activeElement === trigger;
    trigger.setAttribute('aria-busy', 'true');
    setBusy(true);
    return hadFocus;
  }).pipe(
    Effect.flatMap((hadFocus) =>
      effect.pipe(
        Effect.ensuring(
          Effect.sync(() => {
            setBusy(false);
            trigger.removeAttribute('aria-busy');
            const lostFocus =
              document.activeElement === null || document.activeElement === document.body;
            if (hadFocus && lostFocus) trigger.focus({ preventScroll: true });
          })
        )
      )
    )
  );

const setInvalid = (field: HTMLTextAreaElement, isInvalid: boolean): void => {
  if (isInvalid) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
};

const fadeIn = (element: HTMLElement): void => {
  element.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: reducedMotion.matches ? REDUCED_FADE_MILLIS : FADE_MILLIS,
    easing: 'ease-out',
  });
};

const moveFocus = (target: HTMLElement, container: HTMLElement): void => {
  target.focus({ preventScroll: true });
  container.scrollIntoView({ block: 'nearest' });
};

const showMessageBytes = (keyring: Keyring): void => {
  const bytes = byteLength(messageField.value);
  const { maxMessageBytes } = selectedEntry(keyring).pair;
  const isOver = bytes > maxMessageBytes;
  messageBytes.textContent = byteCount(bytes, maxMessageBytes);
  messageBytes.toggleAttribute('data-over', isOver);
  messageMeter.style.setProperty('--fill', String(Math.min(bytes / maxMessageBytes, 1)));
  messageMeter.toggleAttribute('data-over', isOver);
  setInvalid(messageField, isOver);
};

const showPlaintext = (plaintext?: string): void => {
  plaintextOutput.textContent = plaintext ?? '';
  result.toggleAttribute('data-filled', plaintext !== undefined);
};

const showPem = (element: HTMLElement, pem: string): void => {
  const lines = pem.trim().split('\n');
  element.replaceChildren(
    ...lines.flatMap((line, index) => {
      const span = document.createElement('span');
      span.className = 'pem-line';
      span.textContent = line;
      return index === 0 ? [span] : ['\n', span];
    })
  );
};

const setState = (state: PanelState): void => {
  messagePanel.dataset['state'] = state;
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
  keyCurrent.textContent = keyLabel(keyring.entries.indexOf(selected) + 1, selected.source);
  showPem(publicKeyField, selected.pair.publicKeyPem);
  showPem(privateKeyField, selected.pair.privateKeyPem);
  ciphertextField.value = '';
  setInvalid(ciphertextField, false);
  showPlaintext();
  setState('idle');
  encryptStatus.clear();
  decryptStatus.clear();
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
  if (!(field instanceof HTMLElement)) return Effect.void;
  const text = field instanceof HTMLTextAreaElement ? field.value : field.textContent;
  if (text === '') return Effect.void;
  const isInSheet = keySheet.contains(button);
  const announcer = isInSheet ? sheetAnnouncer : panelAnnouncer;
  return Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
    Effect.match({
      onFailure: () => {
        if (field instanceof HTMLTextAreaElement) field.select();
        else window.getSelection()?.selectAllChildren(field);
        (isInSheet ? generateStatus : decryptStatus).show(STATUS.copyFailed, 'bad');
      },
      onSuccess: () => {
        button.toggleAttribute('data-copied', true);
        announcer.textContent = STATUS.copied;
      },
    }),
    Effect.andThen(Effect.sleep('1500 millis')),
    Effect.andThen(
      Effect.sync(() => {
        button.toggleAttribute('data-copied', false);
        announcer.textContent = '';
      })
    )
  );
};

const start = Effect.gen(function* () {
  if (!window.isSecureContext) {
    encryptStatus.show(STATUS.insecure, 'bad');
    return;
  }

  yield* pruneStorage();
  const keyring = yield* restoreKeyring(yield* loadSavedKeyring());
  yield* saveKeyring(toSaved(keyring));
  const state = yield* Ref.make(keyring);
  showKeyring(keyring);
  setBusy(false);
  keyRow.disabled = false;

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

  listen(keyRow, 'click', () =>
    Effect.sync(() => {
      keySheet.showModal();
    })
  );

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    listen(keySheet, 'click', (event) =>
      Effect.sync(() => {
        if (event.target === keySheet) keySheet.close();
      })
    );
  }

  listen(keySelect, 'change', () =>
    update((current) => selectKey(current, keySelect.value)).pipe(
      Effect.andThen(
        Effect.sync(() => {
          generateStatus.clear();
          pasteStatus.clear();
        })
      )
    )
  );

  listen(generateButton, 'click', () =>
    Effect.sync(() => {
      pasteStatus.clear();
      generateStatus.show(STATUS.generating, 'busy');
    }).pipe(
      Effect.andThen(whileBusy(generateKeyPair(), generateButton)),
      Effect.flatMap((pair) => update((current) => addKey(current, newEntry('generated', pair)))),
      Effect.match({
        onFailure: () => {
          generateStatus.show(STATUS.generateFailed, 'bad');
        },
        onSuccess: () => {
          generateStatus.show(STATUS.generated, 'good');
        },
      })
    )
  );

  listen(pasteForm, 'submit', (event) => {
    event.preventDefault();
    generateStatus.clear();
    return Effect.gen(function* () {
      const pair = yield* whileBusy(importPrivateKeyPem(pasteField.value), pasteButton);
      const before = yield* Ref.get(state);
      const after = yield* update((current) => addKey(current, newEntry('pasted', pair)));
      pasteField.value = '';
      return after.entries.length > before.entries.length ? STATUS.added : STATUS.known;
    }).pipe(
      Effect.match({
        onFailure: (error) => {
          pasteStatus.show(invalidKeyMessage(error), 'bad');
          pasteField.focus();
        },
        onSuccess: (text) => {
          pasteStatus.show(text, 'good');
        },
      })
    );
  });

  listen(messageField, 'input', () => Ref.get(state).pipe(Effect.map(showMessageBytes)));

  listen(ciphertextField, 'input', () =>
    Effect.sync(() => {
      setInvalid(ciphertextField, false);
      showPlaintext();
      setState(ciphertextField.value === '' ? 'idle' : 'locked');
      encryptStatus.clear();
      decryptStatus.clear();
    })
  );

  listen(encryptForm, 'submit', (event) => {
    event.preventDefault();
    return currentPair.pipe(
      Effect.flatMap((pair) => whileBusy(encrypt(pair, messageField.value), encryptButton)),
      Effect.match({
        onFailure: (error) => {
          setInvalid(messageField, true);
          encryptStatus.show(encryptErrorMessage(error), 'bad');
          messageField.focus();
        },
        onSuccess: (ciphertext) => {
          ciphertextField.value = ciphertext;
          setInvalid(messageField, false);
          setInvalid(ciphertextField, false);
          showPlaintext();
          setState('locked');
          decryptStatus.clear();
          encryptStatus.show(STATUS.encrypted, 'good');
          fadeIn(ciphertextField);
          moveFocus(decryptButton, decryptForm);
        },
      })
    );
  });

  listen(decryptForm, 'submit', (event) => {
    event.preventDefault();
    return currentPair.pipe(
      Effect.flatMap((pair) => whileBusy(decrypt(pair, ciphertextField.value), decryptButton)),
      Effect.match({
        onFailure: (error) => {
          setInvalid(ciphertextField, true);
          showPlaintext();
          setState('locked');
          encryptStatus.clear();
          decryptStatus.show(decryptErrorMessage(error), 'bad');
          ciphertextField.focus();
        },
        onSuccess: (plaintext) => {
          setInvalid(ciphertextField, false);
          showPlaintext(plaintext);
          setState('opened');
          decryptStatus.show(STATUS.decrypted, 'good');
          fadeIn(result);
          moveFocus(result, result);
        },
      })
    );
  });

  for (const button of copyButtons) listen(button, 'click', () => copyField(button));
}).pipe(
  Effect.catchTag('GenerateFailed', () =>
    Effect.sync(() => {
      encryptStatus.show(STATUS.generateFailed, 'bad');
    })
  )
);

Effect.runFork(start);

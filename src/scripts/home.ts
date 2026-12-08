import { Effect, Ref } from 'effect';
import { addKey, type Keyring, newEntry, selectedEntry, selectKey } from '../lib/keyring';
import { invalidKeyMessage, keyLabel, STATUS } from '../lib/messages';
import { generateKeyPair, importPrivateKeyPem } from '../lib/rsa';
import {
  boot,
  copyField,
  getElement,
  listen,
  option,
  share,
  statusLine,
  whileBusy,
} from './shared';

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
const shareKeyButton = getElement('[data-share-kind="key"]', HTMLButtonElement);
const copyButtons = document.querySelectorAll<HTMLButtonElement>('[data-copy]');

const shareKeyStatus = statusLine('[data-share-key-status]');
const generateStatus = statusLine('[data-generate-status]');
const pasteStatus = statusLine('[data-paste-status]');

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

const showKeyring = (keyring: Keyring): void => {
  const selected = selectedEntry(keyring);
  keySelect.replaceChildren(
    ...keyring.entries.map((entry, index) => option(entry.id, keyLabel(index + 1, entry.source)))
  );
  keySelect.value = selected.id;
  keyCurrent.textContent = keyLabel(keyring.entries.indexOf(selected) + 1, selected.source);
  showPem(publicKeyField, selected.pair.publicKeyPem);
  showPem(privateKeyField, selected.pair.privateKeyPem);
};

boot(shareKeyStatus, showKeyring, ({ state, update }) => {
  keyRow.disabled = false;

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
          shareKeyStatus.clear();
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
          shareKeyStatus.clear();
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
          shareKeyStatus.clear();
          pasteStatus.show(text, 'good');
        },
      })
    );
  });

  for (const button of copyButtons) {
    const status = keySheet.contains(button) ? generateStatus : shareKeyStatus;
    listen(button, 'click', () => copyField(button, status));
  }
  listen(shareKeyButton, 'click', () => share(shareKeyButton, shareKeyStatus));
});

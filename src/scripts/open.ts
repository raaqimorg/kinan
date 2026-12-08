import { Array as Arr, Effect, Ref } from 'effect';
import { constVoid } from 'effect/Function';
import { decryptErrorMessage, STATUS } from '../lib/messages';
import { findBase64 } from '../lib/pem';
import { decryptWithAny } from '../lib/rsa';
import {
  boot,
  fadeIn,
  getElement,
  listen,
  moveFocus,
  type PanelState,
  setInvalid,
  statusLine,
  whileBusy,
} from './shared';

const openPanel = getElement('[data-open-panel]', HTMLElement);
const decryptForm = getElement('[data-decrypt-form]', HTMLFormElement);
const decryptButton = getElement('[data-decrypt-form] [type="submit"]', HTMLButtonElement);
const ciphertextField = getElement('[data-ciphertext-field]', HTMLTextAreaElement);
const result = getElement('[data-result]', HTMLElement);
const plaintextOutput = getElement('[data-plaintext-output]', HTMLElement);

const decryptStatus = statusLine('[data-decrypt-status]');

const setState = (state: PanelState): void => {
  openPanel.dataset['state'] = state;
};

const showPlaintext = (plaintext?: string): void => {
  plaintextOutput.textContent = plaintext ?? '';
  result.toggleAttribute('data-filled', plaintext !== undefined);
};

boot(decryptStatus, constVoid, ({ state }) => {
  listen(ciphertextField, 'input', () =>
    Effect.sync(() => {
      setInvalid(ciphertextField, false);
      showPlaintext();
      setState(ciphertextField.value === '' ? 'idle' : 'locked');
      decryptStatus.clear();
    })
  );

  listen(decryptForm, 'submit', (event) => {
    event.preventDefault();
    return Ref.get(state).pipe(
      Effect.flatMap((current) =>
        whileBusy(
          decryptWithAny(
            Arr.map(current.entries, (entry) => entry.pair),
            findBase64(ciphertextField.value)
          ),
          decryptButton
        )
      ),
      Effect.match({
        onFailure: (error) => {
          setInvalid(ciphertextField, true);
          showPlaintext();
          setState('locked');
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
});

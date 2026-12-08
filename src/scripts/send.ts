import { Effect, Option, Ref } from 'effect';
import {
  addFriend,
  type Keyring,
  newFriend,
  removeFriend,
  selectedFriend,
  selectFriend,
} from '../lib/keyring';
import {
  byteCount,
  encryptErrorMessage,
  friendKeyMessage,
  removeFriendQuestion,
  STATUS,
} from '../lib/messages';
import {
  byteLength,
  encrypt,
  importPublicKeyPem,
  MODULUS_BITS,
  maxMessageBytesFor,
} from '../lib/rsa';
import {
  announce,
  boot,
  copyField,
  fadeIn,
  getElement,
  listen,
  moveFocus,
  option,
  type PanelState,
  setInvalid,
  share,
  statusLine,
  whileBusy,
} from './shared';

const sendPanel = getElement('[data-send-panel]', HTMLElement);
const friendSelect = getElement('[data-friend-select]', HTMLSelectElement);
const removeFriendButton = getElement('[data-remove-friend]', HTMLButtonElement);
const addFriendDetails = getElement('[data-add-friend]', HTMLDetailsElement);
const friendForm = getElement('[data-friend-form]', HTMLFormElement);
const friendName = getElement('[data-friend-name]', HTMLInputElement);
const friendKey = getElement('[data-friend-key]', HTMLTextAreaElement);
const friendButton = getElement('[data-friend-form] [type="submit"]', HTMLButtonElement);
const encryptForm = getElement('[data-encrypt-form]', HTMLFormElement);
const encryptButton = getElement('[data-encrypt-form] [type="submit"]', HTMLButtonElement);
const messageField = getElement('[data-message-field]', HTMLTextAreaElement);
const messageBytes = getElement('[data-message-bytes]', HTMLElement);
const messageMeter = getElement('[data-message-meter]', HTMLElement);
const sealedField = getElement('[data-sealed-field]', HTMLTextAreaElement);
const copySealedButton = getElement('[data-copy="sealed"]', HTMLButtonElement);
const shareMessageButton = getElement('[data-share-kind="message"]', HTMLButtonElement);

const friendStatus = statusLine('[data-friend-status]');
const encryptStatus = statusLine('[data-encrypt-status]');
const shareMessageStatus = statusLine('[data-share-message-status]');

const setState = (state: PanelState): void => {
  sendPanel.dataset['state'] = state;
};

const showMessageBytes = (keyring: Keyring): void => {
  const bytes = byteLength(messageField.value);
  const maxMessageBytes = Option.match(selectedFriend(keyring), {
    onNone: () => maxMessageBytesFor(MODULUS_BITS),
    onSome: (friend) => friend.key.maxMessageBytes,
  });
  const isOver = bytes > maxMessageBytes;
  messageBytes.textContent = byteCount(bytes, maxMessageBytes);
  messageBytes.toggleAttribute('data-over', isOver);
  messageMeter.style.setProperty('--fill', String(Math.min(bytes / maxMessageBytes, 1)));
  messageMeter.toggleAttribute('data-over', isOver);
  setInvalid(messageField, isOver);
};

const showFriends = (keyring: Keyring): void => {
  const friend = selectedFriend(keyring);
  const hasFriends = Option.isSome(friend);
  friendSelect.replaceChildren(
    ...(hasFriends
      ? keyring.friends.map((known) => option(known.id, known.name))
      : [option('', 'لا أصدقاء بعد')])
  );
  friendSelect.value = Option.match(friend, { onNone: () => '', onSome: (known) => known.id });
  friendSelect.disabled = !hasFriends;
  removeFriendButton.disabled = !hasFriends;
  showMessageBytes(keyring);
};

const clearSealed = (): void => {
  sealedField.value = '';
  setState('idle');
  shareMessageStatus.clear();
  encryptStatus.clear();
};

boot(encryptStatus, showFriends, ({ state, update }) => {
  listen(friendSelect, 'change', () =>
    update((current) => selectFriend(current, friendSelect.value)).pipe(
      Effect.andThen(Effect.sync(clearSealed))
    )
  );

  listen(removeFriendButton, 'click', () =>
    Effect.gen(function* () {
      const friend = selectedFriend(yield* Ref.get(state));
      if (Option.isNone(friend)) return;
      if (!window.confirm(removeFriendQuestion(friend.value.name))) return;
      yield* update((current) => removeFriend(current, friend.value.id));
      clearSealed();
      friendStatus.clear();
      announce(removeFriendButton, STATUS.friendRemoved);
    })
  );

  listen(friendForm, 'submit', (event) => {
    event.preventDefault();
    const name = friendName.value.trim();
    if (name === '') {
      setInvalid(friendName, true);
      friendStatus.show(STATUS.noName, 'bad');
      friendName.focus();
      return Effect.void;
    }
    setInvalid(friendName, false);
    return Effect.gen(function* () {
      const key = yield* whileBusy(importPublicKeyPem(friendKey.value), friendButton);
      const before = yield* Ref.get(state);
      const after = yield* update((current) => addFriend(current, newFriend(name, key)));
      return after.friends.length > before.friends.length ? STATUS.friendAdded : STATUS.friendKnown;
    }).pipe(
      Effect.match({
        onFailure: (error) => {
          setInvalid(friendKey, true);
          friendStatus.show(friendKeyMessage(error), 'bad');
          friendKey.focus();
        },
        onSuccess: (text) => {
          friendName.value = '';
          friendKey.value = '';
          setInvalid(friendKey, false);
          clearSealed();
          friendStatus.clear();
          addFriendDetails.open = false;
          friendSelect.focus();
          announce(friendSelect, text);
        },
      })
    );
  });

  listen(friendName, 'input', () =>
    Effect.sync(() => {
      setInvalid(friendName, false);
    })
  );

  listen(friendKey, 'input', () =>
    Effect.sync(() => {
      setInvalid(friendKey, false);
    })
  );

  listen(messageField, 'input', () =>
    Ref.get(state).pipe(
      Effect.flatMap((current) =>
        Effect.sync(() => {
          showMessageBytes(current);
          clearSealed();
        })
      )
    )
  );

  listen(encryptForm, 'submit', (event) => {
    event.preventDefault();
    return Effect.gen(function* () {
      const friend = selectedFriend(yield* Ref.get(state));
      if (Option.isNone(friend)) {
        encryptStatus.show(STATUS.noFriend, 'bad');
        addFriendDetails.open = true;
        friendName.focus();
        return;
      }
      yield* whileBusy(encrypt(friend.value.key, messageField.value), encryptButton).pipe(
        Effect.match({
          onFailure: (error) => {
            setInvalid(messageField, true);
            encryptStatus.show(encryptErrorMessage(error), 'bad');
            messageField.focus();
          },
          onSuccess: (ciphertext) => {
            sealedField.value = ciphertext;
            setInvalid(messageField, false);
            setState('locked');
            shareMessageStatus.clear();
            encryptStatus.show(STATUS.encrypted, 'good');
            fadeIn(sealedField);
            moveFocus(shareMessageButton, shareMessageButton);
          },
        })
      );
    });
  });

  listen(copySealedButton, 'click', () => copyField(copySealedButton, shareMessageStatus));
  listen(shareMessageButton, 'click', () => share(shareMessageButton, shareMessageStatus));
});

import { Effect, Ref } from 'effect';
import { type Keyring, restoreKeyring, toSaved } from '../lib/keyring';
import { shareKeyText, shareMessageText, STATUS } from '../lib/messages';
import { loadSavedKeyring, pruneStorage, saveKeyring } from '../lib/storage';

export type Tone = 'good' | 'bad' | 'busy';

export type PanelState = 'idle' | 'locked' | 'opened';

export type StatusLine = {
  readonly show: (text: string, tone: Tone) => void;
  readonly clear: () => void;
};

export type Session = {
  readonly state: Ref.Ref<Keyring>;
  readonly update: (change: (current: Keyring) => Keyring) => Effect.Effect<Keyring>;
};

const OFFLINE_PAGES = ['/', '/send/', '/open/'];

const FADE_MILLIS = 200;
const REDUCED_FADE_MILLIS = 120;

const busyButtons = document.querySelectorAll<HTMLButtonElement>('[data-busy-disable]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export const getElement = <T extends Element>(selector: string, elementType: new () => T): T => {
  const element = document.querySelector(selector);
  if (!(element instanceof elementType)) throw new TypeError(`Missing ${selector}`);
  return element;
};

export const statusLine = (selector: string): StatusLine => {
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

export const announce = (button: HTMLElement, text: string): void => {
  const announcer = button.closest('section, dialog')?.querySelector('[data-announcer]');
  if (announcer) announcer.textContent = text;
};

const setBusy = (isBusy: boolean): void => {
  for (const button of busyButtons) button.disabled = isBusy;
};

export const whileBusy = <A, E>(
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

export const setInvalid = (
  field: HTMLTextAreaElement | HTMLInputElement,
  isInvalid: boolean
): void => {
  if (isInvalid) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
};

export const fadeIn = (element: HTMLElement): void => {
  element.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: reducedMotion.matches ? REDUCED_FADE_MILLIS : FADE_MILLIS,
    easing: 'ease-out',
  });
};

export const moveFocus = (target: HTMLElement, container: HTMLElement): void => {
  target.focus({ preventScroll: true });
  container.scrollIntoView({ block: 'nearest' });
};

export const option = (value: string, text: string): HTMLOptionElement => {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
};

export const listen = <K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => Effect.Effect<void>
): void => {
  target.addEventListener(type, (event) => {
    Effect.runFork(handler(event));
  });
};

const textOf = (id: string): string => {
  const field = document.querySelector(`#${CSS.escape(id)}`);
  if (field instanceof HTMLTextAreaElement) return field.value;
  return field?.textContent ?? '';
};

export const copyField = (button: HTMLButtonElement, status: StatusLine): Effect.Effect<void> => {
  const id = button.dataset['copy'] ?? '';
  const text = textOf(id);
  if (text === '') return Effect.void;
  return Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
    Effect.match({
      onFailure: () => {
        const field = document.querySelector(`#${CSS.escape(id)}`);
        if (field instanceof HTMLTextAreaElement) field.select();
        else if (field) window.getSelection()?.selectAllChildren(field);
        status.show(STATUS.copyFailed, 'bad');
      },
      onSuccess: () => {
        button.toggleAttribute('data-copied', true);
        announce(button, STATUS.copied);
      },
    }),
    Effect.andThen(Effect.sleep('1500 millis')),
    Effect.andThen(
      Effect.sync(() => {
        button.toggleAttribute('data-copied', false);
        announce(button, '');
      })
    )
  );
};

const pageUrl = (path: '/send/' | '/open/'): string => new URL(path, location.href).href;

const shareText = (button: HTMLButtonElement): string => {
  const text = textOf(button.dataset['share'] ?? '').trim();
  if (text === '') return '';
  return button.dataset['shareKind'] === 'message'
    ? shareMessageText(pageUrl('/open/'), text)
    : shareKeyText(pageUrl('/send/'), text);
};

const copyShared = (text: string, status: StatusLine): Effect.Effect<void> =>
  Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
    Effect.match({
      onFailure: () => {
        status.show(STATUS.copyFailed, 'bad');
      },
      onSuccess: () => {
        status.show(STATUS.sharedByCopy, 'good');
      },
    })
  );

const isCancel = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError';

export const share = (button: HTMLButtonElement, status: StatusLine): Effect.Effect<void> => {
  const text = shareText(button);
  if (text === '') {
    status.show(STATUS.nothingToShare, 'bad');
    return Effect.void;
  }
  status.clear();
  if (!('canShare' in navigator) || !navigator.canShare({ text })) {
    return copyShared(text, status);
  }
  return Effect.tryPromise({
    try: () => navigator.share({ text }),
    catch: (error) => error,
  }).pipe(Effect.catch((error) => (isCancel(error) ? Effect.void : copyShared(text, status))));
};

const keepOffline = (): Effect.Effect<void> =>
  'serviceWorker' in navigator
    ? Effect.tryPromise(async () => {
        await navigator.serviceWorker.register('/sw.js');
        if (navigator.serviceWorker.controller === null) {
          await new Promise((resolve) => {
            navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
          });
        }
        await Promise.all(OFFLINE_PAGES.map((path) => fetch(path)));
      }).pipe(Effect.ignore)
    : Effect.void;

export const boot = (
  bootStatus: StatusLine,
  show: (keyring: Keyring) => void,
  wire: (session: Session) => void
): void => {
  const program = Effect.gen(function* () {
    if (!window.isSecureContext) {
      bootStatus.show(STATUS.insecure, 'bad');
      return;
    }
    yield* Effect.forkDetach(keepOffline());
    yield* pruneStorage();
    const keyring = yield* restoreKeyring(yield* loadSavedKeyring());
    yield* saveKeyring(toSaved(keyring));
    const state = yield* Ref.make(keyring);
    const update = (change: (current: Keyring) => Keyring): Effect.Effect<Keyring> =>
      Ref.updateAndGet(state, change).pipe(
        Effect.tap((next) => saveKeyring(toSaved(next))),
        Effect.tap((next) =>
          Effect.sync(() => {
            show(next);
          })
        )
      );
    setBusy(false);
    show(keyring);
    bootStatus.clear();
    wire({ state, update });
  }).pipe(
    Effect.catchTag('GenerateFailed', () =>
      Effect.sync(() => {
        bootStatus.show(STATUS.generateFailed, 'bad');
      })
    )
  );
  Effect.runFork(program);
};

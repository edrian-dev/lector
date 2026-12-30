// The keyboard shortcuts, configured in the options page. A shortcut only
// keeps the key from the page when it actually does something.
import { ACTIONS, DEFAULT_SHORTCUTS, matchShortcut, readShortcuts, type Action } from '../core/shortcuts';
import { send } from '../shared/store-messages';
import { onStoreChanged } from './changes';
import { BOOK_CONTENT_ID } from './marks';

/** Returns whether it did anything. */
export type Handler = (bookContent: Element) => boolean;

/** Whether the keys are going into a text field of the page, not of ours. */
function isTypingInPage(event: KeyboardEvent): boolean {
  const path = event.composedPath();
  if (path.some((node) => node instanceof HTMLElement && node.id === 'lector-root')) return false;
  const target = path[0];
  return (
    target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

export function startShortcuts(handlers: Record<Action, Handler>): void {
  let shortcuts = DEFAULT_SHORTCUTS;
  let asked = 0;

  function load(): void {
    const current = ++asked;
    send({ type: 'store:get-settings' })
      .then(({ atajos }) => {
        // A later question has the newer answer.
        if (current === asked) shortcuts = readShortcuts(atajos);
      })
      // The ones it had keep working.
      .catch(() => {});
  }
  onStoreChanged(load);
  load();

  document.addEventListener(
    'keydown',
    (event) => {
      const action = ACTIONS.find((name) => matchShortcut(event, shortcuts[name]));
      if (!action || event.repeat || isTypingInPage(event)) return;
      const bookContent = document.getElementById(BOOK_CONTENT_ID);
      if (bookContent && handlers[action](bookContent)) event.preventDefault();
    },
    { capture: true },
  );
}

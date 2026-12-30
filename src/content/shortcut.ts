// Alt/Option + Shift + M hides or shows every mark, in every tab.
import { send } from '../shared/store-messages';
import { showToast } from '../ui/card';
import { BOOK_CONTENT_ID, type Marks } from './marks';

/** Whether the keys are going into some text field, the site's or ours. */
function isTyping(event: KeyboardEvent): boolean {
  const target = event.composedPath()[0];
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

export function startShortcut(marks: Marks): void {
  document.addEventListener(
    'keydown',
    (event) => {
      // By physical key: with Option, macOS types a different character.
      if (event.code !== 'KeyM' || !event.altKey || !event.shiftKey) return;
      if (event.ctrlKey || event.metaKey || event.repeat || isTyping(event)) return;
      const root = document.getElementById(BOOK_CONTENT_ID);
      if (!root) return;
      event.preventDefault();
      const visible = !marks.visible();
      void send({ type: 'store:set-visible', visible })
        .then(async () => {
          await marks.refresh();
          showToast(visible ? 'Marcas visibles' : 'Marcas ocultas', root);
        })
        .catch(() => showToast('Recarga la página para seguir usando Lector.', root));
    },
    { capture: true },
  );
}

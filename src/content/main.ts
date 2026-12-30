// Option/Alt + click on a word of the book opens a tooltip with its meaning,
// where it can be saved. Saved words stay marked. The book is read-only.
import { lookupAt, type Lookup } from '../core/lookup';
import { selectionToPhrase } from '../core/phrase';
import { caretAt } from './caret';
import { startHover } from './hover';
import { BOOK_CONTENT_ID, startMarks } from './marks';
import { createOpener } from './open';
import { startShortcuts } from './shortcut';

// Slack around the word's boxes, in CSS pixels.
const HIT_TOLERANCE = 2;

function isLookupGesture(event: MouseEvent): boolean {
  return (
    event.altKey && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey
  );
}

function isOnRange(range: Range, x: number, y: number): boolean {
  return [...range.getClientRects()].some(
    (rect) =>
      x >= rect.left - HIT_TOLERANCE &&
      x <= rect.right + HIT_TOLERANCE &&
      y >= rect.top - HIT_TOLERANCE &&
      y <= rect.bottom + HIT_TOLERANCE,
  );
}

/** The word of the book under the pointer, when the event asks for a lookup. */
function lookupFromEvent(event: MouseEvent): Lookup | null {
  if (!isLookupGesture(event)) return null;
  // Resolved on every event: the app replaces the chapter in place.
  const root = document.getElementById(BOOK_CONTENT_ID);
  if (!root || !(event.target instanceof Node) || !root.contains(event.target)) return null;
  const caret = caretAt(event.clientX, event.clientY);
  if (!caret) return null;
  const found = lookupAt(root, caret.node, caret.offset);
  return found && isOnRange(found.range, event.clientX, event.clientY) ? found : null;
}

// Prevented on mousedown so that no selection starts, which would open the
// reader's own menu.
document.addEventListener(
  'mousedown',
  (event) => {
    if (lookupFromEvent(event)) event.preventDefault();
  },
  { capture: true },
);

const marks = startMarks();
const hover = startHover(marks);
const opener = createOpener(marks, () => hover.hide());

/** The phrase shortcut: a new phrase, or else into the tooltip already open. */
function lookUpSelection(root: Element): boolean {
  const selected = getSelection();
  // A copy: the user's selection is only ever read.
  const range = selected && selected.rangeCount > 0 ? selected.getRangeAt(0).cloneRange() : null;
  const found = range && selectionToPhrase(root, range);
  const open = opener.openPhrase();
  if (!found) {
    open?.focus();
    return open !== null;
  }
  if (open && shown && sameSelection(range!, shown)) open.focus();
  else opener.phrase(found, range!, root);
  shown = range!;
  return true;
}
let shown: Range | null = null;

const sameSelection = (a: Range, b: Range) =>
  a.startContainer === b.startContainer &&
  a.startOffset === b.startOffset &&
  a.endContainer === b.endContainer &&
  a.endOffset === b.endOffset;

startShortcuts({
  frase: lookUpSelection,
  buscar(root) {
    opener.search(root);
    return true;
  },
  marcas(root) {
    void opener.toggleMarks(root);
    return true;
  },
});

// Prevented on click so that Alt + click on a link does not download it.
document.addEventListener(
  'click',
  (event) => {
    const found = lookupFromEvent(event);
    if (!found) return;
    event.preventDefault();
    const root = document.getElementById(BOOK_CONTENT_ID);
    if (root) opener.word(found, root);
  },
  { capture: true },
);

// Option/Alt + click on a word of the book logs the word and its sentence.
// Read-only: nothing is inserted or modified, and no node outlives an event.
import { lookupAt, type Lookup } from '../core/lookup';
import { caretAt } from './caret';

const BOOK_CONTENT_ID = 'book-content';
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

// Prevented on click so that Alt + click on a link does not download it.
document.addEventListener(
  'click',
  (event) => {
    const found = lookupFromEvent(event);
    if (!found) return;
    event.preventDefault();
    const { palabra, oracion } = found;
    // The plain-text copy keeps the result readable where objects are collapsed.
    console.log('[lector]', { palabra, oracion }, `palabra: ${palabra} | oracion: ${oracion}`);
  },
  { capture: true },
);

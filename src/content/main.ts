// Option/Alt + click on a word of the book opens a tooltip with its meaning.
// The book is read-only, and no node outlives the open tooltip.
import { lookupAt, type Lookup } from '../core/lookup';
import type { LookupRequest, LookupResponse } from '../shared/messages';
import { openTooltip } from '../ui/tooltip';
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

/** An extension that was reloaded or removed leaves its scripts orphaned. */
async function ask(request: LookupRequest): Promise<LookupResponse> {
  return chrome.runtime.sendMessage(request);
}

async function showMeaning(found: Lookup): Promise<void> {
  const root = document.getElementById(BOOK_CONTENT_ID);
  if (!root) return;
  const { palabra, oracion, offsetInSentence } = found;
  const tooltip = openTooltip(found, root);
  try {
    tooltip.show(await ask({ type: 'lookup', palabra, oracion, offsetInSentence }));
  } catch {
    tooltip.fail(
      chrome.runtime?.id
        ? 'No se pudo completar la consulta. Inténtalo de nuevo.'
        : 'Recarga la página para seguir usando Lector.',
    );
  }
}

// Prevented on click so that Alt + click on a link does not download it.
document.addEventListener(
  'click',
  (event) => {
    const found = lookupFromEvent(event);
    if (!found) return;
    event.preventDefault();
    void showMeaning(found);
  },
  { capture: true },
);

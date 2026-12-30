// Option/Alt + click on a word of the book opens a tooltip with its meaning,
// where it can be saved. Saved words stay marked. The book is read-only.
import { contextAt, snapshot } from '../core/anchor';
import { lookupAt, type Lookup } from '../core/lookup';
import { termSpan } from '../core/store/span';
import type { LookupRequest, LookupResponse } from '../shared/messages';
import { send, type OpenOptionsRequest } from '../shared/store-messages';
import type { SavePort } from '../ui/saved';
import { openTooltip, type Tooltip } from '../ui/tooltip';
import { caretAt } from './caret';
import { startHover } from './hover';
import { BOOK_CONTENT_ID, startMarks } from './marks';
import { startShortcut } from './shortcut';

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

const marks = startMarks();
const hover = startHover(marks);
startShortcut(marks);

let tooltip: Tooltip | undefined;
marks.onRepaint(() => tooltip?.refresh());

/**
 * Saving from one open tooltip. The context is copied now, as text: the
 * paragraph may be rewritten before the user decides to save.
 */
function savePort(found: Lookup, root: Element): SavePort {
  const { palabra, oracion, offsetInSentence, range } = found;
  const pathname = location.pathname;
  const place = snapshot(root, range);
  const saved = new Set<string>();

  return {
    items: () => marks.savedAt(range, saved),
    async save(choice) {
      if (!place) throw new Error('No block around the word');
      const span =
        choice.origen === 'manual'
          ? { start: offsetInSentence, end: offsetInSentence + palabra.length }
          : termSpan(oracion, offsetInSentence, choice.termino);
      const context = contextAt(
        place.text,
        place.start + span.start - offsetInSentence,
        place.start + span.end - offsetInSentence,
      );
      const input = { ...choice, ...context, pathname };
      const { aparicionId } = await send({ type: 'store:save', input });
      saved.add(aparicionId);
      await marks.refresh();
    },
    async edit(entradaId, significado, nota) {
      await send({ type: 'store:edit', entradaId, significado, nota });
      await marks.refresh();
    },
    async remove(aparicionId) {
      await send({ type: 'store:delete-aparicion', aparicionId });
      await marks.refresh();
    },
    openOptions() {
      const request: OpenOptionsRequest = { type: 'options:open' };
      void chrome.runtime?.sendMessage(request);
    },
  };
}

async function showMeaning(found: Lookup): Promise<void> {
  const root = document.getElementById(BOOK_CONTENT_ID);
  if (!root) return;
  const { palabra, oracion, offsetInSentence } = found;
  hover.hide();
  const opened = openTooltip(found, root, savePort(found, root));
  tooltip = opened;
  try {
    opened.show(await ask({ type: 'lookup', palabra, oracion, offsetInSentence }));
  } catch {
    opened.fail(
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

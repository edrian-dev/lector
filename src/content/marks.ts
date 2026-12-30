// Paints the saved words of the current chapter with the CSS Custom Highlight
// API, and keeps them painted while the reader changes the book. Ranges live
// only until the next repaint; the book's DOM is never written to.
import { anchorAll, type Anchor } from '../core/anchor';
import { paintProjection } from '../core/store/projection';
import { STORAGE_KEY, type Stored } from '../core/store/types';
import type { EstadoChange } from '../core/store/reducers';
import { send, type PathView } from '../shared/store-messages';
import type { SavedItem } from '../ui/saved';

export const BOOK_CONTENT_ID = 'book-content';
const HIGHLIGHT_NAME = 'lector-guardada';
const DEBOUNCE_MS = 200;
// A page that never stops changing must still be painted.
const MAX_WAIT_MS = 1000;
// States are written only once the chapter has been quiet: content and URL do
// not have to change at the same moment.
const SETTLE_MS = 1000;

/** One painted place, with everything saved there. */
export interface Mark {
  range: Range;
  items: SavedItem[];
}

export interface Marks {
  /** Reads the store again and repaints at once. */
  refresh(): Promise<void>;
  /**
   * What is saved over `word`, longest place first, plus the given appearances
   * wherever they are.
   */
  savedAt(word: Range | null, also: ReadonlySet<string>): SavedItem[];
  /** The painted places; empty while marks are hidden. */
  painted(): readonly Mark[];
  visible(): boolean;
  onRepaint(listener: () => void): void;
}

interface View extends PathView {
  pathname: string;
}

const sameRange = (a: Range, b: Range) =>
  a.startContainer === b.startContainer &&
  a.startOffset === b.startOffset &&
  a.endContainer === b.endContainer &&
  a.endOffset === b.endOffset;

const overlaps = (a: Range, b: Range) =>
  a.startContainer.isConnected &&
  b.startContainer.isConnected &&
  a.compareBoundaryPoints(Range.END_TO_START, b) < 0 &&
  a.compareBoundaryPoints(Range.START_TO_END, b) > 0;

export function startMarks(): Marks {
  let root: Element | null = null;
  let view: View | null = null;
  let marks: Mark[] = [];
  let anchors = new Map<string, Anchor>();
  let sequence = 0;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let waitingSince = 0;
  let pending = '';
  let latest: Promise<void> = Promise.resolve();
  const listeners: (() => void)[] = [];
  const stats = { repaints: 0, mutationsSeen: 0, lastRepaintMs: 0, estadoWrites: 0 };

  // Only development builds tell the tests what happens in here.
  function report(): void {
    if (LECTOR_DEV) document.documentElement.dataset['lectorDebug'] = JSON.stringify(stats);
  }

  function paint(): void {
    if (view?.marcasVisibles && marks.length > 0) {
      CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...marks.map(({ range }) => range)));
    } else {
      CSS.highlights.delete(HIGHLIGHT_NAME);
    }
    for (const listener of listeners) listener();
  }

  function cancelStates(): void {
    clearTimeout(settle);
    pending = '';
  }

  function clear(): void {
    cancelStates();
    marks = [];
    anchors = new Map();
    paint();
  }

  function scheduleStates(of: View): void {
    const changes = (): EstadoChange[] =>
      of.apariciones.flatMap((item) => {
        const estado = anchors.get(item.id)?.estado;
        return estado && estado !== item.estado ? [{ id: item.id, estado }] : [];
      });
    const next = JSON.stringify([of.pathname, changes()]);
    // A page that keeps changing must not postpone the same news for ever.
    if (next === pending) return;
    cancelStates();
    if (changes().length === 0) return;
    pending = next;
    settle = setTimeout(() => {
      pending = '';
      if (of !== view || location.pathname !== of.pathname) return;
      const cambios = changes();
      if (cambios.length === 0) return;
      for (const { id, estado } of cambios) of.apariciones.find((item) => item.id === id)!.estado = estado;
      stats.estadoWrites += 1;
      report();
      // Orphaned after an extension reload: there is nothing left to tell.
      send({ type: 'store:set-estados', cambios }).catch(() => {});
    }, SETTLE_MS);
  }

  function repaint(): void {
    clearTimeout(debounce);
    waitingSince = 0;
    if (!root || !view) return;
    if (view.pathname !== location.pathname) return void refresh();
    const started = performance.now();
    const found = view.apariciones.length > 0 ? anchorAll(root, view.apariciones) : new Map<string, Anchor>();
    // No text yet: nothing can be said about any word.
    if (!found) return clear();
    anchors = found;
    marks = [];
    const entradas = new Map(view.entradas.map((entrada) => [entrada.id, entrada]));
    for (const aparicion of view.apariciones) {
      const anchor = anchors.get(aparicion.id);
      const entrada = entradas.get(aparicion.entradaId);
      if (anchor?.estado !== 'localizada' || !entrada) continue;
      const item = { entrada, aparicion, painted: true };
      const same = marks.find(({ range }) => sameRange(range, anchor.range));
      if (same) same.items.push(item);
      else marks.push({ range: anchor.range, items: [item] });
    }
    paint();
    stats.repaints += 1;
    stats.lastRepaintMs = performance.now() - started;
    report();
    scheduleStates(view);
  }

  function schedule(): void {
    waitingSince ||= performance.now();
    if (performance.now() - waitingSince > MAX_WAIT_MS) return repaint();
    clearTimeout(debounce);
    debounce = setTimeout(repaint, DEBOUNCE_MS);
  }

  function refresh(): Promise<void> {
    latest = load(++sequence);
    return latest;
  }

  async function load(current: number): Promise<void> {
    if (!root) return;
    const pathname = location.pathname;
    let answer: PathView;
    try {
      answer = await send({ type: 'store:get-for-path', pathname });
    } catch (error) {
      if (current !== sequence) return latest;
      if (chrome.runtime?.id) console.warn('[lector]', error);
      view = null;
      return clear();
    }
    // A later request has the newer answer: done when that one is.
    if (current !== sequence) return latest;
    cancelStates();
    view = { ...answer, pathname };
    repaint();
  }

  const chapter = new MutationObserver((records) => {
    stats.mutationsSeen += records.length;
    report();
    // The whole chapter was swapped: its ranges mean nothing now.
    if (records.some((record) => record.target === root && record.type === 'childList')) clear();
    schedule();
  });

  // Until the book shows up, and on pages of the site that have none.
  const waiting = new MutationObserver(() => {
    if (document.getElementById(BOOK_CONTENT_ID)) check();
  });

  function check(): void {
    const found = document.getElementById(BOOK_CONTENT_ID);
    if (found !== root) {
      chapter.disconnect();
      waiting.disconnect();
      root = found;
      view = null;
      clear();
      if (root) {
        chapter.observe(root, { childList: true, characterData: true, subtree: true });
        void refresh();
      } else {
        waiting.observe(document.body, { childList: true, subtree: true });
      }
    } else if (root && view && view.pathname !== location.pathname) {
      clear();
      void refresh();
    } else if (!root) {
      waiting.observe(document.body, { childList: true, subtree: true });
    }
  }

  // The app changes chapter without loading a document. `pushState` fires no
  // event of its own, but the Navigation API reports it.
  window.addEventListener('popstate', () => check());
  window.navigation?.addEventListener('currententrychange', () => check());

  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEY];
    if (area !== 'local' || !change || !root) return;
    const { pathname } = location;
    if (paintProjection(change.oldValue, pathname) !== paintProjection(change.newValue, pathname)) {
      return void refresh();
    }
    // Only states changed: remember them, and do not repaint.
    const next = change.newValue as Stored | undefined;
    for (const item of view?.apariciones ?? []) item.estado = next?.apariciones[item.id]?.estado ?? item.estado;
  });

  check();

  return {
    refresh,
    savedAt(word, also) {
      // A saved phrase comes before a saved word inside it.
      const items = marks
        .filter(({ range }) => word && overlaps(range, word))
        .sort((a, b) => b.range.toString().length - a.range.toString().length)
        .flatMap((mark) => mark.items);
      const listed = new Set(items.map((item) => item.aparicion.id));
      for (const aparicion of view?.apariciones ?? []) {
        const entrada = view!.entradas.find((item) => item.id === aparicion.entradaId);
        if (!entrada || listed.has(aparicion.id) || !also.has(aparicion.id)) continue;
        items.push({ entrada, aparicion, painted: anchors.get(aparicion.id)?.estado === 'localizada' });
      }
      return items;
    },
    painted: () => (view?.marcasVisibles ? marks : []),
    visible: () => view?.marcasVisibles ?? true,
    onRepaint: (listener) => listeners.push(listener),
  };
}

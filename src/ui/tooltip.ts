// The tooltip, in the extension's shadow host. Nothing inside the book is
// touched, and the word's Range is held only while the tooltip is open.
import { placeTooltip } from '../core/placement';
import type { LookupResponse } from '../shared/messages';
import { ensureShadow, readerTheme } from './host';
import { el, resultContent, sentenceParagraph } from './render';
import { createSavePanel, type SavePort } from './saved';

const HIGHLIGHT_NAME = 'lector-activa';
const GAP = 8;

export interface TooltipTarget {
  palabra: string;
  oracion: string;
  offsetInSentence: number;
  range: Range;
}

export interface Tooltip {
  show(response: LookupResponse): void;
  fail(message: string): void;
  /** The saved words changed. */
  refresh(): void;
}

let closeCurrent: (() => void) | undefined;

export const isTooltipOpen = (): boolean => closeCurrent !== undefined;

export function openTooltip(target: TooltipTarget, bookContent: Element, port: SavePort): Tooltip {
  closeCurrent?.();

  const { palabra, oracion, offsetInSentence, range } = target;
  let anchor: Range | null = range;
  const path = location.pathname;
  const listeners = new AbortController();
  let frame = 0;

  const closeButton = el('button', { type: 'button', class: 'close', 'aria-label': 'Cerrar' }, '×');
  const status = el('p', { class: 'status', role: 'status' }, 'Buscando…');
  const results = el('div', { class: 'results' });
  const body = el('div', { class: 'body' });
  const panel = createSavePanel(port, { palabra, results, body, changed: () => position() });
  body.append(
    sentenceParagraph(oracion, palabra, offsetInSentence),
    panel.list,
    status,
    results,
    panel.form,
  );
  const dialog = el(
    'div',
    {
      class: 'dialog',
      role: 'dialog',
      'aria-label': `Significado de «${palabra}»`,
      tabindex: '-1',
      'data-theme': readerTheme(bookContent),
      'data-estado': 'cargando',
    },
    el('header', {}, el('h2', { lang: 'en' }, palabra), closeButton),
    body,
    panel.bar,
  );

  function close(): void {
    closeCurrent = undefined;
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    CSS.highlights.delete(HIGHLIGHT_NAME);
    anchor = null;
    dialog.remove();
  }

  function position(): void {
    // Also called while the panel is being built, before the dialog exists.
    if (!anchor || !dialog.isConnected) return;
    const rects = [...anchor.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
    const viewport = {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    };
    const visible = rects.some(
      (rect) =>
        rect.bottom > 0 && rect.top < viewport.height && rect.right > 0 && rect.left < viewport.width,
    );
    if (!visible || location.pathname !== path) return close();

    // Measured at its natural size; the scroll position survives the reset.
    const scrolled = body.scrollTop;
    dialog.style.maxHeight = '';
    const size = { width: dialog.offsetWidth, height: dialog.offsetHeight };
    const placement = placeTooltip({ anchorRects: rects, size, viewport, gap: GAP });
    dialog.style.left = `${placement.left}px`;
    dialog.style.top = `${placement.top}px`;
    dialog.style.maxHeight = placement.maxHeight === undefined ? '' : `${placement.maxHeight}px`;
    dialog.dataset['lado'] = placement.side;
    body.scrollTop = scrolled;
  }

  function schedule(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }

  // The app replaces the children of the container on a chapter change.
  const observer = new MutationObserver(close);

  ensureShadow().append(dialog);
  closeCurrent = close;
  observer.observe(bookContent, { childList: true });
  const active = new Highlight(range);
  // Above the mark of an already saved word.
  active.priority = 1;
  CSS.highlights.set(HIGHLIGHT_NAME, active);

  const options = { capture: true, signal: listeners.signal };
  closeButton.addEventListener('click', close);
  // Opening "Fuentes" changes the height, which may require a new place.
  dialog.addEventListener('toggle', schedule, options);
  document.addEventListener(
    'keydown',
    (event) => {
      // The first Esc leaves an open form, the next one the tooltip.
      if (event.key === 'Escape' && !panel.cancel()) close();
    },
    options,
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.composedPath().includes(dialog)) close();
    },
    options,
  );
  window.addEventListener(
    'popstate',
    () => {
      if (location.pathname !== path) close();
    },
    options,
  );
  window.addEventListener('scroll', schedule, { ...options, passive: true });
  window.addEventListener('resize', schedule, options);

  position();
  dialog.focus({ preventScroll: true });

  const settle = (state: 'listo' | 'error', message: string, content: HTMLElement[]) => {
    // Closed or replaced while the answer was on its way.
    if (!anchor) return;
    status.textContent = message;
    results.replaceChildren(...content);
    dialog.dataset['estado'] = state;
    panel.ready();
    position();
  };

  return {
    show(response) {
      if (!response.ok) return this.fail('No se pudo completar la consulta. Inténtalo de nuevo.');
      settle('listo', '', resultContent(response.result, response.atribuciones));
    },
    fail(message) {
      settle('error', message, []);
    },
    refresh() {
      if (anchor && dialog.dataset['estado'] !== 'cargando') panel.refresh();
    },
  };
}

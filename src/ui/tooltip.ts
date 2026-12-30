// The tooltip, in the extension's shadow host: for a word, a selected phrase
// or a typed search. Nothing inside the book is touched, and the Ranges are
// held only while it is open.
import { glossaryKey } from '../core/glossary';
import type { SenseAnswer } from '../core/model/suggest';
import { placeCorner, placeTooltip, revealScroll, type Box } from '../core/placement';
import type { GlossarySection } from '../core/resolve';
import type { TermInput } from '../core/store/reducers';
import { send } from '../shared/store-messages';
import { ensureShadow, readerTheme } from './host';
import { el, markSuggestion, translationSection, type EditTerm } from './render';
import { createSavePanel, type SavePort } from './saved';
import { termForm } from './term';

const HIGHLIGHT_NAME = 'lector-activa';
const GAP = 8;
// The reader's own selection menu appears 10 px below the selection, 408 x 43.
const NATIVE_MENU = '[data-testid="annotatable-add-popup"]';
const MENU_BAND = { width: 408, height: 60 };

export interface TooltipOptions {
  kind: 'palabra' | 'frase' | 'busqueda';
  /** The word or phrase; empty until something is typed in a search. */
  term: string;
  label: string;
  bookContent: Element;
  /** The word or phrase in the book; null for a search. */
  range: Range | null;
  /** Also left uncovered: what the user selected, beyond whole words. */
  selection?: Range;
  port: SavePort | null;
  /** Shown above the answer. */
  intro: Node[];
  /** Asks for the answer about `term` and builds it. Rejects with a message. */
  load: ((term: string, edit: EditTerm) => Promise<HTMLElement[]>) | null;
  /**
   * Asks which of the senses just shown fits or, when there are none, for a
   * translation. `onPending` says there is a wait. Never rejects.
   */
  suggest?: (onPending: () => void) => Promise<SenseAnswer>;
}

export interface Tooltip {
  /** The saved words changed. */
  refresh(): void;
  focus(): void;
  isOpen(): boolean;
  kind: TooltipOptions['kind'];
}

let closeCurrent: (() => void) | undefined;

export const isTooltipOpen = (): boolean => closeCurrent !== undefined;

const rectsOf = (range: Range): DOMRect[] =>
  [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);

/** The reader's menu if it is there; else the room where it would appear. */
function menuBoxes(selection: readonly Box[]): Box[] {
  const menu = document.querySelector(NATIVE_MENU)?.getBoundingClientRect();
  if (menu && menu.width > 0 && menu.height > 0) return [menu];
  if (selection.length === 0) return [];
  const left = Math.min(...selection.map((rect) => rect.left));
  const right = Math.max(...selection.map((rect) => rect.right));
  const bottom = Math.max(...selection.map((rect) => rect.bottom));
  const half = Math.max(right - left, MENU_BAND.width) / 2;
  const centre = (left + right) / 2;
  return [{ left: centre - half, right: centre + half, top: bottom, bottom: bottom + MENU_BAND.height }];
}

/** Whether pressing here must leave the page's selection alone. */
function keepsSelection(event: MouseEvent): boolean {
  const target = event.composedPath()[0] as HTMLElement;
  if (target.closest('textarea, input, label')) return false;
  // The scrollbar of the body still has to be draggable.
  return !(target.classList.contains('body') && event.offsetX >= target.clientWidth);
}

export function openTooltip(options: TooltipOptions): Tooltip {
  closeCurrent?.();

  const { kind, bookContent, port, load, intro } = options;
  let term = options.term;
  let anchor = options.range;
  let selection = options.selection;
  let open = true;
  let asked = 0;
  const path = location.pathname;
  const listeners = new AbortController();
  let frame = 0;

  const title = el('h2', kind === 'busqueda' && !term ? {} : { lang: 'en' }, term || 'Buscar');
  const closeButton = el('button', { type: 'button', class: 'close', 'aria-label': 'Cerrar' }, '×');
  const status = el('p', { class: 'status', role: 'status' });
  const results = el('div', { class: 'results' });
  const model = el('p', { class: 'model', 'aria-live': 'polite' });
  const glossary = el('div', { class: 'glossary-editor' });
  const body = el('div', { class: 'body' });
  const panel =
    port &&
    createSavePanel(port, { term: () => term, phrase: kind === 'frase', results, body, changed: () => position() });
  body.append(...intro);
  if (panel) body.append(panel.list);
  body.append(status, glossary);
  if (options.suggest) body.append(model);
  body.append(results);
  if (panel) body.append(panel.form);

  const dialog = el(
    'div',
    {
      class: 'dialog',
      role: 'dialog',
      'aria-label': options.label,
      tabindex: '-1',
      'data-kind': kind,
      'data-theme': readerTheme(bookContent),
      'data-estado': 'listo',
    },
    el('header', {}, title, closeButton),
    body,
  );
  if (panel) dialog.append(panel.bar);

  function close(): void {
    open = false;
    closeCurrent = undefined;
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    CSS.highlights.delete(HIGHLIGHT_NAME);
    anchor = null;
    selection = undefined;
    dialog.remove();
  }

  function position(): void {
    // Also called while the panel is being built, before the dialog exists.
    if (!open || !dialog.isConnected) return;
    const viewport = {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    };
    if (location.pathname !== path) return close();

    // Measured at its natural size; the scroll position survives the reset.
    const scrolled = body.scrollTop;
    dialog.style.maxHeight = '';
    const size = { width: dialog.offsetWidth, height: dialog.offsetHeight };

    if (!anchor) {
      const { left, top } = placeCorner(size, viewport, menuBoxes([]));
      dialog.style.left = `${left}px`;
      dialog.style.top = `${top}px`;
    } else {
      const rects = [...rectsOf(anchor), ...(selection ? rectsOf(selection) : [])];
      const visible = rects.some(
        (rect) => rect.bottom > 0 && rect.top < viewport.height && rect.right > 0 && rect.left < viewport.width,
      );
      if (!visible) return close();
      const avoid = kind === 'frase' ? menuBoxes(rects) : undefined;
      const placement = placeTooltip({ anchorRects: rects, size, viewport, gap: GAP, ...(avoid ? { avoid } : {}) });
      dialog.style.left = `${placement.left}px`;
      dialog.style.top = `${placement.top}px`;
      dialog.style.maxHeight = placement.maxHeight === undefined ? '' : `${placement.maxHeight}px`;
      dialog.dataset['lado'] = placement.side;
    }
    body.scrollTop = scrolled;
  }

  function schedule(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }

  async function ask(): Promise<void> {
    if (!load || !term) return;
    const current = ++asked;
    status.textContent = 'Buscando…';
    dialog.dataset['estado'] = 'cargando';
    model.replaceChildren();
    delete dialog.dataset['modelo'];
    position();
    let content: HTMLElement[] = [];
    let problem = '';
    try {
      content = await load(term, editTerm);
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    // Closed, replaced or asked again while the answer was on its way.
    if (!open || current !== asked) return;
    status.textContent = problem;
    results.replaceChildren(...content);
    dialog.dataset['estado'] = problem ? 'error' : 'listo';
    panel?.ready();
    position();
    if (!problem) void suggest(current);
  }

  /** After the local answer: it is complete and usable without this. */
  async function suggest(current: number): Promise<void> {
    if (!options.suggest) return;
    // Closed, another lookup opened or asked again: the answer is not for this.
    const stale = () => !open || current !== asked;
    let answered = false;
    const answer = await options.suggest(() => {
      if (stale() || answered) return;
      model.textContent = 'Consultando al modelo…';
      position();
    });
    answered = true;
    if (stale()) return;
    model.replaceChildren();
    if (answer.estado === 'error') model.textContent = answer.mensaje ?? '';
    if (answer.estado === 'elegida' && answer.eleccion) {
      const text = markSuggestion(results, answer.eleccion);
      // Heard by a screen reader; on screen the label on the sense says it.
      if (text !== null) model.append(el('span', { class: 'offscreen' }, `Sugerida por el modelo: ${text}`));
    }
    if (answer.estado === 'traducida' && answer.traduccion) {
      // Below the local "no result" message, which stays; but above senses
      // that do not fit, so that it is seen without scrolling past them.
      if (answer.descartadas) results.prepend(translationSection(answer.traduccion, { descartadas: true }));
      else results.append(translationSection(answer.traduccion));
      model.append(el('span', { class: 'offscreen' }, `Traducción del modelo: ${answer.traduccion}`));
    }
    dialog.dataset['modelo'] = answer.estado;
    if (answer.motivo) dialog.dataset['motivo'] = answer.motivo;
    else delete dialog.dataset['motivo'];
    position();
    reveal();
  }

  /**
   * Brings what the model added into the visible part of the tooltip. Only the
   * tooltip's own area moves, and not when the reader has already scrolled it.
   */
  function reveal(): void {
    const added = results.querySelector<HTMLElement>('.sense.suggested, [data-origen="modelo"]');
    if (!added || body.scrollTop !== 0) return;
    const area = body.getBoundingClientRect();
    const item = added.getBoundingClientRect();
    const top = item.top - area.top + body.scrollTop;
    const to = revealScroll(
      { scrollTop: body.scrollTop, height: body.clientHeight },
      { top, bottom: top + item.height },
    );
    if (to !== null) body.scrollTop = to;
  }

  function closeGlossary(): void {
    glossary.replaceChildren();
    position();
  }

  function showGlossary(values: TermInput, existing: boolean, own: boolean): void {
    const after = async (request: Promise<unknown>) => {
      await request;
      if (!open) return;
      closeGlossary();
      await ask();
      dialog.focus({ preventScroll: true });
    };
    const form = termForm(values, existing, {
      save: (input) => after(send({ type: 'store:save-term', term: input })),
      cancel: closeGlossary,
      ...(existing ? { hide: (termino) => after(send({ type: 'store:hide-term', termino, oculto: true })) } : {}),
      ...(own ? { discard: (termino) => after(send({ type: 'store:delete-term', termino })) } : {}),
    });
    glossary.replaceChildren(form);
    position();
    form.scrollIntoView({ block: 'nearest' });
    form.querySelector<HTMLInputElement | HTMLTextAreaElement>(existing ? 'textarea' : 'input')!.focus({
      preventScroll: true,
    });
  }

  function editTerm(section: GlossarySection): void {
    const { termino, variantes = [], explicacion, ejemplo, nota = '', propio = false } = section;
    showGlossary({ termino, variantes, explicacion, ejemplo, nota }, true, propio);
  }

  if (panel) {
    const add = el('button', { type: 'button', class: 'link' }, 'Añadir al glosario');
    add.addEventListener('click', () => {
      // Already there: edit it, instead of replacing it with a blank one.
      const known = [...results.querySelectorAll<HTMLElement>('[data-origen="glosario"]')].find(
        (element) => glossaryKey(element.dataset['termino'] ?? '') === glossaryKey(term),
      );
      const edit = known?.querySelector<HTMLButtonElement>('button.link');
      if (edit) return edit.click();
      showGlossary({ termino: term, variantes: [], explicacion: '', ejemplo: '', nota: '' }, false, false);
    });
    panel.bar.querySelector('.search-open')!.before(add);
  }

  let input: HTMLInputElement | undefined;
  if (kind === 'busqueda') {
    input = el('input', { type: 'text', maxlength: '200', enterkeyhint: 'search' });
    const form = el(
      'form',
      { class: 'search' },
      el('label', {}, el('span', {}, 'Buscar palabra o expresión'), input),
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const typed = input!.value.replace(/\s+/g, ' ').trim();
      if (!typed) return;
      term = typed;
      title.textContent = typed;
      title.setAttribute('lang', 'en');
      glossary.replaceChildren();
      void ask();
    });
    body.prepend(form);
  }

  // The app replaces the children of the container on a chapter change.
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.target === bookContent)) close();
    // The reader's menu, a sibling of the book, came or went.
    else schedule();
  });

  ensureShadow().append(dialog);
  closeCurrent = close;
  observer.observe(bookContent, { childList: true });
  if (bookContent.parentElement) observer.observe(bookContent.parentElement, { childList: true });
  if (anchor) {
    const active = new Highlight(anchor);
    // Above the mark of an already saved word.
    active.priority = 1;
    CSS.highlights.set(HIGHLIGHT_NAME, active);
  }

  const capture = { capture: true, signal: listeners.signal };
  closeButton.addEventListener('click', close);
  if (kind !== 'palabra') {
    dialog.addEventListener('mousedown', (event) => {
      if (keepsSelection(event)) event.preventDefault();
    });
  }
  // Opening a disclosure changes the height, which may require a new place.
  dialog.addEventListener('toggle', schedule, capture);
  dialog.addEventListener('click', schedule, capture);
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      // The first Esc leaves an open form, the next one the tooltip.
      if (glossary.hasChildNodes()) closeGlossary();
      else if (!panel?.cancel()) close();
    },
    capture,
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.composedPath().includes(dialog)) close();
    },
    capture,
  );
  window.addEventListener(
    'popstate',
    () => {
      if (location.pathname !== path) close();
    },
    capture,
  );
  window.addEventListener('scroll', schedule, { ...capture, passive: true });
  window.addEventListener('resize', schedule, capture);

  position();
  // Focusing a box of ours keeps the page's selection in Chromium; focusing a
  // text field does not, so only a search, which has none to keep, does that.
  (input ?? dialog).focus({ preventScroll: true });

  // A phrase can be saved before the answer arrives.
  if (kind === 'frase') panel?.ready();
  if (load) void ask();
  position();

  return {
    kind,
    refresh() {
      if (open && dialog.dataset['estado'] !== 'cargando' && term) panel?.refresh();
    },
    focus: () => dialog.focus({ preventScroll: true }),
    isOpen: () => open,
  };
}

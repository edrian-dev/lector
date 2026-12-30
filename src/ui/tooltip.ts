// The tooltip, in the extension's shadow host: for a word, a selected phrase
// or a typed search. Nothing inside the book is touched, and the Ranges are
// held only while it is open.
import { glossaryKey } from '../core/glossary';
import type { Tarjeta } from '../core/model/card';
import type { CardAnswer } from '../core/model/suggest';
import { placeCorner, placeTooltip, type Box } from '../core/placement';
import type { GlossarySection } from '../core/resolve';
import type { TermInput } from '../core/store/reducers';
import { send } from '../shared/store-messages';
import { ensureShadow, readerTheme } from './host';
import { el, type EditTerm } from './render';
import { createSavePanel, type SavePort } from './saved';
import { termForm } from './term';
import { cardChips, cardView, errorView, skeletonView } from './vocab-card';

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
  /** The optional model, for a word of the book. */
  model?: {
    /** Asks for the card. `onPending` says there is a wait. Never rejects. */
    ask(onPending: () => void): Promise<CardAnswer>;
    /** Where the word is in its sentence, to quote it. */
    sentence: { oracion: string; offset: number };
  };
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
  let consulted = 0;
  const path = location.pathname;
  const listeners = new AbortController();
  let frame = 0;

  const title = el('h2', kind === 'busqueda' && !term ? {} : { lang: 'en' }, term || 'Buscar');
  // Pronunciation and chips of a card, beside and below the word.
  const facts = el('div', { class: 'facts' });
  const heading = el('div', { class: 'heading' }, title, facts);
  const closeButton = el('button', { type: 'button', class: 'close', 'aria-label': 'Cerrar' }, '×');
  const status = el('p', { class: 'status', role: 'status' });
  const results = el('div', { class: 'results', id: 'lector-dictionary' });
  // Kept in the tree while empty, so that what appears in it is announced.
  const modelStatus = el('p', { class: 'model', role: 'status' });
  const modelArea = el('div', { class: 'model-area' });
  const toggle = el('button', { type: 'button', class: 'link toggle', 'aria-controls': results.id });
  // The card on screen, whose translation is what saving proposes.
  let card: Tarjeta | null = null;
  // Whether the reader asked for the dictionary below the model.
  let expanded = false;
  let view: 'diccionario' | 'cargando' | 'tarjeta' | 'sin-tarjeta' | 'error' = 'diccionario';
  let cardActions: HTMLElement | null = null;
  const glossary = el('div', { class: 'glossary-editor' });
  const body = el('div', { class: 'body' });
  const panel =
    port &&
    createSavePanel(port, {
      term: () => term,
      phrase: kind === 'frase',
      proposed: () => card?.traduccion ?? '',
      results,
      body,
      changed: () => position(),
    });
  body.append(...intro);
  if (panel) body.append(panel.list);
  body.append(status, glossary);
  if (options.model) body.append(modelStatus, modelArea);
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
    el('header', {}, heading, closeButton),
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
    expanded = false;
    show('diccionario');
    delete dialog.dataset['modelo'];
    delete dialog.dataset['motivo'];
    position();
    // Asked at once: the wait it announces does not depend on the dictionary.
    const known = consult(current);
    let content: HTMLElement[] = [];
    let problem = '';
    try {
      content = await load(term, editTerm);
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    // Until the model says whether it takes part, the dictionary would only flash.
    await known;
    // Closed, replaced or asked again while the answer was on its way.
    if (!open || current !== asked) return;
    status.textContent = problem;
    results.replaceChildren(...content);
    dialog.dataset['estado'] = problem ? 'error' : 'listo';
    panel?.ready();
    position();
  }

  /** Shows or hides the dictionary view, and puts the save button by what is shown. */
  function arrange(): void {
    const collapsed = view !== 'diccionario' && !expanded;
    for (const node of intro) if (node instanceof HTMLElement) node.hidden = collapsed;
    results.hidden = collapsed;
    toggle.textContent = collapsed ? 'Ver diccionario' : 'Ocultar diccionario';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    if (!panel) return;
    const button = panel.saveButton;
    // In the foot of the card while it is alone; else in the bar, within reach.
    if (cardActions && collapsed) cardActions.prepend(button);
    else if (button.parentElement !== panel.bar) panel.bar.prepend(button);
  }

  /** Moving a button would drop the keyboard focus it had. */
  function keepingFocus(change: () => void): void {
    const root = dialog.getRootNode() as Document | ShadowRoot;
    const focused = root.activeElement as HTMLElement | null;
    change();
    if (!focused || focused === dialog || root.activeElement === focused) return;
    (focused.isConnected ? focused : dialog).focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () =>
    keepingFocus(() => {
      expanded = !expanded;
      arrange();
    }),
  );

  function show(next: typeof view, ...content: HTMLElement[]): void {
    view = next;
    cardActions = null;
    card = null;
    facts.replaceChildren();
    modelStatus.replaceChildren();
    // The save button may be inside what is about to go.
    arrange();
    modelArea.replaceChildren(...content);
    if (next === 'diccionario') delete dialog.dataset['vista'];
    else dialog.dataset['vista'] = next;
  }

  function showAnswer(answer: CardAnswer): void {
    const { sentence } = options.model!;
    if (answer.estado === 'tarjeta') {
      const { element, actions } = cardView(answer.tarjeta, { palabra: term, ...sentence });
      show('tarjeta', element);
      card = answer.tarjeta;
      cardActions = actions;
      actions.append(toggle);
      facts.append(...cardChips(card));
      // On screen the card says it; this is for a screen reader.
      modelStatus.append(el('span', { class: 'offscreen' }, `Explicación del modelo: ${card.traduccion}`));
    } else if (answer.estado === 'sin-tarjeta') {
      expanded = true;
      show('sin-tarjeta');
      modelStatus.textContent = 'El modelo no reconoce esta palabra.';
    } else if (answer.estado === 'error') {
      expanded = true;
      const { element, actions } = errorView(answer.mensaje, retry);
      actions.append(toggle);
      show('error', element);
    } else {
      show('diccionario');
    }
    arrange();
    dialog.dataset['modelo'] = answer.estado;
    if (answer.estado === 'apagado') dialog.dataset['motivo'] = answer.motivo;
    else delete dialog.dataset['motivo'];
  }

  /**
   * Asks the model, if there is one, and shows what it says. Resolves once it is
   * known what the tooltip will show: a wait, or the answer itself.
   */
  function consult(current: number): Promise<void> {
    const { model } = options;
    if (!model) return Promise.resolve();
    const attempt = ++consulted;
    // Closed, another lookup opened or asked again: the answer is not for this.
    const stale = () => !open || current !== asked || attempt !== consulted;
    return new Promise((known) => {
      let answered = false;
      void model
        .ask(() => {
          if (stale() || answered) return;
          keepingFocus(() => {
            show('cargando', skeletonView(), toggle);
            modelStatus.textContent = 'Consultando al modelo…';
          });
          position();
          known();
        })
        .then((answer) => {
          answered = true;
          if (!stale()) {
            keepingFocus(() => showAnswer(answer));
            position();
          }
          known();
        });
    });
  }

  function retry(): void {
    // The button that was pressed is about to go.
    dialog.focus({ preventScroll: true });
    expanded = false;
    delete dialog.dataset['modelo'];
    void consult(asked);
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

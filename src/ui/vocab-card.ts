// The vocabulary card the model writes, and its loading and failure states.
// Everything in them is inserted as text, inside the extension's shadow root.
import { excerptAround, highlightParts } from '../core/excerpt';
import { CATEGORY_LABELS, REGISTER_LABELS, type Ejemplo, type Tarjeta } from '../core/model/card';
import { el } from './render';

export interface CardContext {
  palabra: string;
  /** The sentence of the book, and where the word starts in it. */
  oracion: string;
  offset: number;
}

const GENERATED = 'Explicación generada por el modelo, no viene del diccionario.';
const FAILED = 'No se pudo consultar al modelo';

/** For the header: the pronunciation beside the word, the chips below it. */
export function cardChips({ pronunciacion, categoria, registro }: Tarjeta): HTMLElement[] {
  const chip = (className: string, label: string) => el('span', { class: `chip ${className}`, lang: 'es' }, label);
  const chips = el('div', { class: 'chips' }, chip('category-chip', CATEGORY_LABELS[categoria]));
  if (REGISTER_LABELS[registro]) chips.append(chip('register-chip', REGISTER_LABELS[registro]));
  return pronunciacion ? [el('span', { class: 'pronunciation' }, pronunciacion), chips] : [chips];
}

const block = (heading: string, ...children: HTMLElement[]) =>
  el('div', { class: 'block' }, el('h3', { class: 'label' }, heading), ...children);

function quote({ palabra, oracion, offset }: CardContext): HTMLElement {
  const { before, word, after } = excerptAround(oracion, offset, palabra.length);
  return el('p', { class: 'excerpt', lang: 'en' }, '“', before, el('mark', {}, word), after, '”');
}

function example({ en, es }: Ejemplo, palabra: string): HTMLElement {
  const parts = highlightParts(en, palabra).map(({ text, marked }) => (marked ? el('strong', {}, text) : text));
  return el(
    'div',
    { class: 'example' },
    el('p', { class: 'en', lang: 'en' }, ...parts),
    el('p', { class: 'es' }, es),
  );
}

/**
 * The card below the header. `actions` is the empty row of its foot, for the
 * buttons of whoever shows it.
 */
export function cardView(tarjeta: Tarjeta, context: CardContext): { element: HTMLElement; actions: HTMLElement } {
  const { traduccion, definicion, enContexto, usos, ejemplos } = tarjeta;
  const meaning = el('div', { class: 'meaning-block' }, el('p', { class: 'translation' }, traduccion));
  if (definicion) meaning.append(el('p', { class: 'definition' }, definicion));

  const box = el('div', { class: 'quote' }, quote(context));
  if (enContexto) box.append(el('p', { class: 'in-context' }, enContexto));

  const actions = el('div', { class: 'card-actions' });
  const element = el('div', { class: 'vocab-card', lang: 'es' }, meaning, block('En esta oración', box));
  if (usos.length > 0) {
    element.append(
      block(
        'Cómo se usa',
        ...usos.map(({ patron, explicacion }) =>
          el('p', { class: 'use' }, el('strong', {}, patron), ` · ${explicacion}`),
        ),
      ),
    );
  }
  if (ejemplos.length > 0) {
    element.append(
      block(ejemplos.length === 1 ? 'Ejemplo' : 'Ejemplos', ...ejemplos.map((item) => example(item, context.palabra))),
    );
  }
  element.append(el('div', { class: 'card-foot' }, actions, el('p', { class: 'generated' }, GENERATED)));
  return { element, actions };
}

/** Bars where the card will be. The wait itself is said by the status line. */
export function skeletonView(): HTMLElement {
  const bars = ['chip', 'title', 'full', 'wide', 'half'].map((size) => el('div', { class: `bar ${size}` }));
  return el('div', { class: 'skeleton', 'aria-hidden': 'true' }, ...bars);
}

export function errorView(message: string, retry: () => void): { element: HTMLElement; actions: HTMLElement } {
  // Only the text is announced: what is in the row of buttons changes.
  const alert = el('div', { role: 'alert' }, el('p', { class: 'failure-title' }, FAILED));
  if (message && message !== `${FAILED}.`) alert.append(el('p', { class: 'failure-detail' }, message));
  const button = el('button', { type: 'button', class: 'secondary' }, 'Reintentar');
  button.addEventListener('click', retry);
  const actions = el('div', { class: 'card-actions' }, button);
  return { element: el('div', { class: 'failure' }, alert, actions), actions };
}

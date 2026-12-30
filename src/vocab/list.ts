// "Lista": every saved word with its places, searched, filtered and sorted.
// Rows are rendered in chunks, so that thousands of words stay quick.
import { chapterUrl } from '../core/book';
import { formatNote } from '../core/note';
import { localDate } from '../core/review/leitner';
import { filterRows, type Filters, type Place, type Row } from '../core/review/vocab';
import { LIMITS, type Estado } from '../core/store/types';
import { send } from '../shared/store-messages';
import { copyNoteControl } from '../ui/copy';
import { el } from '../ui/render';
import { button, byId, contextParagraph, dateElement, type View } from './shared';

const CHUNK = 100;

const ESTADO_LABELS: Record<Estado, string> = {
  localizada: 'Localizada',
  'no-localizada': 'No localizada',
  ambigua: 'Ambigua',
  'sin-comprobar': 'Sin comprobar',
  'sin-ancla': 'En una imagen',
};

export interface List {
  /** Draws again. A form that is being typed in is left alone. */
  render(): void;
  /** Draws again from the first chunk, after a filter changed. */
  reset(): void;
}

export function startList({ rows, scope, attempt }: View): List {
  const list = byId('list');
  const count = byId('count');
  const more = byId<HTMLButtonElement>('more');
  const search = byId<HTMLInputElement>('search');
  const state = byId<HTMLSelectElement>('state');
  const order = byId<HTMLSelectElement>('order');

  let limit = CHUNK;
  let editing: string | null = null;
  /** What is waiting for a confirmation: a word or one of its places. */
  let deleting: string | null = null;

  const filters = (): Filters => ({
    ...scope(),
    texto: search.value,
    estado: state.value as Filters['estado'],
    orden: order.value as Filters['orden'],
  });

  const rowOf = (id: string) => [...list.children].find((item) => (item as HTMLElement).dataset['id'] === id);
  const focusIn = (id: string, selector: string) => rowOf(id)?.querySelector<HTMLElement>(selector)?.focus();

  function editForm({ entrada }: Row): HTMLElement {
    const meaning = el('textarea', { rows: '3', maxlength: String(LIMITS.significado) });
    const note = el('textarea', { rows: '2', maxlength: String(LIMITS.nota) });
    meaning.value = entrada.significado;
    note.value = entrada.nota;
    const done = () => {
      editing = null;
      draw();
      // Back to the button that opened the form.
      focusIn(entrada.id, '.edit');
    };
    const form = el(
      'form',
      {},
      el('label', {}, 'Significado', meaning),
      el('label', {}, 'Nota (opcional)', note),
      el('div', { class: 'row' }, el('button', { type: 'submit' }, 'Guardar cambios'), button('Cancelar', done)),
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void attempt(async () => {
        await send({ type: 'store:edit', entradaId: entrada.id, significado: meaning.value, nota: note.value });
        done();
      }, 'Cambios guardados.');
    });
    return form;
  }

  function confirmation(question: string, id: string, rowId: string, action: () => Promise<unknown>): HTMLElement {
    const cancel = button('Cancelar', () => {
      deleting = null;
      draw();
      focusIn(rowId, `[data-delete="${CSS.escape(id)}"]`);
    }, 'cancel');
    const accept = button('Borrar definitivamente', () => {
      deleting = null;
      // The row is about to be redrawn or removed: the search box stays.
      void attempt(action, 'Borrada.').then(() => search.focus());
    }, 'danger');
    return el('div', { class: 'row' }, el('span', { class: 'confirm' }, question), accept, cancel);
  }

  function deleteButton(text: string, id: string, rowId: string): HTMLButtonElement {
    const element = button(text, () => {
      deleting = id;
      draw();
      focusIn(rowId, '.cancel');
    }, 'danger');
    element.dataset['delete'] = id;
    return element;
  }

  function placeItem(row: Row, place: Place): HTMLElement {
    const { aparicion, libro, capitulo } = place;
    const { id, estado, pathname } = aparicion;
    const actions = el('div', { class: 'row' });
    const href = chapterUrl(LECTOR_READER_ORIGIN, pathname);
    if (href) actions.append(el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, 'Volver al capítulo'));
    actions.append(copyNoteControl(() => formatNote(row.entrada, aparicion), ''));
    actions.append(deleteButton('Borrar este lugar', id, row.entrada.id));
    const element = el(
      'li',
      { 'data-estado': estado, 'data-aparicion': id },
      el('p', { class: 'where' }, `${libro} · ${capitulo}`, el('span', { class: 'badge' }, ESTADO_LABELS[estado])),
      contextParagraph(place),
      actions,
    );
    if (deleting === id) {
      const last = row.places.length === 1 ? ' Es el único: se borran también la palabra y su progreso.' : '';
      element.append(
        confirmation(`¿Borrar este lugar?${last}`, id, row.entrada.id, () =>
          send({ type: 'store:delete-aparicion', aparicionId: id }),
        ),
      );
    }
    return element;
  }

  function item(row: Row, today: string): HTMLElement {
    const { entrada, progreso, places } = row;
    const head = el('p', {}, el('strong', { lang: 'en' }, entrada.termino));
    if (progreso.aprendida) head.append(el('span', { class: 'badge' }, 'Aprendida'));
    const element = el('li', { 'data-id': entrada.id }, head);
    if (editing === entrada.id) {
      element.append(editForm(row));
      return element;
    }
    element.append(el('p', { class: 'meaning' }, entrada.significado));
    if (entrada.nota) element.append(el('p', { class: 'note' }, `Nota: ${entrada.nota}`));
    element.append(
      el(
        'p',
        { class: 'note schedule' },
        `Caja ${progreso.caja} de 5 · `,
        ...(today >= progreso.proximo ? ['Pendiente hoy'] : ['Próximo repaso: ', dateElement(progreso.proximo)]),
      ),
    );
    element.append(el('ul', { class: 'places' }, ...places.map((place) => placeItem(row, place))));
    const actions = el(
      'div',
      { class: 'row' },
      button('Editar', () => {
        editing = entrada.id;
        deleting = null;
        draw();
        focusIn(entrada.id, 'textarea');
      }, 'edit'),
      deleteButton('Borrar palabra', entrada.id, entrada.id),
    );
    element.append(actions);
    if (deleting === entrada.id) {
      element.append(
        confirmation(`¿Borrar «${entrada.termino}», sus lugares y su progreso?`, entrada.id, entrada.id, () =>
          send({ type: 'store:delete-entrada', entradaId: entrada.id }),
        ),
      );
    }
    return element;
  }

  function draw(): void {
    const all = rows();
    const today = localDate(new Date());
    const found = filterRows(all, filters(), today);
    list.replaceChildren(...found.slice(0, limit).map((row) => item(row, today)));
    more.hidden = found.length <= limit;
    count.textContent =
      all.length === 0
        ? 'Todavía no has guardado ninguna palabra.'
        : found.length === 0
          ? 'Ninguna palabra coincide con los filtros.'
          : `${found.length} de ${all.length} palabras` +
            (found.length > limit ? `; se muestran ${limit}.` : '.');
  }

  function render(): void {
    // Deleted elsewhere while being edited.
    if (editing !== null && !rows().some((row) => row.entrada.id === editing)) editing = null;
    if (editing === null) draw();
  }

  function reset(): void {
    limit = CHUNK;
    editing = null;
    deleting = null;
    draw();
  }

  search.addEventListener('input', reset);
  state.addEventListener('change', reset);
  order.addEventListener('change', reset);
  more.addEventListener('click', () => {
    const next = limit;
    limit += CHUNK;
    draw();
    list.children[next]?.querySelector<HTMLElement>('a, button')?.focus();
  });

  return { render, reset };
}

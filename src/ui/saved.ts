// The saving part of the tooltip: what is already saved for this word, and the
// form that saves it. All data is inserted as text.
import { formatNote } from '../core/note';
import type { Aparicion, Entrada, Origen } from '../core/store/types';
import { LIMITS } from '../core/store/types';
import { copyNoteControl } from './copy';
import { el } from './render';

export interface SavedItem {
  entrada: Entrada;
  aparicion: Aparicion;
  /** Whether the book text could be marked. */
  painted: boolean;
}

export interface Choice {
  termino: string;
  formaBase: string;
  significado: string;
  nota: string;
  origen: Origen;
}

export interface SavePort {
  /** Saved at this word, including what was saved from this tooltip. */
  items(): SavedItem[];
  save(choice: Choice): Promise<void>;
  edit(entradaId: string, significado: string, nota: string): Promise<void>;
  remove(aparicionId: string): Promise<void>;
  openWords(): void;
  /** Opens the search for a word that is not in the text. */
  openSearch(): void;
}

export interface SavePanel {
  /** Goes before the lookup sections. */
  list: HTMLElement;
  /** Goes after them. */
  form: HTMLElement;
  /** Stays visible under the scrolling body. */
  bar: HTMLElement;
  /** The button that opens the form. It starts in the bar, and may be moved. */
  saveButton: HTMLButtonElement;
  /** Allows saving once the answer of the lookup is there, or has failed. */
  ready(): void;
  /** Follows outside changes, without discarding what is being typed. */
  refresh(): void;
  /** Closes an open form. False when there was none. */
  cancel(): boolean;
}

const UNMARKED =
  'No se puede marcar en el texto: este fragmento no es único en el capítulo o ha cambiado.';

function field(label: string, value: string, max: number, required: boolean) {
  const input = el('textarea', { rows: '2', maxlength: String(max) });
  if (required) input.required = true;
  input.value = value;
  return { input, label: el('label', {}, el('span', {}, label), input) };
}

const button = (text: string, type: 'button' | 'submit' = 'button') => el('button', { type, class: 'action' }, text);

/** Meaning and note, with a submit button and, if it can be left, a cancel one. */
function editor(
  values: { significado: string; nota: string },
  submitLabel: string,
  submit: (significado: string, nota: string) => Promise<void>,
  cancel: (() => void) | null,
  meaningLabel = 'Significado',
) {
  const meaning = field(meaningLabel, values.significado, LIMITS.significado, true);
  const note = field('Nota (opcional)', values.nota, LIMITS.nota, false);
  const cancelButton = button('Cancelar');
  const submitButton = button(submitLabel, 'submit');
  const error = el('p', { class: 'problem', role: 'alert' });
  const form = el(
    'form',
    { novalidate: '' },
    meaning.label,
    note.label,
    error,
    el('div', { class: 'row' }, submitButton, ...(cancel ? [cancelButton] : [])),
  );
  if (cancel) cancelButton.addEventListener('click', cancel);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!meaning.input.value.trim()) {
      error.textContent = 'Escribe un significado.';
      meaning.input.focus();
      return;
    }
    submitButton.disabled = true;
    submit(meaning.input.value, note.input.value).catch(() => {
      submitButton.disabled = false;
      error.textContent = 'No se pudo guardar. Recarga la página e inténtalo de nuevo.';
    });
  });
  return { form, meaning: meaning.input };
}

export function createSavePanel(
  port: SavePort,
  context: {
    /** The word, phrase or typed term being looked up. */
    term: () => string;
    /** A phrase has no sense to choose: its form is always open. */
    phrase?: boolean;
    /** A meaning to offer when no sense is chosen. */
    proposed?: () => string;
    results: HTMLElement;
    body: HTMLElement;
    /** Called whenever the height of the tooltip may have changed. */
    changed: () => void;
  },
): SavePanel {
  const { term, phrase = false, proposed = () => '', results, body, changed } = context;
  const list = el('div', { class: 'saved' });
  const form = el('div', { class: 'save' });
  const openButton = button('Guardar palabra');
  const searchButton = el('button', { type: 'button', class: 'link search-open' }, 'Buscar');
  const wordsButton = el('button', { type: 'button', class: 'link' }, 'Mis palabras');
  const bar = el('div', { class: 'actions' }, openButton, searchButton, wordsButton);
  searchButton.addEventListener('click', () => port.openSearch());
  openButton.hidden = true;

  let editing: string | null = null;
  let adding: HTMLTextAreaElement | null = null;
  let shown = '';

  const selected = () => results.querySelector<HTMLElement>('.sense[aria-checked="true"]');

  /** The chosen sense, or the clicked word when the meaning is typed by hand. */
  function choice(significado: string, nota: string): Choice {
    const section = selected()?.closest<HTMLElement>('[data-termino]');
    return {
      termino: section?.dataset['termino'] ?? term(),
      formaBase: section?.dataset['forma'] ?? '',
      origen: (section?.dataset['origen'] as Origen | undefined) ?? 'manual',
      significado,
      nota,
    };
  }

  function closeForm(): void {
    adding = null;
    form.replaceChildren();
    openButton.hidden = false;
    changed();
  }

  /** The phrase form: the meaning is always typed by the user. */
  function phraseForm(): void {
    const { form: element } = editor(
      { significado: '', nota: '' },
      'Guardar frase',
      async (significado, nota) => {
        await port.save({ termino: term(), formaBase: '', origen: 'manual', significado, nota });
        phraseForm();
        render();
        body.scrollTop = 0;
      },
      null,
      'Mi significado',
    );
    form.replaceChildren(element);
  }

  openButton.addEventListener('click', () => {
    const { form: element, meaning } = editor(
      { significado: selected()?.dataset['significado'] ?? proposed(), nota: '' },
      'Guardar',
      async (significado, nota) => {
        await port.save(choice(significado, nota));
        closeForm();
        render();
        body.scrollTop = 0;
        list.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
      },
      () => {
        closeForm();
        openButton.focus({ preventScroll: true });
      },
    );
    adding = meaning;
    form.replaceChildren(element);
    openButton.hidden = true;
    changed();
    body.scrollTop = body.scrollHeight;
    meaning.focus({ preventScroll: true });
  });

  // Choosing a sense fills the meaning; only one is chosen at a time.
  results.addEventListener('click', (event) => {
    const chosen = (event.target as Element).closest<HTMLElement>('.sense');
    if (!chosen) return;
    for (const other of results.querySelectorAll('.sense')) {
      other.setAttribute('aria-checked', String(other === chosen));
    }
    if (adding) adding.value = chosen.dataset['significado'] ?? '';
  });

  wordsButton.addEventListener('click', () => port.openWords());

  function itemView({ entrada, aparicion, painted }: SavedItem): HTMLElement {
    const view = el(
      'div',
      { class: 'saved-item', role: 'group', 'aria-label': `Guardada: ${entrada.termino}` },
      el('p', { class: 'kicker' }, 'Guardada'),
      el('p', {}, el('strong', { lang: 'en' }, entrada.termino)),
    );
    if (editing === aparicion.id) {
      const done = () => {
        editing = null;
        render();
        list.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
      };
      const { form: element } = editor(
        entrada,
        'Guardar cambios',
        async (significado, nota) => {
          await port.edit(entrada.id, significado, nota);
          done();
        },
        done,
      );
      view.append(element);
      return view;
    }
    view.append(el('p', { class: 'meaning' }, entrada.significado));
    if (entrada.nota) view.append(el('p', { class: 'note' }, `Nota: ${entrada.nota}`));
    if (aparicion.tipo === 'imagen') view.append(el('p', { class: 'note' }, 'En una imagen: no se marca en el texto.'));
    else if (!painted) view.append(el('p', { class: 'problem' }, UNMARKED));
    const edit = button('Editar');
    const remove = button('Borrar');
    edit.addEventListener('click', () => {
      editing = aparicion.id;
      render();
      list.querySelector('textarea')?.focus({ preventScroll: true });
    });
    remove.addEventListener('click', () => {
      remove.disabled = true;
      port.remove(aparicion.id).then(
        () => {
          render();
          openButton.focus({ preventScroll: true });
        },
        () => (remove.disabled = false),
      );
    });
    const copy = copyNoteControl(() => formatNote(entrada, aparicion));
    view.append(el('div', { class: 'row' }, edit, remove, copy));
    return view;
  }

  function render(): void {
    const items = port.items();
    shown = JSON.stringify(items);
    list.replaceChildren(...items.map(itemView));
    openButton.textContent = items.length > 0 ? 'Guardar otro significado' : 'Guardar palabra';
    changed();
  }

  return {
    list,
    form,
    bar,
    saveButton: openButton,
    ready() {
      if (phrase) {
        if (!form.hasChildNodes()) phraseForm();
      } else if (!adding) openButton.hidden = false;
      render();
    },
    refresh() {
      // Rebuilding an unchanged list would only lose the keyboard focus.
      if (editing === null && JSON.stringify(port.items()) !== shown) render();
    },
    cancel() {
      if (adding) {
        closeForm();
        openButton.focus({ preventScroll: true });
        return true;
      }
      if (editing === null) return false;
      editing = null;
      render();
      list.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
      return true;
    },
  };
}

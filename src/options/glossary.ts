// The "Glosario" section: the user's own terms and the hidden packaged ones.
import { glossaryKey, type UserTerm } from '../core/glossary';
import type { TermInput } from '../core/store/reducers';
import { STORAGE_KEY } from '../core/store/types';
import type { ExportFile } from '../core/store/validate';
import { send } from '../shared/store-messages';
import { el } from '../ui/render';
import { termForm } from '../ui/term';

export interface Section {
  read(): Promise<ExportFile>;
  attempt(action: () => Promise<unknown>, done?: string): Promise<void>;
}

const button = (text: string, onClick: () => void) => {
  const element = el('button', { type: 'button' }, text);
  element.addEventListener('click', onClick);
  return element;
};

export function startGlossary({ read, attempt }: Section): void {
  const list = document.getElementById('glossary-list')!;
  const holder = document.getElementById('glossary-form')!;

  const close = () => holder.replaceChildren();

  /** The form is apart from the list, so outside changes do not undo typing. */
  function edit(values: TermInput, existing: boolean): void {
    const form = termForm(values, existing, {
      async save(term) {
        // A new term must not silently replace one that is already there.
        if (!existing && Object.hasOwn((await read()).glosarioUsuario, glossaryKey(term.termino))) {
          throw new Error('Ya tienes ese término: usa «Editar» o «Restaurar» en la lista.');
        }
        await send({ type: 'store:save-term', term });
        close();
      },
      cancel: close,
    });
    holder.replaceChildren(form);
    form.querySelector<HTMLElement>(existing ? 'textarea' : 'input')!.focus();
  }

  function item(term: UserTerm): HTMLElement {
    const { termino, variantes, explicacion, ejemplo, nota, oculto } = term;
    const element = el('li', {}, el('p', {}, el('strong', { lang: 'en' }, termino)));
    if (oculto) element.querySelector('p')!.append(el('span', { class: 'badge' }, 'Oculto'));
    if (explicacion) element.append(el('p', {}, explicacion));
    if (variantes.length > 0) element.append(el('p', { class: 'note' }, `Variantes: ${variantes.join(', ')}`));
    if (ejemplo) element.append(el('p', { class: 'note' }, `Ejemplo: ${ejemplo}`));
    if (nota) element.append(el('p', { class: 'note' }, `Nota: ${nota}`));
    const actions = el('div', { class: 'row' });
    if (oculto) {
      actions.append(
        button('Restaurar', () => {
          void attempt(() => send({ type: 'store:hide-term', termino, oculto: false }), 'Restaurado.');
        }),
      );
    } else {
      actions.append(button('Editar', () => edit(term, true)));
    }
    if (explicacion) {
      actions.append(
        button('Borrar', () => {
          close();
          void attempt(() => send({ type: 'store:delete-term', termino }), 'Borrado.');
        }),
      );
    }
    element.append(actions);
    return element;
  }

  async function render(): Promise<void> {
    const terms = Object.values((await read()).glosarioUsuario).sort((a, b) =>
      glossaryKey(a.termino).localeCompare(glossaryKey(b.termino)),
    );
    list.replaceChildren(
      terms.length > 0
        ? el('ul', { class: 'cards' }, ...terms.map(item))
        : el('p', { class: 'muted' }, 'Todavía no tienes términos propios.'),
    );
  }

  const draw = () => void render().catch(() => list.replaceChildren());
  document.getElementById('glossary-add')!.addEventListener('click', () => {
    edit({ termino: '', variantes: [], explicacion: '', ejemplo: '', nota: '' }, false);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) draw();
  });
  draw();
}

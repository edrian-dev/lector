// The form of a term of the user's glossary, in the tooltip and in the options
// page. Data is inserted as text.
import type { TermInput } from '../core/store/reducers';
import { LIMITS } from '../core/store/types';
import { el } from './render';

export interface TermActions {
  save(term: TermInput): Promise<void>;
  cancel(): void;
  /** Offered for a term that is already in the glossary. */
  hide?(termino: string): Promise<void>;
  /** Removes the user's own text, bringing back the packaged one if any. */
  discard?(termino: string): Promise<void>;
}

export function termForm(values: TermInput, existing: boolean, actions: TermActions): HTMLFormElement {
  const line = (label: string, value: string, max: number) => {
    const input = el('input', { type: 'text', maxlength: String(max) });
    input.value = value;
    return { input, label: el('label', {}, el('span', {}, label), input) };
  };
  const area = (label: string, value: string) => {
    const input = el('textarea', { rows: '2', maxlength: String(LIMITS.significado) });
    input.value = value;
    return { input, label: el('label', {}, el('span', {}, label), input) };
  };

  const term = line('Término', values.termino, LIMITS.termino);
  // Another term is another entry: the name of an existing one stays.
  term.input.readOnly = existing;
  const variants = line('Variantes (separadas por comas)', values.variantes.join(', '), 2000);
  const explanation = area('Explicación', values.explicacion);
  const example = area('Ejemplo', values.ejemplo);
  const note = area('Nota', values.nota);
  const error = el('p', { class: 'problem', role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'action' }, 'Guardar en el glosario');
  const cancel = el('button', { type: 'button', class: 'action' }, 'Cancelar');
  cancel.addEventListener('click', () => actions.cancel());
  const row = el('div', { class: 'row' }, submit, cancel);

  const run = (action: Promise<void>) => {
    error.textContent = '';
    action.catch((reason: unknown) => {
      submit.disabled = false;
      error.textContent = reason instanceof Error ? reason.message : 'No se pudo guardar. Recarga la página.';
    });
  };
  const extra = (label: string, action: (termino: string) => Promise<void>) => {
    const button = el('button', { type: 'button', class: 'action' }, label);
    button.addEventListener('click', () => run(action(values.termino)));
    row.append(button);
  };
  if (actions.hide) extra('Ocultar este término', (termino) => actions.hide!(termino));
  if (actions.discard) extra('Borrar mi versión', (termino) => actions.discard!(termino));

  const form = el(
    'form',
    { class: 'term', novalidate: '', 'aria-label': existing ? 'Editar en el glosario' : 'Añadir al glosario' },
    term.label,
    variants.label,
    explanation.label,
    example.label,
    note.label,
    error,
    row,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!term.input.value.trim() || !explanation.input.value.trim()) {
      error.textContent = 'Escribe el término y su explicación.';
      return;
    }
    submit.disabled = true;
    run(
      actions.save({
        termino: term.input.value,
        variantes: variants.input.value.split(',').map((item) => item.trim()).filter(Boolean),
        explicacion: explanation.input.value,
        ejemplo: example.input.value,
        nota: note.input.value,
      }),
    );
  });
  return form;
}

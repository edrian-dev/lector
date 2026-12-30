// "Copiar nota": puts plain text on the clipboard for the user to paste. It is
// never pasted by the extension, and the reader's own notes are never touched.
import { el } from './render';

/** The old way, from a text field of our own next to the button. */
function copyFromField(text: string, near: HTMLElement): boolean {
  const field = el('textarea', { class: 'offscreen', 'aria-hidden': 'true', tabindex: '-1' });
  field.value = text;
  near.after(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  field.remove();
  near.focus({ preventScroll: true });
  return copied;
}

/** A "Copiar nota" button with its announcement. */
export function copyNoteControl(text: () => string, className = 'action'): HTMLElement {
  const button = el('button', { type: 'button', class: className }, 'Copiar nota');
  const status = el('span', { class: 'copied', role: 'status', 'aria-live': 'polite' });
  const control = el('span', { class: 'copy' }, button, ' ', status);
  let manual: HTMLTextAreaElement | undefined;

  const done = () => {
    manual?.remove();
    manual = undefined;
    status.textContent = 'Nota copiada';
  };
  const offer = (note: string) => {
    status.textContent = 'No se pudo copiar. Copia el texto seleccionado a mano.';
    manual ??= el('textarea', { rows: '4', readonly: '', 'aria-label': 'Texto de la nota' });
    manual.value = note;
    control.append(manual);
    manual.focus({ preventScroll: true });
    manual.select();
  };

  button.addEventListener('click', () => {
    const note = text();
    status.textContent = '';
    const fallback = () => (copyFromField(note, button) ? done() : offer(note));
    // Asked for inside the click, which is what allows it.
    if (!navigator.clipboard) return fallback();
    navigator.clipboard.writeText(note).then(done, fallback);
  });
  return control;
}

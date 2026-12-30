// What the three views of the vocabulary page share.
import type { Row, Scope } from '../core/review/vocab';
import { el } from '../ui/render';

export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface View {
  /** The words, read again. */
  rows(): readonly Row[];
  /** The book and chapter chosen above the views. */
  scope(): Scope;
  attempt(action: () => Promise<unknown>, done?: string): Promise<void>;
}

export const button = (text: string, onClick: () => void, className = '') => {
  const element = el('button', { type: 'button', class: className }, text);
  element.addEventListener('click', onClick);
  return element;
};

/** A local 'YYYY-MM-DD' written out, without moving it to another timezone. */
export function dateElement(date: string): HTMLTimeElement {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const shown = new Date(year, month - 1, day).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  return el('time', { datetime: date }, shown);
}

export function contextParagraph(place: Row['places'][number]): HTMLElement {
  const { tipo, prefijo, exacto, sufijo } = place.aparicion;
  return tipo === 'imagen'
    ? el('p', { class: 'context' }, 'En una imagen', ' · ', place.capitulo)
    : el('p', { class: 'context', lang: 'en' }, `…${prefijo}`, el('mark', {}, exacto), `${sufijo}…`);
}

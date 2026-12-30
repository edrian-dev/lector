// What was recognised inside a selected phrase. Compact and read-only: nothing
// here is chosen as the meaning, which the user writes. Data goes in as text.
import type { PhraseAnalysis, PhraseWord } from '../core/analyze';
import type { Attribution } from '../core/dictionary';
import type { Section } from '../core/resolve';
import { editTermButton, el, footer, glossaryLabel, type EditTerm } from './render';

const firstSense = (section: Section): string =>
  section.origen === 'glosario' ? section.explicacion : (section.entradas[0]?.acepciones[0]?.texto ?? '');

function senses(
  section: Section,
  sources: ReadonlyMap<string, Attribution>,
  edit: EditTerm,
): HTMLElement {
  const element = el('div', { class: 'senses', 'data-origen': section.origen, 'data-termino': section.termino });
  if (section.origen === 'glosario') {
    element.append(el('p', { class: 'origin' }, glossaryLabel(section)), el('p', {}, section.explicacion));
    if (section.ejemplo) {
      element.append(el('p', { class: 'note' }, 'Ejemplo: ', el('span', { lang: 'en' }, section.ejemplo)));
    }
    if (!section.revisado) element.append(el('span', { class: 'badge' }, 'Pendiente de revisión'), ' ');
    element.append(editTermButton(section, edit));
    return element;
  }
  for (const { fuente, categoria, lema, acepciones } of section.entradas) {
    const prefix = [lema, categoria, sources.get(fuente)?.nombre ?? fuente].filter(Boolean).join(' · ');
    element.append(
      el('p', { class: 'note' }, prefix),
      el('ul', {}, ...acepciones.map(({ texto }) => el('li', {}, texto))),
    );
  }
  return element;
}

/** One term, with all that was found for it behind a disclosure. */
function item(
  name: string,
  sections: readonly Section[],
  sources: ReadonlyMap<string, Attribution>,
  edit: EditTerm,
): HTMLElement {
  const [first] = sections;
  if (!first) return el('p', { class: 'found note' }, el('span', { lang: 'en' }, name), ' — sin resultados');
  const base = first.origen !== 'glosario' && first.formaBase ? ` (${first.formaBase})` : '';
  return el(
    'details',
    { class: 'found' },
    el('summary', {}, el('strong', { lang: 'en' }, name), `${base} — ${firstSense(first)}`),
    ...sections.map((section) => senses(section, sources, edit)),
  );
}

export function phraseContent(
  analysis: PhraseAnalysis,
  attributions: Attribution[],
  edit: EditTerm,
): HTMLElement[] {
  const sources = new Map(attributions.map((source) => [source.id as string, source]));
  const recognised = el('div', { class: 'recognised' }, el('h3', {}, 'Reconocido en la frase'));

  // The glossary and the dictionary entries of one expression go together.
  const expressions = new Map<string, Section[]>();
  for (const section of analysis.expresiones) {
    expressions.set(section.termino, [...(expressions.get(section.termino) ?? []), section]);
  }
  for (const [term, sections] of expressions) recognised.append(item(term, sections, sources, edit));

  const word = ({ palabra, secciones }: PhraseWord) => item(palabra, secciones, sources, edit);
  const common = analysis.palabras.filter((entry) => entry.comun);
  recognised.append(...analysis.palabras.filter((entry) => !entry.comun).map(word));
  if (common.length > 0) {
    const hidden = el('div', { class: 'common' }, ...common.map(word));
    hidden.hidden = true;
    const toggle = el('button', { type: 'button', class: 'link', 'aria-expanded': 'false' });
    const label = () => (toggle.textContent = `${hidden.hidden ? 'Mostrar' : 'Ocultar'} palabras comunes (${common.length})`);
    toggle.addEventListener('click', () => {
      hidden.hidden = !hidden.hidden;
      toggle.setAttribute('aria-expanded', String(!hidden.hidden));
      label();
    });
    label();
    recognised.append(toggle, hidden);
  }

  const all = [...analysis.expresiones, ...analysis.palabras.flatMap((entry) => entry.secciones)];
  return [recognised, footer(all, sources as Parameters<typeof footer>[1])];
}

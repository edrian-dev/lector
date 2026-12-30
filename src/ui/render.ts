// Builds the tooltip content. Data is only ever inserted as text.
import type { Attribution, DictionaryEntry, SourceId } from '../core/dictionary';
import type { SenseAddress } from '../core/model/candidates';
import type { DictionarySection, GlossarySection, Resolution, Section } from '../core/resolve';

type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export function sentenceParagraph(oracion: string, palabra: string, offset: number): HTMLElement {
  return el(
    'p',
    { class: 'sentence', lang: 'en' },
    oracion.slice(0, offset),
    el('mark', {}, oracion.slice(offset, offset + palabra.length)),
    oracion.slice(offset + palabra.length),
  );
}

/** Moves focus with the arrow keys; choosing is a separate, explicit action. */
interface SenseOption {
  text: string;
  /** Category, and the headword when its casing matters. */
  prefix: string;
  gloss: string | undefined;
  /** Where it is in the resolution, for a suggestion to point at it. */
  address?: string;
}

const addressOf = ({ seccion, entrada, acepcion }: SenseAddress) => `${seccion}.${entrada}.${acepcion}`;

/**
 * Marks the suggested sense with a label, without choosing, moving or hiding
 * anything. Returns its text, or null when it is not there.
 */
export function markSuggestion(container: ParentNode, address: SenseAddress): string | null {
  const sense = container.querySelector<HTMLElement>(`[data-direccion="${addressOf(address)}"]`);
  if (!sense) return null;
  sense.classList.add('suggested');
  sense.append(' ', el('span', { class: 'suggestion' }, 'Sugerida por el modelo'));
  return sense.dataset['significado'] ?? '';
}

/**
 * What the model wrote for a word found nowhere, labelled as such. It has no
 * `data-termino`, so saving it records a meaning of the user's own ('manual'),
 * never one from a dictionary.
 */
export function translationSection(traduccion: string, { descartadas = false } = {}): HTMLElement {
  const heading = 'Traducción del modelo';
  return el(
    'section',
    { 'data-origen': 'modelo' },
    el('p', { class: 'origin' }, heading),
    // Why this is here although the dictionary did answer.
    ...(descartadas
      ? [el('p', { class: 'note discarded' }, 'Ninguna acepción del diccionario encaja en esta oración.')]
      : []),
    radioGroup(heading, [{ text: traduccion, prefix: '', gloss: undefined }]),
    el('p', { class: 'note' }, 'Generada por el modelo, no viene del diccionario.'),
  );
}

function radioGroup(label: string, senses: SenseOption[]): HTMLElement {
  const radios = senses.map(({ text, prefix, gloss, address }, position) => {
    const radio = el('button', {
      type: 'button',
      class: 'sense',
      role: 'radio',
      'aria-checked': 'false',
      tabindex: position === 0 ? '0' : '-1',
    });
    // What saving this sense proposes as the meaning.
    radio.dataset['significado'] = text;
    if (address) radio.dataset['direccion'] = address;
    if (prefix) radio.append(el('span', { class: 'category' }, `${prefix} · `));
    radio.append(text);
    if (gloss) radio.append(' ', el('span', { class: 'gloss', lang: 'en' }, gloss));
    return radio;
  });
  const group = el('div', { role: 'radiogroup', 'aria-label': label }, ...radios);

  const focus = (radio: HTMLButtonElement) => {
    for (const other of radios) other.tabIndex = other === radio ? 0 : -1;
    radio.focus();
  };
  group.addEventListener('click', (event) => {
    const chosen = radios.find((radio) => radio.contains(event.target as Node));
    if (!chosen) return;
    for (const radio of radios) radio.setAttribute('aria-checked', String(radio === chosen));
    focus(chosen);
  });
  group.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    const current = radios.indexOf(event.target as HTMLButtonElement);
    if (!step || current < 0) return;
    event.preventDefault();
    focus(radios[(current + step + radios.length) % radios.length]!);
  });
  return group;
}

export type EditTerm = (section: GlossarySection) => void;

export const glossaryLabel = (section: GlossarySection): string => (section.propio ? 'Glosario (tuyo)' : 'Glosario');

export function editTermButton(section: GlossarySection, edit: EditTerm): HTMLElement {
  const button = el('button', { type: 'button', class: 'link' }, 'Editar en el glosario');
  button.addEventListener('click', () => edit(section));
  return button;
}

function glossarySection(section: GlossarySection, edit?: EditTerm): HTMLElement {
  const element = el(
    'section',
    { 'data-origen': section.origen, 'data-termino': section.termino },
    el('p', { class: 'origin' }, glossaryLabel(section)),
    el('h3', { lang: 'en' }, section.termino),
    radioGroup(`Explicación de ${section.termino}`, [
      { text: section.explicacion, prefix: '', gloss: undefined },
    ]),
  );
  if (section.ejemplo) {
    element.append(el('p', { class: 'note' }, 'Ejemplo: ', el('span', { lang: 'en' }, section.ejemplo)));
  }
  if (section.nota) element.append(el('p', { class: 'note' }, `Nota: ${section.nota}`));
  if (!section.revisado) element.append(el('span', { class: 'badge' }, 'Pendiente de revisión'));
  if (edit) element.append(' ', editTermButton(section, edit));
  return element;
}

/** One block per source, in the order the entries come. */
function sourceGroups(
  term: string,
  entries: readonly DictionaryEntry[],
  sources: ReadonlyMap<SourceId, Attribution>,
  seccion: number,
): HTMLElement[] {
  const senses = new Map<SourceId, SenseOption[]>();
  for (const [entrada, { fuente, categoria, lema, acepciones }] of entries.entries()) {
    const list = senses.get(fuente) ?? [];
    const prefix = [lema, categoria].filter(Boolean).join(' · ');
    list.push(
      ...acepciones.map(({ texto, glosa }, acepcion) => ({
        text: texto,
        prefix,
        gloss: glosa,
        address: addressOf({ seccion, entrada, acepcion }),
      })),
    );
    senses.set(fuente, list);
  }
  return [...senses].map(([id, list]) => {
    const name = sources.get(id)?.nombre ?? id;
    return el(
      'div',
      { class: 'source', 'data-fuente': id },
      el('p', { class: 'note' }, `Fuente: ${name}`),
      radioGroup(`Acepciones de ${term} (${name})`, list),
    );
  });
}

function dictionarySection(
  section: DictionarySection,
  sources: ReadonlyMap<SourceId, Attribution>,
  seccion: number,
): HTMLElement {
  const element = el(
    'section',
    { 'data-origen': section.origen, 'data-termino': section.termino, 'data-forma': section.formaBase ?? '' },
    el('p', { class: 'origin' }, section.origen === 'expresion' ? 'Expresión' : 'Diccionario'),
    el('h3', { lang: 'en' }, section.termino),
  );
  if (section.formaBase) element.append(el('p', { class: 'note' }, `Forma base: ${section.formaBase}`));
  element.append(...sourceGroups(section.termino, section.entradas, sources, seccion));
  return element;
}

/** Short credit per source shown, with the full text one disclosure away. */
export function footer(
  sections: readonly Section[],
  sources: ReadonlyMap<SourceId, Attribution>,
): HTMLElement {
  const element = el('footer');
  if (sections.some((section) => section.origen === 'glosario' && !section.propio)) {
    element.append(el('p', {}, 'Glosario: redacción propia de Lector.'));
  }
  const used = new Set(
    sections.flatMap((section) =>
      section.origen === 'glosario' ? [] : section.entradas.map(({ fuente }) => fuente),
    ),
  );
  const credited = [...sources.values()].filter((source) => used.has(source.id));
  if (credited.length === 0) return element;

  element.prepend(
    el('p', {}, credited.map(({ nombre, licencia }) => `${nombre} (${licencia})`).join(' · ')),
  );
  const details = el('details', {}, el('summary', {}, 'Fuentes'));
  for (const { texto, url, licenciaUrl } of credited) {
    details.append(el('p', {}, texto));
    if (url) details.append(el('p', {}, url));
    if (licenciaUrl) details.append(el('p', {}, `Licencia: ${licenciaUrl}`));
  }
  element.append(details);
  return element;
}

export function resultContent(
  result: Resolution,
  attributions: Attribution[],
  edit?: EditTerm,
): HTMLElement[] {
  if (result.secciones.length === 0) {
    const message = `Sin resultados para «${result.consulta}». No hay entrada en el glosario ni en el diccionario.`;
    return [el('p', { class: 'empty' }, message)];
  }
  const sources = new Map(attributions.map((source) => [source.id, source]));
  const sections = result.secciones.map((section, position) =>
    section.origen === 'glosario'
      ? glossarySection(section, edit)
      : dictionarySection(section, sources, position),
  );
  return [...sections, footer(result.secciones, sources)];
}

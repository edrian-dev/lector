// Builds the tooltip content. Data is only ever inserted as text.
import type { Attribution } from '../core/dictionary';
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
function radioGroup(label: string, senses: { text: string; category?: string }[]): HTMLElement {
  const radios = senses.map(({ text, category }, position) => {
    const radio = el('button', {
      type: 'button',
      class: 'sense',
      role: 'radio',
      'aria-checked': 'false',
      tabindex: position === 0 ? '0' : '-1',
    });
    if (category) radio.append(el('span', { class: 'category' }, `${category} · `));
    radio.append(text);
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

function glossarySection(section: GlossarySection): HTMLElement {
  const element = el(
    'section',
    { 'data-origen': section.origen },
    el('p', { class: 'origin' }, 'Glosario'),
    el('h3', { lang: 'en' }, section.termino),
    el('p', {}, section.explicacion),
    el('p', { class: 'note' }, 'Ejemplo: ', el('span', { lang: 'en' }, section.ejemplo)),
  );
  if (!section.revisado) element.append(el('span', { class: 'badge' }, 'Pendiente de revisión'));
  return element;
}

function dictionarySection(section: DictionarySection, source: Attribution): HTMLElement {
  const element = el(
    'section',
    { 'data-origen': section.origen },
    el('p', { class: 'origin' }, section.origen === 'expresion' ? 'Expresión' : 'Diccionario'),
    el('h3', { lang: 'en' }, section.termino),
  );
  if (section.formaBase) element.append(el('p', { class: 'note' }, `Forma base: ${section.formaBase}`));
  const senses = section.entradas.flatMap(({ categoria, acepciones }) =>
    acepciones.map((text) => (categoria ? { text, category: categoria } : { text })),
  );
  element.append(
    radioGroup(`Acepciones de ${section.termino}`, senses),
    el('p', { class: 'note' }, `Fuente: ${source.nombre}`),
  );
  return element;
}

function footer(sections: readonly Section[], source: Attribution): HTMLElement {
  const element = el('footer');
  if (sections.some((section) => section.origen === 'glosario')) {
    element.append(el('p', {}, 'Glosario: redacción propia de Lector.'));
  }
  if (sections.some((section) => section.origen !== 'glosario')) {
    element.append(el('p', {}, `${source.nombre} (${source.licencia}). ${source.texto}`));
    if (source.url.startsWith('https://')) {
      element.append(el('a', { href: source.url, target: '_blank', rel: 'noopener noreferrer' }, source.url));
    }
  }
  return element;
}

export function resultContent(result: Resolution, source: Attribution): HTMLElement[] {
  if (result.secciones.length === 0) {
    const message = `Sin resultados para «${result.consulta}». No hay entrada en el glosario ni en el diccionario.`;
    return [el('p', { class: 'empty' }, message)];
  }
  const sections = result.secciones.map((section) =>
    section.origen === 'glosario' ? glossarySection(section) : dictionarySection(section, source),
  );
  return [...sections, footer(result.secciones, source)];
}

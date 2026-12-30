import { describe, expect, it } from 'vitest';
import type { Attribution } from '../../src/core/dictionary';
import type { Resolution } from '../../src/core/resolve';
import { markSuggestion, resultContent, translationSection } from '../../src/ui/render';
import { createSavePanel, type Choice } from '../../src/ui/saved';

const source = (id: Attribution['id'], nombre: string): Attribution => ({
  id,
  nombre,
  licencia: 'CC BY-SA 4.0',
  licenciaUrl: 'https://example.invalid/license',
  url: 'https://example.invalid/',
  texto: `Full credit of ${nombre}.`,
});
const sources = [source('eswikt', 'Wikcionario'), source('wikdict', 'WikDict')];

const result: Resolution = {
  consulta: 'glim',
  oracion: 'A glim.',
  secciones: [
    {
      origen: 'diccionario',
      termino: 'glim',
      entradas: [
        { fuente: 'eswikt', categoria: 'sustantivo', acepciones: [{ texto: 'Luz <b>.' }] },
        { fuente: 'wikdict', lema: 'Glim', acepciones: [{ texto: 'luz', glosa: 'small light' }] },
      ],
    },
  ],
};

function render(value: Resolution = result): HTMLElement {
  const element = document.createElement('div');
  element.append(...resultContent(value, sources));
  return element;
}

describe('resultContent', () => {
  it('shows one group per source, es.wiktionary first, each naming its source', () => {
    const groups = [...render().querySelectorAll('.source')];
    expect(groups.map((group) => group.querySelector('.note')!.textContent)).toEqual([
      'Fuente: Wikcionario',
      'Fuente: WikDict',
    ]);
    expect(groups.map((group) => group.querySelectorAll('[role="radio"]').length)).toEqual([1, 1]);
  });

  it('shows the English gloss apart and the original casing, always as text', () => {
    const element = render();
    expect(element.querySelector('.gloss')!.textContent).toBe('small light');
    expect(element.textContent).toContain('Glim · ');
    expect(element.textContent).toContain('Luz <b>.');
    expect(element.querySelector('b')).toBeNull();
  });

  it('credits the sources shown and keeps the full attribution in a disclosure', () => {
    const element = render();
    const footer = element.querySelector('footer')!;
    expect(footer.querySelector('p')!.textContent).toBe(
      'Wikcionario (CC BY-SA 4.0) · WikDict (CC BY-SA 4.0)',
    );
    const details = footer.querySelector('details')!;
    expect(details.querySelector('summary')!.textContent).toBe('Fuentes');
    expect(details.textContent).toContain('Full credit of WikDict.');
    expect(details.textContent).toContain('https://example.invalid/license');
  });

  it('marks the suggested sense with a visible label, leaving all of them and the choice alone', () => {
    const element = render();
    const texts = () => [...element.querySelectorAll('.sense')].map((sense) => sense.textContent);
    const before = texts();
    const text = markSuggestion(element, { seccion: 0, entrada: 1, acepcion: 0 });
    const marked = element.querySelectorAll('.sense.suggested');
    expect(marked).toHaveLength(1);
    expect(marked[0]!.querySelector('.suggestion')!.textContent).toBe('Sugerida por el modelo');
    expect(marked[0]!.getAttribute('aria-checked')).toBe('false');
    // What saving it proposes does not include the label.
    expect((marked[0] as HTMLElement).dataset['significado']).toBe('luz');
    expect(text).toBe('luz');
    expect(texts()[0]).toBe(before[0]);
    expect(texts()).toHaveLength(2);
  });

  it('marks nothing for an address that is not on screen', () => {
    const element = render();
    expect(markSuggestion(element, { seccion: 1, entrada: 0, acepcion: 0 })).toBeNull();
    expect(element.querySelector('.suggested')).toBeNull();
  });

  it('credits no dictionary when only the glossary answered', () => {
    const element = render({
      ...result,
      secciones: [
        {
          origen: 'glosario',
          termino: 'glim',
          explicacion: 'Una luz.',
          ejemplo: 'A glim.',
          revisado: true,
        },
      ],
    });
    expect(element.querySelector('details')).toBeNull();
    expect(element.querySelector('footer')!.textContent).toBe('Glosario: redacción propia de Lector.');
  });
});

describe('translationSection', () => {
  const written = 'destello <b>breve</b> & tenue';

  it('shows what the model wrote as text, saying where it comes from', () => {
    const section = translationSection(written);
    expect(section.dataset['origen']).toBe('modelo');
    expect(section.querySelector('.origin')!.textContent).toBe('Traducción del modelo');
    expect(section.querySelector('.note')!.textContent).toBe('Generada por el modelo, no viene del diccionario.');
    expect(section.querySelector('.sense')!.textContent).toBe(written);
    expect(section.querySelector('b')).toBeNull();
    expect(section.querySelector('.discarded')).toBeNull();
  });

  it('says so when the dictionary had senses and none fits', () => {
    const section = translationSection(written, { descartadas: true });
    expect(section.querySelector('.discarded')!.textContent).toBe(
      'Ninguna acepción del diccionario encaja en esta oración.',
    );
    expect(section.querySelector('.sense')!.textContent).toBe(written);
  });

  it('can be chosen as the meaning, saved as nothing from a dictionary', async () => {
    const results = document.createElement('div');
    results.append(translationSection(written));
    const saved: Choice[] = [];
    const panel = createSavePanel(
      {
        items: () => [],
        save: async (choice) => void saved.push(choice),
        edit: async () => {},
        remove: async () => {},
        openWords: () => {},
        openSearch: () => {},
      },
      { term: () => 'zyglow', results, body: document.createElement('div'), changed: () => {} },
    );
    panel.ready();
    results.querySelector<HTMLButtonElement>('.sense')!.click();
    panel.bar.querySelector<HTMLButtonElement>('.action')!.click();
    expect(panel.form.querySelector('textarea')!.value).toBe(written);
    // Not requestSubmit(): jsdom ignores it on a form outside the document.
    panel.form.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(saved).toEqual([{ termino: 'zyglow', formaBase: '', origen: 'manual', significado: written, nota: '' }]);
  });
});

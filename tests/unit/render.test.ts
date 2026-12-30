import { describe, expect, it } from 'vitest';
import type { Attribution } from '../../src/core/dictionary';
import type { Resolution } from '../../src/core/resolve';
import { resultContent } from '../../src/ui/render';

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

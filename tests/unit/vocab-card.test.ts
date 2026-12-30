import { describe, expect, it } from 'vitest';
import type { Tarjeta } from '../../src/core/model/card';
import { createSavePanel, type Choice } from '../../src/ui/saved';
import { cardChips, cardView, errorView } from '../../src/ui/vocab-card';

const card: Tarjeta = {
  categoria: 'verbo',
  registro: 'tecnico',
  pronunciacion: '/ɡlɪm/',
  traduccion: 'destellar <b>',
  definicion: 'Dar una luz <i>pequeña</i>.',
  enContexto: 'Aquí parpadea.',
  usos: [{ patron: 'glim + at', explicacion: 'hacia dónde' }],
  ejemplos: [
    { en: 'Lamps glim. Glim again, glimmer.', es: 'Las lámparas brillan.' },
    { en: 'Nothing to mark.', es: 'Nada.' },
  ],
};

const context = { palabra: 'glim', oracion: 'The lamps <glim> at night.', offset: 11 };

const view = (value: Tarjeta = card) => cardView(value, context).element;
const headings = (element: HTMLElement) => [...element.querySelectorAll('h3')].map((heading) => heading.textContent);

describe('cardView', () => {
  it('shows every section, with all the text of the model as text', () => {
    const element = view();
    expect(element.querySelector('.translation')!.textContent).toBe('destellar <b>');
    expect(element.querySelector('.definition')!.textContent).toBe('Dar una luz <i>pequeña</i>.');
    expect(element.querySelector('b, i')).toBeNull();
    expect(headings(element)).toEqual(['En esta oración', 'Cómo se usa', 'Ejemplos']);
    expect(element.querySelector('.use')!.textContent).toBe('glim + at · hacia dónde');
    expect(element.querySelector('.use strong')!.textContent).toBe('glim + at');
    expect(element.querySelector('.generated')!.textContent).toBe(
      'Explicación generada por el modelo, no viene del diccionario.',
    );
  });

  it('quotes the sentence with the word marked', () => {
    const quote = view().querySelector('.excerpt')!;
    expect(quote.textContent).toBe('“The lamps <glim> at night.”');
    expect(quote.querySelector('mark')!.textContent).toBe('glim');
    expect(view().querySelector('.in-context')!.textContent).toBe('Aquí parpadea.');
  });

  it('puts the word in bold in the examples where it appears, and nowhere else', () => {
    const [first, second] = [...view().querySelectorAll('.example .en')];
    expect([...first!.querySelectorAll('strong')].map((strong) => strong.textContent)).toEqual(['glim', 'Glim']);
    expect(first!.textContent).toBe('Lamps glim. Glim again, glimmer.');
    expect(second!.querySelector('strong')).toBeNull();
  });

  it('leaves out what has no content, and names a single example', () => {
    const bare = view({ ...card, definicion: '', enContexto: '', usos: [], ejemplos: [] });
    expect(headings(bare)).toEqual(['En esta oración']);
    expect(bare.querySelector('.definition, .in-context, .use, .example')).toBeNull();
    expect(headings(view({ ...card, usos: [], ejemplos: [card.ejemplos[0]!] }))).toEqual([
      'En esta oración',
      'Ejemplo',
    ]);
  });
});

describe('cardChips', () => {
  const chips = (value: Tarjeta) => {
    const header = document.createElement('div');
    header.append(...cardChips(value));
    return [...header.querySelectorAll('span')].map((span) => span.textContent);
  };

  it('shows the pronunciation, the category and a register that is not neutral', () => {
    expect(chips(card)).toEqual(['/ɡlɪm/', 'Verbo', 'Uso técnico']);
    expect(chips({ ...card, pronunciacion: '', registro: 'neutro', categoria: 'conjuncion' })).toEqual([
      'Conjunción',
    ]);
  });
});

describe('errorView', () => {
  it('says what failed and offers to try again', () => {
    let retried = 0;
    const { element } = errorView('Clave inválida o sin permiso.', () => (retried += 1));
    const alert = element.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('No se pudo consultar al modelo');
    expect(alert.textContent).toContain('Clave inválida o sin permiso.');
    element.querySelector('button')!.click();
    expect(retried).toBe(1);
  });

  it('does not say the same thing twice', () => {
    const { element } = errorView('No se pudo consultar al modelo.', () => {});
    expect(element.querySelectorAll('p')).toHaveLength(1);
  });
});

describe('saving from a card', () => {
  function setup() {
    const results = document.createElement('div');
    results.innerHTML =
      '<section data-termino="glim out" data-origen="expresion"><button class="sense" data-significado="apagarse"></button></section>';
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
      {
        term: () => 'glim',
        proposed: () => 'destellar',
        results,
        body: document.createElement('div'),
        changed: () => {},
      },
    );
    panel.ready();
    const open = () => panel.saveButton.click();
    const submit = () =>
      // Not requestSubmit(): jsdom ignores it on a form outside the document.
      panel.form.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    return { results, panel, saved, open, submit };
  }

  it('proposes the translation as a meaning of the reader’s own', () => {
    const { panel, saved, open, submit } = setup();
    open();
    expect(panel.form.querySelector('textarea')!.value).toBe('destellar');
    submit();
    expect(saved).toEqual([
      { termino: 'glim', formaBase: '', origen: 'manual', significado: 'destellar', nota: '' },
    ]);
  });

  it('keeps preferring a dictionary sense that was chosen', () => {
    const { results, panel, saved, open, submit } = setup();
    results.querySelector<HTMLButtonElement>('.sense')!.click();
    open();
    expect(panel.form.querySelector('textarea')!.value).toBe('apagarse');
    submit();
    expect(saved).toMatchObject([{ termino: 'glim out', origen: 'expresion', significado: 'apagarse' }]);
  });
});

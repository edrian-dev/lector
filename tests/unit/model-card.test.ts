import { describe, expect, it } from 'vitest';
import { CATEGORIAS, CATEGORY_LABELS, REGISTER_LABELS, REGISTROS } from '../../src/core/model/card';
import { interpretCard, isComplete, LIMITS_OF_CARD } from '../../src/core/model/interpret';

const written = {
  categoria: 'verbo',
  registro: 'tecnico',
  pronunciacion: '/ɡlɪm/',
  traduccion: 'destellar, brillar',
  definicion: 'Dar una luz pequeña.',
  enContexto: 'Aquí indica que la señal parpadea.',
  usos: [{ patron: 'glim + at', explicacion: 'indica hacia dónde brilla' }],
  ejemplos: [{ en: 'The lamps glim at night.', es: 'Las lámparas brillan de noche.' }],
};

describe('labels', () => {
  it('names every category and register in Spanish, with no chip for a neutral one', () => {
    expect(CATEGORIAS).toHaveLength(14);
    for (const categoria of CATEGORIAS) expect(CATEGORY_LABELS[categoria]).toBeTruthy();
    expect(CATEGORY_LABELS.conjuncion).toBe('Conjunción');
    expect(CATEGORY_LABELS['verbo-frasal']).toBe('Verbo frasal');
    expect(CATEGORY_LABELS['nombre-propio']).toBe('Nombre propio');
    expect(REGISTROS.map((registro) => REGISTER_LABELS[registro])).toEqual(['', 'Formal', 'Informal', 'Uso técnico']);
  });
});

describe('interpretCard', () => {
  it('keeps a well formed card as it is', () => {
    expect(interpretCard(written)).toEqual(written);
  });

  it('puts every text on one line, trimmed', () => {
    const card = interpretCard({
      ...written,
      traduccion: '  destellar,\n\n brillar ',
      usos: [{ patron: ' glim\t+ at ', explicacion: 'indica\nhacia dónde' }],
    });
    expect(card).toMatchObject({
      traduccion: 'destellar, brillar',
      usos: [{ patron: 'glim + at', explicacion: 'indica hacia dónde' }],
    });
  });

  it('caps the length of every text, halving no character', () => {
    const long = 'x'.repeat(500);
    const card = interpretCard({
      ...written,
      pronunciacion: long,
      traduccion: long,
      definicion: long,
      enContexto: `${'x'.repeat(199)}\u{1F600}z`,
      usos: [{ patron: long, explicacion: long }],
      ejemplos: [{ en: long, es: long }],
    })!;
    expect(LIMITS_OF_CARD).toEqual({
      pronunciacion: 60,
      traduccion: 160,
      definicion: 200,
      enContexto: 200,
      patron: 80,
      explicacion: 160,
      ejemplo: 200,
    });
    expect(card.pronunciacion).toHaveLength(60);
    expect(card.traduccion).toHaveLength(160);
    expect(card.definicion).toHaveLength(200);
    expect(card.enContexto).toBe(`${'x'.repeat(199)}\u{1F600}`);
    expect(card.usos[0]!.patron).toHaveLength(80);
    expect(card.usos[0]!.explicacion).toHaveLength(160);
    expect(card.ejemplos[0]).toEqual({ en: 'x'.repeat(200), es: 'x'.repeat(200) });
  });

  it('keeps three usages and two examples at most, dropping incomplete ones first', () => {
    const use = (patron: string) => ({ patron, explicacion: 'algo' });
    const example = (en: string) => ({ en, es: 'algo' });
    const card = interpretCard({
      ...written,
      usos: [{ patron: 'a', explicacion: ' ' }, { explicacion: 'b' }, null, ...['c', 'd', 'e', 'f'].map(use)],
      ejemplos: [{ en: 'Only English.', es: '' }, 'text', ...['g', 'h', 'i'].map(example)],
    })!;
    expect(card.usos.map(({ patron }) => patron)).toEqual(['c', 'd', 'e']);
    expect(card.ejemplos.map(({ en }) => en)).toEqual(['g', 'h']);
  });

  it('falls back on an unknown category or register', () => {
    expect(interpretCard({ ...written, categoria: 'gerundio', registro: 7 })).toMatchObject({
      categoria: 'otro',
      registro: 'neutro',
    });
  });

  it('takes missing optional parts as empty', () => {
    expect(interpretCard({ traduccion: 'luz' })).toEqual({
      categoria: 'otro',
      registro: 'neutro',
      pronunciacion: '',
      traduccion: 'luz',
      definicion: '',
      enContexto: '',
      usos: [],
      ejemplos: [],
    });
  });

  it.each([
    ['no translation', { ...written, traduccion: '  ' }],
    ['a translation that is not text', { ...written, traduccion: ['luz'] }],
    ['no answer', null],
    ['a text', 'luz'],
  ])('has no card with %s', (_name, value) => {
    expect(interpretCard(value)).toBeNull();
  });
});

describe('isComplete', () => {
  it('accepts only a finished answer with something read in it', () => {
    expect(isComplete({ stop_reason: 'end_turn', parsed_output: {} })).toBe(true);
    expect(isComplete({ stop_reason: 'end_turn', parsed_output: null })).toBe(false);
    for (const stop_reason of ['refusal', 'max_tokens', 'schema_enforcement_failed', 'tool_use', null]) {
      expect(isComplete({ stop_reason, parsed_output: written })).toBe(false);
    }
  });
});

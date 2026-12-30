import { describe, expect, it } from 'vitest';
import { candidatesOf, MAX_CANDIDATES, MAX_SENTENCE } from '../../src/core/model/candidates';
import type { DictionarySection, GlossarySection, Resolution, Section } from '../../src/core/resolve';

const word = (acepciones: number, over: Partial<DictionarySection> = {}): DictionarySection => ({
  origen: 'diccionario',
  termino: 'glim',
  entradas: [
    {
      fuente: 'dev',
      categoria: 'sustantivo',
      acepciones: Array.from({ length: acepciones }, (_, at) => ({ texto: `sentido ${at + 1}` })),
    },
  ],
  ...over,
});

const glossary: GlossarySection = {
  origen: 'glosario',
  termino: 'glim',
  explicacion: 'Luz pequeña.',
  ejemplo: '',
  revisado: true,
};

const resolution = (secciones: Section[], oracion = 'The glim went out.'): Resolution => ({
  consulta: 'glim',
  oracion,
  secciones,
});

describe('candidatesOf', () => {
  it('flattens expressions and words in order, each with its address and what is shown', () => {
    const expression: DictionarySection = {
      origen: 'expresion',
      termino: 'glim out',
      entradas: [{ fuente: 'dev', categoria: 'verbo', acepciones: [{ texto: 'apagarse', glosa: 'to die' }] }],
    };
    const both = word(1);
    both.entradas.push({ fuente: 'wikdict', acepciones: [{ texto: 'destello\n breve' }] });
    expect(candidatesOf(resolution([expression, both]))).toEqual([
      { direccion: { seccion: 0, entrada: 0, acepcion: 0 }, texto: 'glim out — verbo: apagarse (to die)' },
      { direccion: { seccion: 1, entrada: 0, acepcion: 0 }, texto: 'sustantivo: sentido 1' },
      { direccion: { seccion: 1, entrada: 1, acepcion: 0 }, texto: 'destello breve' },
    ]);
  });

  it.each([
    ['no result', []],
    ['a single sense', [word(1)]],
    ['a glossary term, even with senses besides it', [glossary, word(3)]],
    ['more senses than the cap', [word(MAX_CANDIDATES + 1)]],
  ] as [string, Section[]][])('skips %s', (_name, secciones) => {
    expect(candidatesOf(resolution(secciones))).toBeNull();
  });

  it('takes exactly the cap, and a sentence of exactly the limit', () => {
    const oracion = 'x'.repeat(MAX_SENTENCE);
    expect(candidatesOf(resolution([word(MAX_CANDIDATES)], oracion))).toHaveLength(MAX_CANDIDATES);
  });

  it('skips a sentence over the limit instead of cutting it', () => {
    expect(candidatesOf(resolution([word(2)], 'x'.repeat(MAX_SENTENCE + 1)))).toBeNull();
  });
});

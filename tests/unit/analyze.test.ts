// What is recognised inside a phrase and for a typed term. All text is invented.
import { describe, expect, it } from 'vitest';
import { analyzePhrase, searchTerm } from '../../src/core/analyze';
import type { DictionaryEntry } from '../../src/core/dictionary';
import { createGlossary } from '../../src/core/glossary';

const entry = (word: string, categoria?: string): DictionaryEntry => ({
  fuente: 'dev',
  ...(categoria ? { categoria } : {}),
  acepciones: [{ texto: `es:${word}` }],
});

const words: Record<string, DictionaryEntry[]> = Object.fromEntries(
  ['carry', 'crew', 'the', 'plan', 'out', 'two'].map((word) => [word, [entry(word)]]),
);
words['carry out'] = [entry('carry out', 'verbo')];
words['set up'] = [entry('set up', 'verbo')];
const deps = {
  glossary: createGlossary([
    { termino: 'bounded context', variantes: [], explicacion: 'Contexto.', ejemplo: 'x', revisado: false },
  ]),
  dictionary: {
    lookup: async (headword: string) => words[headword] ?? null,
    lemmas: async () => [],
  },
};

const terms = (sections: { origen: string; termino: string }[]) => sections.map((s) => `${s.origen}:${s.termino}`);

describe('analyzePhrase', () => {
  it('lists the expressions inside, longest first, and then every word once', async () => {
    const result = await analyzePhrase('Two crews carried out the plan, the bounded context', deps);
    expect(terms(result.expresiones)).toEqual(['glosario:bounded context', 'expresion:carry out']);
    expect(result.palabras.map((word) => word.palabra.toLowerCase())).toEqual([
      'two', 'crews', 'carried', 'out', 'the', 'plan', 'bounded', 'context',
    ]);
    const crews = result.palabras[1]!;
    expect(crews.secciones[0]).toMatchObject({ termino: 'crew', formaBase: 'crew' });
    expect(result.palabras.filter((word) => word.comun).map((word) => word.palabra)).toEqual(['out', 'the']);
  });

  it('finds a separated verb', async () => {
    const result = await analyzePhrase('set the old lamp up', deps);
    expect(terms(result.expresiones)).toEqual(['expresion:set up']);
  });
});

describe('searchTerm', () => {
  it('resolves one word with its base form', async () => {
    expect(terms((await searchTerm(' Crews ', deps)).secciones)).toEqual(['diccionario:crew']);
  });

  it('resolves an expression as a whole', async () => {
    expect(terms((await searchTerm('carried out', deps)).secciones)).toEqual(['expresion:carry out']);
    expect(terms((await searchTerm('Bounded  context', deps)).secciones)).toEqual(['glosario:bounded context']);
  });

  it('is empty for something unknown, without guessing', async () => {
    expect((await searchTerm('zyglow', deps)).secciones).toEqual([]);
    expect((await searchTerm('zyglow plan', deps)).secciones).toEqual([]);
  });
});

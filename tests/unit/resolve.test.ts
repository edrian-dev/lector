import { describe, expect, it } from 'vitest';
import type { DictionaryEntry } from '../../src/core/dictionary';
import { createGlossary } from '../../src/core/glossary';
import { resolve } from '../../src/core/resolve';

const term = (termino: string, variantes: string[] = []) => ({
  termino,
  variantes,
  explicacion: `Sobre ${termino}`,
  ejemplo: `About ${termino}.`,
  revisado: false,
});

const entry = (word: string, categoria?: string): DictionaryEntry => ({
  fuente: 'dev',
  ...(categoria ? { categoria } : {}),
  acepciones: [{ texto: `es:${word}` }],
});

const words: Record<string, DictionaryEntry[]> = Object.fromEntries(
  ['decide', 'carry', 'carry out', 'carried', 'throughput', 'system', 'out'].map((word) => [
    word,
    [entry(word)],
  ]),
);
words['set up'] = [entry('set up', 'locución verbal transitiva')];
words['look for'] = [entry('look for', 'verbo')];
words['head out'] = [entry('head out', 'adverbio')];
words['roll out'] = [entry('roll out', 'sustantivo'), entry('roll out', 'verbo')];
words['glim'] = [entry('glim')];
words['glimmed'] = [entry('glimmed')];
const lemmas: Record<string, string[]> = { glommen: ['glim'], glimmed: ['decide'] };
const deps = {
  glossary: createGlossary([term('throughput'), term('bounded context', ['bounded contexts'])]),
  dictionary: {
    lookup: async (headword: string) => words[headword] ?? null,
    lemmas: async (headword: string) => lemmas[headword] ?? [],
  },
};

async function run(oracion: string, palabra: string) {
  return resolve({ palabra, oracion, offsetInSentence: oracion.indexOf(palabra) }, deps);
}
const summary = async (oracion: string, palabra: string) =>
  (await run(oracion, palabra)).secciones.map((section) => `${section.origen}:${section.termino}`);

describe('resolve', () => {
  it('echoes the query', async () => {
    const result = await run('She decides.', 'decides');
    expect(result).toMatchObject({ consulta: 'decides', oracion: 'She decides.' });
  });

  it('puts the glossary before the dictionary', async () => {
    expect(await summary('Throughput matters.', 'Throughput')).toEqual([
      'glosario:throughput',
      'diccionario:throughput',
    ]);
  });

  it('matches a multiword glossary term from any of its words', async () => {
    expect(await summary('Our bounded contexts end here.', 'contexts')).toEqual([
      'glosario:bounded context',
    ]);
  });

  it('uses the base form and reports it', async () => {
    const result = await run('She decides.', 'decides');
    expect(result.secciones).toEqual([
      { origen: 'diccionario', termino: 'decide', formaBase: 'decide', entradas: words['decide'] },
    ]);
  });

  it('does not report a base form for an exact match', async () => {
    const [section] = (await run('The system works.', 'system')).secciones;
    expect(section).not.toHaveProperty('formaBase');
  });

  it('orders expression before word', async () => {
    expect(await summary('They carried out the plan.', 'carried')).toEqual([
      'expresion:carry out',
      'diccionario:carried',
    ]);
    expect(await summary('They carried out the plan.', 'out')).toEqual([
      'expresion:carry out',
      'diccionario:out',
    ]);
  });

  it('returns no sections instead of guessing', async () => {
    expect((await run('He said zyglow loudly.', 'zyglow')).secciones).toEqual([]);
  });

  it('accepts a separated expression only when the entry is a verb', async () => {
    expect(await summary('We set the lamp up.', 'set')).toEqual(['expresion:set up']);
    expect(await summary('Roll the mat out.', 'out')).toEqual(['expresion:roll out', 'diccionario:out']);
    expect(await summary('Keep your head well out.', 'head')).toEqual([]);
  });

  it('does not separate through other particles, but still matches them side by side', async () => {
    expect(await summary('Look it up for me.', 'Look')).toEqual([]);
    expect(await summary('We look for it.', 'look')).toEqual(['expresion:look for']);
    expect(await summary('A head out of water.', 'head')).toEqual(['expresion:head out']);
  });

  it('follows the lemma declared by the dictionary before guessing', async () => {
    const [section] = (await run('Glommen.', 'Glommen')).secciones;
    expect(section).toMatchObject({ termino: 'glim', formaBase: 'glim' });
  });

  it('prefers the clicked word over a declared lemma', async () => {
    expect(await summary('Glimmed.', 'Glimmed')).toEqual(['diccionario:glimmed']);
  });

  it('copes with an offset that matches no word', async () => {
    const result = await resolve({ palabra: 'decides', oracion: '', offsetInSentence: 0 }, deps);
    expect(result.secciones.map((section) => section.termino)).toEqual(['decide']);
  });
});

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

const words: Record<string, DictionaryEntry[]> = Object.fromEntries(
  ['decide', 'carry', 'carry out', 'carried', 'throughput', 'system', 'out'].map((word) => [
    word,
    [{ acepciones: [`es:${word}`] }],
  ]),
);
const deps = {
  glossary: createGlossary([term('throughput'), term('bounded context', ['bounded contexts'])]),
  dictionary: { lookup: async (headword: string) => words[headword] ?? null },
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

  it('copes with an offset that matches no word', async () => {
    const result = await resolve({ palabra: 'decides', oracion: '', offsetInSentence: 0 }, deps);
    expect(result.secciones.map((section) => section.termino)).toEqual(['decide']);
  });
});

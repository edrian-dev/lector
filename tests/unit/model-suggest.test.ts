// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createChoiceCache } from '../../src/core/model/cache';
import { ChooserError, type ChooserInput, type SenseChooser } from '../../src/core/model/chooser';
import type { ModelSettings } from '../../src/core/model/settings';
import { createSuggester } from '../../src/core/model/suggest';
import type { Resolution } from '../../src/core/resolve';

const query = { palabra: 'bar', oracion: 'The bar hums.', offsetInSentence: 4 };

const resolution: Resolution = {
  consulta: 'bar',
  oracion: query.oracion,
  secciones: [
    {
      origen: 'diccionario',
      termino: 'bar',
      entradas: [{ fuente: 'dev', acepciones: [{ texto: 'barra' }, { texto: 'banco de arena' }] }],
    },
  ],
};

interface Setup {
  settings?: ModelSettings;
  key?: boolean;
  result?: Resolution;
  chooser?: SenseChooser;
}

function setup({
  settings = { activo: true, modelo: 'claude-haiku-5-5' },
  key = true,
  result = resolution,
  chooser = async () => ({ indice: 1 }),
}: Setup = {}) {
  const asked: ChooserInput[] = [];
  let resolved = 0;
  let stored: unknown;
  let pending = 0;
  const suggest = createSuggester({
    settings: async () => settings,
    hasKey: async () => key,
    resolve: async () => {
      resolved += 1;
      return result;
    },
    cache: createChoiceCache({
      read: async () => stored,
      write: async (value) => {
        stored = value;
      },
    }),
    chooser: (input) => {
      asked.push(input);
      return chooser(input);
    },
    signal: () => new AbortController().signal,
  });
  return {
    run: () => suggest(query, () => (pending += 1)),
    asked,
    resolved: () => resolved,
    pending: () => pending,
  };
}

describe('createSuggester', () => {
  it('asks the chooser about the senses shown and answers where the chosen one is', async () => {
    const { run, asked, pending } = setup();
    expect(await run()).toEqual({ estado: 'elegida', eleccion: { seccion: 0, entrada: 0, acepcion: 1 } });
    expect(asked[0]).toMatchObject({
      palabra: 'bar',
      oracion: 'The bar hums.',
      candidatos: ['barra', 'banco de arena'],
      modelo: 'claude-haiku-5-5',
    });
    expect(pending()).toBe(1);
  });

  it('answers the second time from the cache, without announcing a wait', async () => {
    const { run, asked, pending } = setup();
    await run();
    expect(await run()).toMatchObject({ estado: 'elegida' });
    expect([asked.length, pending()]).toEqual([1, 1]);
  });

  it.each([
    ['the feature is off', { settings: { activo: false, modelo: 'claude-haiku-5-5' as const } }, 'desactivado'],
    ['there is no key', { key: false }, 'sin-clave'],
  ] as const)('does nothing when %s', async (_name, options, motivo) => {
    const { run, asked, resolved, pending } = setup(options);
    expect(await run()).toEqual({ estado: 'apagado', motivo });
    expect([asked.length, resolved(), pending()]).toEqual([0, 0, 0]);
  });

  it('skips a lookup with nothing to choose between', async () => {
    const { run, asked } = setup({ result: { ...resolution, secciones: [] } });
    expect(await run()).toEqual({ estado: 'omitido' });
    expect(asked).toEqual([]);
  });

  it('answers and caches "no suggestion"', async () => {
    const { run, asked } = setup({ chooser: async () => ({ indice: null }) });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
    expect(asked).toHaveLength(1);
  });

  it('does not trust an index out of range, whatever the chooser says', async () => {
    const { run } = setup({ chooser: async () => ({ indice: 2 }) });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
  });

  it('turns a failure into a short status, and tries again next time', async () => {
    const { run, asked } = setup({
      chooser: async () => {
        throw new ChooserError('Límite alcanzado.');
      },
    });
    expect(await run()).toEqual({ estado: 'error', mensaje: 'Límite alcanzado.' });
    await run();
    expect(asked).toHaveLength(2);
  });

  it('never passes on the text of an unexpected error', async () => {
    const { run } = setup({
      chooser: async () => {
        throw new Error('secret detail');
      },
    });
    const answer = await run();
    expect(answer.estado).toBe('error');
    expect(JSON.stringify(answer)).not.toContain('secret');
  });
});

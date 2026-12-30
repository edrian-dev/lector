// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createChoiceCache } from '../../src/core/model/cache';
import { ChooserError, type ChooserInput, type SenseChooser, type Translator } from '../../src/core/model/chooser';
import { MAX_SENTENCE } from '../../src/core/model/candidates';
import type { ModelSettings } from '../../src/core/model/settings';
import { createSuggester, MAX_WORD } from '../../src/core/model/suggest';
import type { Query, Resolution } from '../../src/core/resolve';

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
  translator?: Translator;
  asks?: Query;
}

function setup({
  settings = { activo: true, modelo: 'claude-haiku-5-5' },
  key = true,
  result = resolution,
  chooser = async () => ({ indice: 1 }),
  translator = async () => ({ traduccion: 'destello' }),
  asks = query,
}: Setup = {}) {
  const asked: ChooserInput[] = [];
  const translated: Parameters<Translator>[0][] = [];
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
    translator: (input) => {
      translated.push(input);
      return translator(input);
    },
    signal: () => new AbortController().signal,
  });
  return {
    run: () => suggest(asks, () => (pending += 1)),
    translated,
    stored: () => stored,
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
    const single: Resolution = {
      ...resolution,
      secciones: [
        { origen: 'diccionario', termino: 'bar', entradas: [{ fuente: 'dev', acepciones: [{ texto: 'barra' }] }] },
      ],
    };
    const { run, asked, translated } = setup({ result: single });
    expect(await run()).toEqual({ estado: 'omitido' });
    expect([asked.length, translated.length]).toEqual([0, 0]);
  });

  const discarded = { estado: 'traducida', traduccion: 'destello', descartadas: true };

  it('asks for a translation when no sense fits, and caches both answers', async () => {
    const { run, asked, translated } = setup({ chooser: async () => ({ indice: null }) });
    expect(await run()).toEqual(discarded);
    expect(await run()).toEqual(discarded);
    expect([asked.length, translated.length]).toEqual([1, 1]);
  });

  it('says only that no sense fits when the model cannot translate either', async () => {
    const { run } = setup({ chooser: async () => ({ indice: null }), translator: async () => ({ traduccion: null }) });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
  });

  it('does not trust an index out of range, whatever the chooser says', async () => {
    const { run } = setup({ chooser: async () => ({ indice: 2 }) });
    expect(await run()).toEqual(discarded);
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

describe('createSuggester, for a word found nowhere', () => {
  const nothing: Resolution = { ...resolution, secciones: [] };
  const answer = { estado: 'traducida', traduccion: 'destello' };

  it('asks for a translation of the word in its sentence, not for a sense', async () => {
    const { run, asked, translated, pending } = setup({ result: nothing });
    expect(await run()).toEqual(answer);
    expect(translated).toMatchObject([{ palabra: 'bar', oracion: 'The bar hums.', modelo: 'claude-haiku-5-5' }]);
    expect([asked.length, pending()]).toEqual([0, 1]);
  });

  it('answers the second time from the cache, which holds no text of the book', async () => {
    const { run, translated, pending, stored } = setup({ result: nothing });
    await run();
    expect(await run()).toEqual(answer);
    expect([translated.length, pending()]).toEqual([1, 1]);
    expect(stored()).toEqual([[expect.stringMatching(/^[0-9a-f]{64}$/), 'destello']]);
  });

  it.each([
    ['the feature is off', { settings: { activo: false, modelo: 'claude-haiku-5-5' as const } }],
    ['there is no key', { key: false }],
  ])('asks nothing when %s', async (_name, options) => {
    const { run, translated } = setup({ ...options, result: nothing });
    expect(await run()).toMatchObject({ estado: 'apagado' });
    expect(translated).toEqual([]);
  });

  it.each([
    ['a sentence over the limit', { result: { ...nothing, oracion: 'x'.repeat(MAX_SENTENCE + 1) } }],
    ['a word over the limit', { result: nothing, asks: { ...query, palabra: 'x'.repeat(MAX_WORD + 1) } }],
  ])('skips %s', async (_name, options) => {
    const { run, translated, pending } = setup(options);
    expect(await run()).toEqual({ estado: 'omitido' });
    expect([translated.length, pending()]).toEqual([0, 0]);
  });

  it('takes a sentence and a word of exactly the limit', async () => {
    const { run } = setup({
      result: { ...nothing, oracion: 'x'.repeat(MAX_SENTENCE) },
      asks: { ...query, palabra: 'x'.repeat(MAX_WORD) },
    });
    expect(MAX_WORD).toBe(60);
    expect(await run()).toEqual(answer);
  });

  it('answers and caches "no translation"', async () => {
    const { run, translated } = setup({ result: nothing, translator: async () => ({ traduccion: null }) });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
    expect(await run()).toEqual({ estado: 'sin-eleccion' });
    expect(translated).toHaveLength(1);
  });

  it('bounds the text itself, whatever the translator says', async () => {
    const { run } = setup({ result: nothing, translator: async () => ({ traduccion: ` a\n${'b'.repeat(300)}` }) });
    expect((await run()).traduccion).toBe(`a ${'b'.repeat(158)}`);
  });

  it('turns a failure into a short status, and tries again next time', async () => {
    const { run, translated } = setup({
      result: nothing,
      translator: async () => {
        throw new ChooserError('Sin conexión con el modelo.');
      },
    });
    expect(await run()).toEqual({ estado: 'error', mensaje: 'Sin conexión con el modelo.' });
    await run();
    expect(translated).toHaveLength(2);
  });
});

// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createCardCache } from '../../src/core/model/cache';
import type { Tarjeta } from '../../src/core/model/card';
import { ModelError, type CardInput, type CardWriter } from '../../src/core/model/port';
import type { ModelSettings } from '../../src/core/model/settings';
import { createSuggester, MAX_SENTENCE, MAX_WORD } from '../../src/core/model/suggest';
import type { Query } from '../../src/core/resolve';

const query: Query = { palabra: 'bar', oracion: 'The bar hums.', offsetInSentence: 4 };

const card: Tarjeta = {
  categoria: 'sustantivo',
  registro: 'neutro',
  pronunciacion: '',
  traduccion: 'banco de arena',
  definicion: '',
  enContexto: '',
  usos: [],
  ejemplos: [],
};

interface Setup {
  settings?: ModelSettings;
  key?: boolean;
  writer?: CardWriter;
  asks?: Query;
}

function setup({
  settings = { activo: true, modelo: 'claude-haiku-5-5' },
  key = true,
  writer = async () => card,
  asks = query,
}: Setup = {}) {
  const asked: CardInput[] = [];
  let stored: unknown;
  let pending = 0;
  const suggest = createSuggester({
    settings: async () => settings,
    hasKey: async () => key,
    cache: createCardCache({
      read: async () => stored,
      write: async (value) => {
        stored = value;
      },
    }),
    writer: (input) => {
      asked.push(input);
      return writer(input);
    },
    signal: () => new AbortController().signal,
  });
  return {
    run: () => suggest(asks, () => (pending += 1)),
    asked,
    stored: () => stored,
    pending: () => pending,
  };
}

describe('createSuggester', () => {
  it('asks for a card of the word in its sentence, and says there is a wait', async () => {
    const { run, asked, pending } = setup();
    expect(await run()).toEqual({ estado: 'tarjeta', tarjeta: card });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ palabra: 'bar', oracion: 'The bar hums.', modelo: 'claude-haiku-5-5' });
    expect(Object.keys(asked[0]!).sort()).toEqual(['modelo', 'oracion', 'palabra', 'signal']);
    expect(pending()).toBe(1);
  });

  it('answers the second time from the cache, which holds no text of the book', async () => {
    const { run, asked, pending, stored } = setup();
    await run();
    expect(await run()).toEqual({ estado: 'tarjeta', tarjeta: card });
    expect([asked.length, pending()]).toEqual([1, 1]);
    expect(stored()).toEqual([[expect.stringMatching(/^[0-9a-f]{64}$/), card]]);
    expect(JSON.stringify(stored())).not.toContain('hums');
  });

  it.each([
    ['the feature is off', { settings: { activo: false, modelo: 'claude-haiku-5-5' as const } }, 'desactivado'],
    ['there is no key', { key: false }, 'sin-clave'],
  ] as const)('does nothing when %s', async (_name, options, motivo) => {
    const { run, asked, pending } = setup(options);
    expect(await run()).toEqual({ estado: 'apagado', motivo });
    expect([asked.length, pending()]).toEqual([0, 0]);
  });

  it.each([
    ['a sentence over the limit', { ...query, oracion: 'x'.repeat(MAX_SENTENCE + 1) }],
    ['a word over the limit', { ...query, palabra: 'x'.repeat(MAX_WORD + 1) }],
  ])('skips %s', async (_name, asks) => {
    const { run, asked, pending } = setup({ asks });
    expect(await run()).toEqual({ estado: 'omitido' });
    expect([asked.length, pending()]).toEqual([0, 0]);
  });

  it('takes a sentence and a word of exactly the limit', async () => {
    const { run } = setup({ asks: { ...query, oracion: 'x'.repeat(MAX_SENTENCE), palabra: 'x'.repeat(MAX_WORD) } });
    expect([MAX_SENTENCE, MAX_WORD]).toEqual([600, 60]);
    expect(await run()).toMatchObject({ estado: 'tarjeta' });
  });

  it('answers and caches "no card"', async () => {
    const { run, asked } = setup({ writer: async () => null });
    expect(await run()).toEqual({ estado: 'sin-tarjeta' });
    expect(await run()).toEqual({ estado: 'sin-tarjeta' });
    expect(asked).toHaveLength(1);
  });

  it('cleans the card itself, whatever the writer says', async () => {
    const { run } = setup({ writer: async () => ({ ...card, traduccion: ` a\n${'b'.repeat(300)}` }) });
    expect(await run()).toMatchObject({ tarjeta: { traduccion: `a ${'b'.repeat(158)}` } });
  });

  it('turns a failure into a short status, and tries again next time', async () => {
    const { run, asked, stored } = setup({
      writer: async () => {
        throw new ModelError('Límite alcanzado.');
      },
    });
    expect(await run()).toEqual({ estado: 'error', mensaje: 'Límite alcanzado.' });
    await run();
    expect(asked).toHaveLength(2);
    expect(stored()).toBeUndefined();
  });

  it('never passes on the text of an unexpected error', async () => {
    const { run } = setup({
      writer: async () => {
        throw new Error('secret detail');
      },
    });
    const answer = await run();
    expect(answer.estado).toBe('error');
    expect(JSON.stringify(answer)).not.toContain('secret');
  });
});

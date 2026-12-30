// The cache runs in the service worker; Node's crypto.subtle stands in for it.
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CACHE_LIMIT, cardKey, createCardCache, type CacheEntry } from '../../src/core/model/cache';
import type { Tarjeta } from '../../src/core/model/card';

const card = (traduccion: string): Tarjeta => ({
  categoria: 'otro',
  registro: 'neutro',
  pronunciacion: '',
  traduccion,
  definicion: '',
  enContexto: '',
  usos: [],
  ejemplos: [],
});

function setup(limit = 3, initial?: unknown) {
  let stored = initial;
  const cache = createCardCache({
    read: async () => structuredClone(stored),
    write: async (entries) => {
      stored = structuredClone(entries);
    },
    limit,
  });
  return { cache, stored: () => (stored ?? []) as CacheEntry[] };
}

describe('cardKey', () => {
  const word = { palabra: 'bar', oracion: 'The bar hums.' };

  it('is a SHA-256 in hex that changes with the word or the sentence', async () => {
    const keys = await Promise.all(
      [word, { ...word, palabra: 'hums' }, { ...word, oracion: 'The bar hummed.' }].map(cardKey),
    );
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(keys).size).toBe(3);
    expect(await cardKey({ ...word })).toBe(keys[0]);
  });

  it('cannot be the key an earlier version used for a translation', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(['traduccion', word.palabra, word.oracion]));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    expect(await cardKey(word)).not.toBe(Buffer.from(digest).toString('hex'));
  });
});

describe('createCardCache', () => {
  it('computes once, then answers from storage, also "no card"', async () => {
    const { cache, stored } = setup();
    let calls = 0;
    const none = async () => {
      calls += 1;
      return null;
    };
    expect(await cache.resolve('n', none)).toBeNull();
    expect(await cache.resolve('n', none)).toBeNull();
    expect(await cache.resolve('k', async () => card('luz'))).toEqual(card('luz'));
    expect(await cache.resolve('k', none)).toEqual(card('luz'));
    expect(calls).toBe(1);
    expect(stored()).toEqual([
      ['n', null],
      ['k', card('luz')],
    ]);
  });

  it('keeps one request in flight per key, and says who is waiting', async () => {
    const { cache } = setup();
    let calls = 0;
    let finish!: (value: Tarjeta) => void;
    const compute = () => {
      calls += 1;
      return new Promise<Tarjeta>((done) => (finish = done));
    };
    let waiting = 0;
    const pending = () => (waiting += 1);
    const both = [cache.resolve('k', compute, pending), cache.resolve('k', compute, pending)];
    await new Promise((done) => setTimeout(done, 5));
    finish(card('uno'));
    expect(await Promise.all(both)).toEqual([card('uno'), card('uno')]);
    expect([calls, waiting]).toEqual([1, 2]);
    await cache.resolve('k', compute, pending);
    expect(waiting).toBe(2);
  });

  it('does not remember errors', async () => {
    const { cache, stored } = setup();
    await expect(cache.resolve('k', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(stored()).toEqual([]);
    expect(await cache.resolve('k', async () => null)).toBeNull();
  });

  it('holds 1000 answers, dropping the oldest and losing none to concurrent writes', async () => {
    expect(CACHE_LIMIT).toBe(1000);
    const { cache, stored } = setup(3);
    await Promise.all(['a', 'b', 'c', 'd'].map((key) => cache.resolve(key, async () => card(key))));
    expect(stored()).toHaveLength(3);
    await cache.resolve('e', async () => null);
    expect(stored().map(([key]) => key)).not.toContain('a');
    expect(await cache.size()).toBe(3);
  });

  it('pushes out what earlier versions stored as new cards arrive', async () => {
    const { cache, stored } = setup(2, [
      ['old-choice', 1],
      ['old-translation', 'destello'],
    ]);
    await cache.resolve('k', async () => card('luz'));
    expect(stored().map(([key]) => key)).toEqual(['old-translation', 'k']);
  });

  it('empties, and does not take back an answer that was on its way', async () => {
    const { cache } = setup();
    await cache.resolve('a', async () => null);
    let finish!: (value: null) => void;
    const late = cache.resolve('b', () => new Promise<null>((done) => (finish = done)));
    await new Promise((done) => setTimeout(done, 5));
    await cache.clear();
    finish(null);
    expect(await late).toBeNull();
    expect(await cache.size()).toBe(0);
  });

  it('ignores a stored value it does not understand', async () => {
    const { cache } = setup(3, { a: 1 });
    expect(await cache.size()).toBe(0);
    expect(await cache.resolve('a', async () => null)).toBeNull();
  });
});

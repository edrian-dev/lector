// The cache runs in the service worker; Node's crypto.subtle stands in for it.
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cacheKey, createChoiceCache, translationKey, type CacheEntry } from '../../src/core/model/cache';

const input = { palabra: 'bar', oracion: 'The bar hums.', candidatos: ['barra', 'banco de arena'] };

function setup(limit = 3) {
  let stored: unknown;
  const cache = createChoiceCache({
    read: async () => structuredClone(stored),
    write: async (entries) => {
      stored = structuredClone(entries);
    },
    limit,
  });
  return { cache, stored: () => (stored ?? []) as CacheEntry[] };
}

describe('cacheKey', () => {
  it('is a SHA-256 in hex, with no text of the book in it', async () => {
    const key = await cacheKey(input);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(await cacheKey({ ...input })).toBe(key);
  });

  it('changes with the word, the sentence or any candidate', async () => {
    const keys = await Promise.all(
      [
        input,
        { ...input, palabra: 'hums' },
        { ...input, oracion: 'The bar hummed.' },
        { ...input, candidatos: ['barra'] },
        // Joined texts must not collide.
        { ...input, candidatos: ['barrabanco de arena'] },
      ].map(cacheKey),
    );
    expect(new Set(keys).size).toBe(5);
  });
});

describe('translationKey', () => {
  const word = { palabra: 'bar', oracion: 'The bar hums.' };

  it('is a hash that changes with the word or the sentence', async () => {
    const keys = await Promise.all(
      [word, { ...word, palabra: 'hums' }, { ...word, oracion: 'The bar hummed.' }].map(translationKey),
    );
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(keys).size).toBe(3);
    expect(await translationKey({ ...word })).toBe(keys[0]);
  });

  it('can never be the key of a choice between senses', async () => {
    const choices = [
      cacheKey({ ...word, candidatos: [] }),
      cacheKey({ palabra: 'translation', oracion: word.palabra, candidatos: [word.oracion] }),
    ];
    expect(await Promise.all(choices)).not.toContain(await translationKey(word));
  });
});

describe('createChoiceCache', () => {
  it('computes once, then answers from storage, also "no suggestion"', async () => {
    const { cache, stored } = setup();
    let calls = 0;
    const compute = async () => {
      calls += 1;
      return -1;
    };
    expect(await cache.resolve('k', compute)).toBe(-1);
    expect(await cache.resolve('k', compute)).toBe(-1);
    expect(calls).toBe(1);
    expect(stored()).toEqual([['k', -1]]);
  });

  it('keeps one request in flight per key, and says who is waiting', async () => {
    const { cache } = setup();
    let calls = 0;
    let finish!: (value: number) => void;
    const compute = () => {
      calls += 1;
      return new Promise<number>((done) => (finish = done));
    };
    let waiting = 0;
    const pending = () => (waiting += 1);
    const both = [cache.resolve('k', compute, pending), cache.resolve('k', compute, pending)];
    await new Promise((done) => setTimeout(done, 5));
    finish(1);
    expect(await Promise.all(both)).toEqual([1, 1]);
    expect([calls, waiting]).toEqual([1, 2]);
    await cache.resolve('k', compute, pending);
    expect(waiting).toBe(2);
  });

  it('does not remember errors', async () => {
    const { cache, stored } = setup();
    await expect(cache.resolve('k', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(stored()).toEqual([]);
    expect(await cache.resolve('k', async () => 0)).toBe(0);
  });

  it('drops the oldest beyond the limit, losing none to concurrent writes', async () => {
    const { cache, stored } = setup(3);
    await Promise.all(['a', 'b', 'c', 'd'].map((key, at) => cache.resolve(key, async () => at)));
    expect(stored()).toHaveLength(3);
    await cache.resolve('e', async () => 4);
    expect(stored().map(([key]) => key)).not.toContain('a');
    expect(await cache.size()).toBe(3);
  });

  it('empties, and does not take back an answer that was on its way', async () => {
    const { cache } = setup();
    await cache.resolve('a', async () => 0);
    let finish!: (value: number) => void;
    const late = cache.resolve('b', () => new Promise<number>((done) => (finish = done)));
    await new Promise((done) => setTimeout(done, 5));
    await cache.clear();
    finish(1);
    expect(await late).toBe(1);
    expect(await cache.size()).toBe(0);
  });

  it('keeps translations, also "no translation", beside the stored choices of before', async () => {
    let stored: unknown = [['old', 1]];
    const cache = createChoiceCache({
      read: async () => structuredClone(stored),
      write: async (entries) => {
        stored = structuredClone(entries);
      },
    });
    let calls = 0;
    const none = async () => {
      calls += 1;
      return '';
    };
    expect(await cache.resolve('old', async () => 0)).toBe(1);
    expect(await cache.resolve('t', async () => 'destello')).toBe('destello');
    expect(await cache.resolve('n', none)).toBe('');
    expect(await cache.resolve('n', none)).toBe('');
    expect(calls).toBe(1);
    expect(stored).toEqual([
      ['old', 1],
      ['t', 'destello'],
      ['n', ''],
    ]);
    expect(await cache.size()).toBe(3);
  });

  it('ignores a stored value it does not understand', async () => {
    const cache = createChoiceCache({ read: async () => ({ a: 1 }), write: async () => {} });
    expect(await cache.size()).toBe(0);
    expect(await cache.resolve('a', async () => 0)).toBe(0);
  });
});

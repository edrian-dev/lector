import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildShards,
  createShardDictionary,
  parseDictionarySource,
  shardKey,
} from '../../src/core/dictionary';

const attribution = { nombre: 'Test', licencia: 'none', url: '', texto: 'Test data' };
const source = {
  atribucion: attribution,
  palabras: {
    Decide: [{ categoria: 'verbo', acepciones: ['decidir'] }],
    'carry out': [{ acepciones: ['llevar a cabo'] }],
    car: [{ acepciones: ['coche'] }],
  },
};

describe('shardKey', () => {
  it.each([
    ['decide', 'de'],
    ['Carry out', 'ca'],
    ['a', 'a_'],
    ['a few', 'a_'],
    ['3d', '_d'],
    ["'tis", '_t'],
    ['x-ray', 'x_'],
    ['éclair', '_c'],
    ['', '__'],
  ])('%j -> %s', (headword, key) => {
    expect(shardKey(headword)).toBe(key);
  });
});

describe('buildShards', () => {
  it('groups lowercased headwords by the first word', () => {
    const shards = buildShards(source);
    expect([...shards.keys()].sort()).toEqual(['ca', 'de']);
    expect(Object.keys(shards.get('ca')!).sort()).toEqual(['car', 'carry out']);
    expect(shards.get('de')!['decide']).toEqual({ entradas: source.palabras.Decide });
  });
});

describe('parseDictionarySource', () => {
  it('rejects malformed input with a clear message', () => {
    expect(() => parseDictionarySource({ palabras: {} })).toThrow(/atribucion/);
    expect(() =>
      parseDictionarySource({ atribucion: attribution, palabras: { x: [{ acepciones: [] }] } }),
    ).toThrow(/x/);
  });

  it('accepts the development dictionary', () => {
    const data = JSON.parse(
      readFileSync(path.resolve(process.cwd(), 'data/dictionary-dev.json'), 'utf8'),
    );
    const words = Object.keys(parseDictionarySource(data).palabras);
    expect(words.length).toBeGreaterThanOrEqual(55);
    expect(words).toEqual(expect.arrayContaining(['decide', 'system', 'carry out', 'set up']));
    expect(words).not.toContain('zyglow');
  });
});

describe('createShardDictionary', () => {
  const shards = buildShards(source);
  const loader = () => vi.fn(async (key: string) => shards.get(key) ?? null);

  it('loads only the shard it needs, once', async () => {
    const load = loader();
    const dictionary = createShardDictionary(load);
    expect(await dictionary.lookup('Decide')).toEqual(source.palabras.Decide);
    expect(await dictionary.lookup('decide')).toEqual(source.palabras.Decide);
    expect(load.mock.calls).toEqual([['de']]);
  });

  it('treats a missing shard or word as no entries', async () => {
    const dictionary = createShardDictionary(loader());
    expect(await dictionary.lookup('zyglow')).toBeNull();
    expect(await dictionary.lookup('cart')).toBeNull();
    expect(await dictionary.lookup('constructor')).toBeNull();
  });

  it('keeps a bounded cache and retries after a failure', async () => {
    const load = loader();
    const dictionary = createShardDictionary(load, 1);
    await dictionary.lookup('car');
    await dictionary.lookup('decide');
    await dictionary.lookup('car');
    expect(load).toHaveBeenCalledTimes(3);

    load.mockRejectedValueOnce(new Error('boom'));
    await expect(dictionary.lookup('decide')).rejects.toThrow('boom');
    expect(await dictionary.lookup('decide')).toEqual(source.palabras.Decide);
  });
});

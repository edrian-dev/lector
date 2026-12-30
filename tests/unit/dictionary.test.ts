import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildShards,
  createShardDictionary,
  parseDictionarySource,
  shardKey,
  type DictionarySource,
} from '../../src/core/dictionary';

const attribution = {
  id: 'dev' as const,
  nombre: 'Test',
  licencia: 'none',
  licenciaUrl: '',
  url: '',
  texto: 'Test data',
};
const entry = (texto: string) => ({ entradas: [{ fuente: 'dev' as const, acepciones: [{ texto }] }] });
const source: DictionarySource = {
  fuentes: [attribution],
  palabras: {
    decide: entry('decidir'),
    decides: { formaDe: ['decide'] },
    'carry out': entry('llevar a cabo'),
    car: entry('coche'),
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

  it('takes one more letter for every split prefix', () => {
    const split = new Set(['co', 'con', 'a_']);
    expect(shardKey('cold', split)).toBe('col');
    expect(shardKey('contain', split)).toBe('cont');
    expect(shardKey('co', split)).toBe('co_');
    expect(shardKey('a few', split)).toBe('a__');
    expect(shardKey('decide', split)).toBe('de');
  });
});

describe('buildShards', () => {
  it('groups headwords by the first word', () => {
    const { shards, split } = buildShards(source);
    expect([...shards.keys()].sort()).toEqual(['ca', 'de']);
    expect(split).toEqual([]);
    expect(Object.keys(shards.get('ca')!).sort()).toEqual(['car', 'carry out']);
    expect(shards.get('de')!['decides']).toEqual({ formaDe: ['decide'] });
  });

  it('splits a prefix whose shard is larger than the limit', () => {
    const { shards, split } = buildShards(source, 90);
    expect(split).toContain('ca');
    expect(shards.has('ca')).toBe(false);
    for (const [key, shard] of shards) {
      for (const word of Object.keys(shard)) expect(shardKey(word, new Set(split))).toBe(key);
    }
  });
});

describe('parseDictionarySource', () => {
  it('rejects malformed input with a clear message', () => {
    expect(() => parseDictionarySource({ palabras: {} })).toThrow(/fuentes/);
    const bad = (value: object) => () =>
      parseDictionarySource({ fuentes: [attribution], palabras: { x: value } });
    expect(bad({ entradas: [{ fuente: 'dev', acepciones: [] }] })).toThrow(/x/);
    expect(bad({ entradas: [{ fuente: 'eswikt', acepciones: [{ texto: 'a' }] }] })).toThrow(/x/);
    expect(bad({})).toThrow(/x/);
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
  const { shards } = buildShards(source);
  const loader = () => vi.fn(async (key: string) => shards.get(key) ?? null);

  it('loads only the shard it needs, once', async () => {
    const load = loader();
    const dictionary = createShardDictionary(load);
    expect(await dictionary.lookup('Decide')).toEqual(source.palabras['decide']!.entradas);
    expect(await dictionary.lemmas('Decides')).toEqual(['decide']);
    expect(await dictionary.lookup('decides')).toBeNull();
    expect(load.mock.calls).toEqual([['de']]);
  });

  it('uses the list of split prefixes to choose the shard', async () => {
    const built = buildShards(source, 90);
    const load = vi.fn(async (key: string) => built.shards.get(key) ?? null);
    const dictionary = createShardDictionary(load, { split: async () => built.split });
    expect(await dictionary.lookup('car')).toEqual(source.palabras['car']!.entradas);
    expect(built.split).toContain('ca');
    expect(load.mock.calls).toEqual([[shardKey('car', new Set(built.split))]]);
  });

  it('treats a missing shard or word as no entries', async () => {
    const dictionary = createShardDictionary(loader());
    expect(await dictionary.lookup('zyglow')).toBeNull();
    expect(await dictionary.lookup('cart')).toBeNull();
    expect(await dictionary.lookup('constructor')).toBeNull();
    expect(await dictionary.lemmas('constructor')).toEqual([]);
  });

  it('evicts the least recently used shard', async () => {
    const load = loader();
    const dictionary = createShardDictionary(load, { cacheSize: 2 });
    for (const word of ['car', 'decide', 'car', 'zyglow', 'car', 'decide']) {
      await dictionary.lookup(word);
    }
    // "car" stayed because it was used again; "decide" was evicted by "zyglow".
    expect(load.mock.calls).toEqual([['ca'], ['de'], ['zy'], ['de']]);
  });

  it('does not remember a failed read', async () => {
    const load = loader();
    const dictionary = createShardDictionary(load);
    load.mockRejectedValueOnce(new Error('boom'));
    await expect(dictionary.lookup('decide')).rejects.toThrow('boom');
    expect(await dictionary.lookup('decide')).toEqual(source.palabras['decide']!.entradas);
  });
});

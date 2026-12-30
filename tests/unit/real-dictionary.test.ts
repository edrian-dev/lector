// Checks against the generated dictionary. Skipped when it has not been built
// (pnpm dict:fetch && pnpm dict:build). All sentences are invented.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildShards,
  createShardDictionary,
  parseDictionarySource,
  SHARD_LIMIT_BYTES,
  type Dictionary,
} from '../../src/core/dictionary';
import { createGlossary, glossaryKey, parseGlossary } from '../../src/core/glossary';
import { resolve } from '../../src/core/resolve';
import { tokenize } from '../../src/core/segment';

const file = path.resolve(process.cwd(), 'data/generated/dictionary.json');
const readJson = (name: string) => JSON.parse(readFileSync(path.resolve(process.cwd(), name), 'utf8'));

// The items measured in docs/comparacion-diccionarios.md.
const WORDS = `decide system layer coupling trade-off boundary deploy throughput latency scalable
overhead bottleneck leverage constraint robust straightforward tackle yield drawback whereas
nevertheless thorough cumbersome endeavor mitigate seamless upfront workaround outage rollback
stateless idempotent middleware backlog stakeholder`.split(/\s+/);
const EXPRESSIONS = [
  'carry out', 'set up', 'break down', 'roll out', 'figure out', 'rely on', 'deal with',
  'come up with', 'run into', 'take over', 'on the fly', 'rule of thumb', 'in the long run',
  'out of the box', 'by and large',
];

describe.skipIf(!existsSync(file))('the generated dictionary', () => {
  let dictionary: Dictionary;
  let glossary: ReturnType<typeof createGlossary>;

  beforeAll(() => {
    const { shards, split } = buildShards(parseDictionarySource(readJson(file)));
    for (const shard of shards.values()) {
      expect(JSON.stringify(shard).length).toBeLessThanOrEqual(SHARD_LIMIT_BYTES);
    }
    dictionary = createShardDictionary(async (key) => shards.get(key) ?? null, {
      split: async () => split,
    });
    glossary = createGlossary(parseGlossary(readJson('data/glosario.json')));
  }, 60_000);

  const lookUp = (oracion: string, palabra: string) =>
    resolve(
      { palabra, oracion, offsetInSentence: oracion.indexOf(palabra) },
      { glossary, dictionary },
    );

  it('covers the 50 items of the comparison', async () => {
    expect(WORDS.length + EXPRESSIONS.length).toBe(50);
    const lines: string[] = [];
    const missing: string[] = [];
    for (const item of [...WORDS, ...EXPRESSIONS]) {
      const expression = item.includes(' ');
      const { secciones } = await lookUp(item, expression ? tokenize(item)[0]!.word : item);
      const hits = secciones.filter((section) =>
        expression ? glossaryKey(section.termino) === glossaryKey(item) : true,
      );
      const from = hits.flatMap((section) =>
        section.origen === 'glosario'
          ? ['glosario']
          : section.entradas.map(({ fuente }) => fuente),
      );
      if (from.length === 0) missing.push(item);
      lines.push(`${item}: ${from.length ? [...new Set(from)].join(' + ') : 'NOT FOUND'}`);
    }
    console.log(`${lines.join('\n')}\nfound ${50 - missing.length}/50`);
    expect(missing).toEqual(['rely on']);
  });

  it.each([
    ['We set the whole system up.', 'set', 'set up'],
    ['Please turn the alarm off.', 'turn', 'turn off'],
    ['They wrote the address down.', 'wrote', 'write down'],
    ['She gave the old maps away.', 'gave', 'give away'],
  ])('still finds the separated verb in %j', async (sentence, word, expected) => {
    const { secciones } = await lookUp(sentence, word);
    expect(secciones.map((section) => section.termino)).toContain(expected);
  });

  it.each([
    ['We sent the invoice to the client.', 'sent'],
    ['He made a cake for the party.', 'made'],
    ['She painted the wall with a brush.', 'painted'],
    ['They found a coin in the drawer.', 'found'],
    ['I left the keys on the table.', 'left'],
  ])('does not invent a separated verb in %j', async (sentence, word) => {
    const { secciones } = await lookUp(sentence, word);
    expect(secciones.filter((section) => section.origen === 'expresion')).toEqual([]);
  });
});

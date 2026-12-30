// Dictionary formats: the build-time source, the packaged shards and the
// runtime reader. This module is also imported by the build script, so it
// must not have relative value imports.

export interface DictionaryEntry {
  categoria?: string;
  acepciones: string[];
}

export interface Attribution {
  nombre: string;
  licencia: string;
  url: string;
  texto: string;
}

/** What a converter for any real source has to produce. */
export interface DictionarySource {
  atribucion: Attribution;
  palabras: Record<string, DictionaryEntry[]>;
}

export type Shard = Record<string, { entradas: DictionaryEntry[] }>;

export interface Dictionary {
  lookup(headword: string): Promise<DictionaryEntry[] | null>;
}

export function normalizeHeadword(headword: string): string {
  return headword.toLowerCase().replaceAll('\u2019', "'").replace(/\s+/g, ' ').trim();
}

/** First two letters of the first word, with "_" for anything that is not a-z. */
export function shardKey(headword: string): string {
  const first = normalizeHeadword(headword).split(' ')[0]!;
  return `${first.slice(0, 2)}__`.slice(0, 2).replace(/[^a-z]/g, '_');
}

export function buildShards(source: DictionarySource): Map<string, Shard> {
  const shards = new Map<string, Shard>();
  for (const [headword, entradas] of Object.entries(source.palabras)) {
    const word = normalizeHeadword(headword);
    const key = shardKey(word);
    const shard = shards.get(key) ?? {};
    shard[word] = { entradas: [...(shard[word]?.entradas ?? []), ...entradas] };
    shards.set(key, shard);
  }
  return shards;
}

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

export function parseDictionarySource(value: unknown): DictionarySource {
  const source = (value ?? {}) as Partial<DictionarySource>;
  const attribution = source.atribucion;
  if (!attribution || !isText(attribution.nombre) || !isText(attribution.licencia)) {
    throw new Error('Dictionary: "atribucion" needs at least "nombre" and "licencia"');
  }
  if (typeof source.palabras !== 'object' || source.palabras === null) {
    throw new Error('Dictionary: "palabras" must be an object');
  }
  for (const [word, entries] of Object.entries(source.palabras)) {
    const valid =
      Array.isArray(entries) &&
      entries.length > 0 &&
      entries.every(
        (entry) =>
          Array.isArray(entry.acepciones) &&
          entry.acepciones.length > 0 &&
          entry.acepciones.every(isText),
      );
    if (!valid) throw new Error(`Dictionary: malformed entries for "${word}"`);
  }
  return source as DictionarySource;
}

/**
 * Reads shards on demand through `load`, which answers null when a shard does
 * not exist. A small least-recently-used cache avoids reading them twice.
 */
export function createShardDictionary(
  load: (key: string) => Promise<Shard | null>,
  cacheSize = 32,
): Dictionary {
  const cache = new Map<string, Promise<Shard | null>>();

  function shardFor(key: string): Promise<Shard | null> {
    let shard = cache.get(key);
    if (shard) cache.delete(key);
    else {
      shard = load(key);
      // A failed read must not be remembered.
      shard.catch(() => cache.delete(key));
    }
    cache.set(key, shard);
    if (cache.size > cacheSize) cache.delete(cache.keys().next().value!);
    return shard;
  }

  return {
    async lookup(headword) {
      const word = normalizeHeadword(headword);
      const shard = await shardFor(shardKey(word));
      return shard && Object.hasOwn(shard, word) ? shard[word]!.entradas : null;
    },
  };
}

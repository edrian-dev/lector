// Dictionary formats: the build-time source, the packaged shards and the
// runtime reader. This module is also imported by the build script, so it
// must not have relative value imports.

/** Where an entry comes from: es.wiktionary, WikDict or the development data. */
export type SourceId = 'eswikt' | 'wikdict' | 'dev';

export interface Sense {
  /** Spanish text: a definition or a list of equivalents. */
  texto: string;
  /** English gloss that tells which sense is meant. */
  glosa?: string;
}

export interface DictionaryEntry {
  fuente: SourceId;
  categoria?: string;
  /** Original casing of the headword, when it is not all lowercase. */
  lema?: string;
  acepciones: Sense[];
}

export interface Attribution {
  id: SourceId;
  nombre: string;
  licencia: string;
  licenciaUrl: string;
  url: string;
  texto: string;
}

export interface HeadwordData {
  entradas?: DictionaryEntry[];
  /** Lemmas of an inflected form that has no entry of its own. */
  formaDe?: string[];
}

/** What the converter of any source has to produce. */
export interface DictionarySource {
  fuentes: Attribution[];
  palabras: Record<string, HeadwordData>;
}

export type Shard = Record<string, HeadwordData>;

export interface Dictionary {
  lookup(headword: string): Promise<DictionaryEntry[] | null>;
  lemmas(headword: string): Promise<string[]>;
}

/** Shards above this size are split by one more letter. */
export const SHARD_LIMIT_BYTES = 400_000;
const MAX_KEY_LENGTH = 5;

export function normalizeHeadword(headword: string): string {
  return headword.toLowerCase().replaceAll('\u2019', "'").replace(/\s+/g, ' ').trim();
}

/**
 * First two letters of the first word, with "_" for anything that is not a-z.
 * Each prefix listed in `split` is too big for one file and takes one letter more.
 */
export function shardKey(headword: string, split: ReadonlySet<string> = new Set()): string {
  const first = normalizeHeadword(headword).split(' ')[0]!;
  const prefix = (length: number) =>
    `${first.slice(0, length)}${'_'.repeat(length)}`.slice(0, length).replace(/[^a-z]/g, '_');
  let length = 2;
  while (length < MAX_KEY_LENGTH && split.has(prefix(length))) length += 1;
  return prefix(length);
}

export function buildShards(
  source: DictionarySource,
  limit = SHARD_LIMIT_BYTES,
): { shards: Map<string, Shard>; split: string[] } {
  const encoder = new TextEncoder();
  const words = Object.entries(source.palabras).map(([headword, data]) => ({
    word: headword,
    data,
    // Quotes, colon and comma included.
    bytes: encoder.encode(`${JSON.stringify(headword)}:${JSON.stringify(data)},`).length,
  }));

  const split = new Set<string>();
  for (;;) {
    const sizes = new Map<string, number>();
    for (const { word, bytes } of words) {
      const key = shardKey(word, split);
      sizes.set(key, (sizes.get(key) ?? 1) + bytes);
    }
    const heavy = [...sizes].filter(([key, size]) => size > limit && key.length < MAX_KEY_LENGTH);
    if (heavy.length === 0) break;
    for (const [key] of heavy) split.add(key);
  }

  const shards = new Map<string, Shard>();
  for (const { word, data } of words) {
    const key = shardKey(word, split);
    const shard = shards.get(key) ?? {};
    shard[word] = data;
    shards.set(key, shard);
  }
  return { shards, split: [...split].sort() };
}

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isFilledList = <T>(value: unknown, valid: (item: T) => boolean): boolean =>
  Array.isArray(value) && value.length > 0 && value.every(valid);

export function parseDictionarySource(value: unknown): DictionarySource {
  const source = (value ?? {}) as Partial<DictionarySource>;
  const sources = source.fuentes;
  if (
    !isFilledList<Attribution>(sources, (item) =>
      [item.id, item.nombre, item.licencia, item.texto].every(isText),
    )
  ) {
    throw new Error('Dictionary: "fuentes" needs "id", "nombre", "licencia" and "texto"');
  }
  if (typeof source.palabras !== 'object' || source.palabras === null) {
    throw new Error('Dictionary: "palabras" must be an object');
  }
  const ids = new Set(sources!.map((item) => item.id));
  for (const [word, data] of Object.entries(source.palabras)) {
    const valid = data.entradas
      ? isFilledList<DictionaryEntry>(
          data.entradas,
          (entry) =>
            ids.has(entry.fuente) &&
            isFilledList<Sense>(entry.acepciones, (sense) => isText(sense.texto)),
        )
      : isFilledList<string>(data.formaDe, isText);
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
  options: { split?: () => Promise<readonly string[]>; cacheSize?: number } = {},
): Dictionary {
  const { split = async () => [], cacheSize = 32 } = options;
  const cache = new Map<string, Promise<Shard | null>>();
  let prefixes: Promise<ReadonlySet<string>> | undefined;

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

  async function find(headword: string): Promise<HeadwordData | null> {
    const word = normalizeHeadword(headword);
    if (!prefixes) {
      prefixes = split().then((list) => new Set(list));
      prefixes.catch(() => (prefixes = undefined));
    }
    const shard = await shardFor(shardKey(word, await prefixes));
    return shard && Object.hasOwn(shard, word) ? shard[word]! : null;
  }

  return {
    lookup: async (headword) => (await find(headword))?.entradas ?? null,
    lemmas: async (headword) => (await find(headword))?.formaDe ?? [],
  };
}

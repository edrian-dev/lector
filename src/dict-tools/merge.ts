// Puts the items of every source under lowercased headwords, deterministically.
import { normalizeHeadword, type HeadwordData, type SourceId } from '../core/dictionary.ts';
import type { Item } from './item.ts';

const SOURCE_ORDER: SourceId[] = ['eswikt', 'wikdict', 'dev'];

const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Within a headword: es.wiktionary first, then lowercase spellings before
 * capitalized ones, then the order in which the items came.
 */
export function mergeItems(
  items: Iterable<Item>,
  forms: Iterable<[string, string]>,
): Record<string, HeadwordData> {
  const grouped = new Map<string, Item[]>();
  for (const item of items) {
    const key = normalizeHeadword(item.headword);
    if (!key || item.acepciones.length === 0) continue;
    const group = grouped.get(key);
    if (group) group.push(item);
    else grouped.set(key, [item]);
  }

  const lemmas = new Map<string, Set<string>>();
  for (const [form, lemma] of forms) {
    const key = normalizeHeadword(form);
    const base = normalizeHeadword(lemma);
    if (!key || key === base || grouped.has(key) || !grouped.has(base)) continue;
    lemmas.set(key, (lemmas.get(key) ?? new Set()).add(base));
  }

  const words = new Map<string, HeadwordData>();
  for (const [key, group] of grouped) {
    const cased = (item: Item) => Number(normalizeHeadword(item.headword) !== item.headword);
    group.sort(
      (a, b) =>
        SOURCE_ORDER.indexOf(a.fuente) - SOURCE_ORDER.indexOf(b.fuente) || cased(a) - cased(b),
    );
    words.set(key, {
      entradas: group.map(({ headword, fuente, categoria, acepciones }) => ({
        fuente,
        ...(categoria ? { categoria } : {}),
        ...(cased({ headword } as Item) ? { lema: headword } : {}),
        acepciones,
      })),
    });
  }
  for (const [key, bases] of lemmas) words.set(key, { formaDe: [...bases].sort(byCode) });

  return Object.fromEntries([...words].sort(([a], [b]) => byCode(a, b)));
}

export interface Stats {
  headwords: number;
  multiword: number;
  forms: number;
  bySource: Partial<Record<SourceId, number>>;
}

export function computeStats(words: Record<string, HeadwordData>): Stats {
  const stats: Stats = { headwords: 0, multiword: 0, forms: 0, bySource: {} };
  for (const [key, { entradas }] of Object.entries(words)) {
    if (!entradas) {
      stats.forms += 1;
      continue;
    }
    stats.headwords += 1;
    if (key.includes(' ')) stats.multiword += 1;
    for (const source of new Set(entradas.map(({ fuente }) => fuente))) {
      stats.bySource[source] = (stats.bySource[source] ?? 0) + 1;
    }
  }
  return stats;
}

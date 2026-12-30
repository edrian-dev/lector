// WikDict: one row of the "translation" table is one sense of a lexical entry.
import type { Item } from './item.ts';
import { cap, cleanText, MAX_GLOSS, MAX_TEXT } from './text.ts';

export interface WikdictRow {
  /** Such as "eng/layer__Noun__1"; rows without one are low-score guesses. */
  lexentry: string | null;
  sense: string | null;
  written_rep: string | null;
  trans_list: string | null;
  importance: number | null;
}

const CATEGORIES: Record<string, string> = {
  Noun: 'sustantivo',
  Verb: 'verbo',
  Adjective: 'adjetivo',
  Adverb: 'adverbio',
  Proper_noun: 'nombre propio',
  Phrase: 'expresión',
  Prepositional_phrase: 'locución preposicional',
  Interjection: 'interjección',
  Preposition: 'preposición',
  Pronoun: 'pronombre',
  Conjunction: 'conjunción',
  Determiner: 'determinante',
  Numeral: 'numeral',
  Proverb: 'refrán',
  Prefix: 'prefijo',
  Suffix: 'sufijo',
};

interface Group {
  headword: string;
  categoria: string | undefined;
  importance: number;
  /** English gloss to Spanish equivalents, both in source order. */
  senses: Map<string, Set<string>>;
}

/**
 * Rows must come in source order. Items are ordered by the importance the
 * source gives to each lexical entry; ties keep the source order.
 */
export function wikdictItems(rows: Iterable<WikdictRow>): Item[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const headword = cleanText(row.written_rep ?? '');
    const equivalents = (row.trans_list ?? '').split(' | ').map(cleanText).filter(Boolean);
    if (!row.lexentry || !headword || equivalents.length === 0) continue;

    const id = `${headword}\n${row.lexentry}`;
    let group = groups.get(id);
    if (!group) {
      const pos = /__([A-Za-z_]+?)__\d+$/.exec(row.lexentry)?.[1];
      group = {
        headword,
        categoria: pos ? CATEGORIES[pos] : undefined,
        importance: row.importance ?? 0,
        senses: new Map(),
      };
      groups.set(id, group);
    }
    const gloss = cap(cleanText(row.sense ?? ''), MAX_GLOSS);
    const sense = group.senses.get(gloss) ?? new Set<string>();
    for (const equivalent of equivalents) sense.add(equivalent);
    group.senses.set(gloss, sense);
  }

  return [...groups.values()]
    .sort((a, b) => b.importance - a.importance)
    .map(({ headword, categoria, senses }) => ({
      headword,
      fuente: 'wikdict',
      ...(categoria ? { categoria } : {}),
      acepciones: [...senses].map(([glosa, equivalents]) => ({
        texto: cap([...equivalents].join(', '), MAX_TEXT),
        ...(glosa ? { glosa } : {}),
      })),
    }));
}

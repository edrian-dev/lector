// es.wiktionary as extracted by Wiktextract: one JSON object per line, one per
// headword and part of speech.
import type { Item } from './item.ts';
import { cap, cleanText, MAX_TEXT } from './text.ts';

interface RawSense {
  glosses?: string[];
  form_of?: { word?: string }[];
}

interface RawEntry {
  word?: string;
  lang_code?: string;
  pos?: string;
  pos_title?: string;
  senses?: RawSense[];
}

export interface EswiktLine {
  items: Item[];
  /** Pairs of inflected form and lemma. */
  forms: [string, string][];
}

// Many inflected forms are only described in words, without a "form_of" field.
const INFLECTION =
  /^(forma (del|de) |plural |pasado |pret[eé]rito |participio |gerundio |tercera persona |comparativo |superlativo )/i;
const AFTER_VERB = /verbo \(to\) ([a-z][a-z'-]*)/i;
const AFTER_DE = /\bde (?:\(to\) )?([a-z][a-z'-]*)(?: \([^)]*\))?\.?$/;

/** The lemma of a sense that only says it is a form of another word. */
function lemmaOf(sense: RawSense, gloss: string): string | undefined {
  const tagged = sense.form_of?.[0]?.word;
  if (tagged) return tagged;
  if (!INFLECTION.test(gloss)) return undefined;
  return (AFTER_VERB.exec(gloss) ?? AFTER_DE.exec(gloss))?.[1];
}

/** "Forma verbal" and the like say nothing about a sense that is not a form. */
function category(entry: RawEntry): string | undefined {
  const title = cleanText(entry.pos_title ?? '').toLowerCase();
  const form = /^forma (verbal|sustantiva|adjetiva|adverbial)/.exec(title)?.[1];
  if (!form) return title || undefined;
  return { verbal: 'verbo', sustantiva: 'sustantivo', adjetiva: 'adjetivo', adverbial: 'adverbio' }[
    form
  ];
}

export function parseEswiktLine(line: string): EswiktLine {
  const result: EswiktLine = { items: [], forms: [] };
  let entry: RawEntry;
  try {
    entry = JSON.parse(line) as RawEntry;
  } catch {
    return result;
  }
  const headword = cleanText(entry.word ?? '');
  if (entry.lang_code !== 'en' || !headword) return result;

  const senses = new Set<string>();
  for (const sense of entry.senses ?? []) {
    // Nested glosses go from general to specific; the last one is the sense.
    const gloss = cleanText(sense.glosses?.at(-1) ?? '');
    const lemma = lemmaOf(sense, gloss);
    if (lemma) result.forms.push([headword, cleanText(lemma)]);
    else if (/\p{L}/u.test(gloss)) senses.add(cap(gloss, MAX_TEXT));
  }
  if (senses.size > 0) {
    const categoria = category(entry);
    result.items.push({
      headword,
      fuente: 'eswikt',
      ...(categoria ? { categoria } : {}),
      acepciones: [...senses].map((texto) => ({ texto })),
    });
  }
  return result;
}

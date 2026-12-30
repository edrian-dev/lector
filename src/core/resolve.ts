// What to show for a clicked word: glossary first, then dictionary
// expressions, then the word itself. Exact matches only; nothing is guessed.
import type { Dictionary, DictionaryEntry } from './dictionary';
import type { Glossary, GlossaryEntry } from './glossary';
import { baseForms } from './lemma';
import { phraseCandidates } from './phrases';
import { tokenize } from './segment';

const MAX_EXPRESSIONS = 3;
// "verbo", "verbo transitivo", "locución verbal"... but not "adverbio".
const VERB_CATEGORY = /^(locución )?verb(o|al)\b/;

export interface Query {
  palabra: string;
  oracion: string;
  offsetInSentence: number;
}

export interface GlossarySection {
  origen: 'glosario';
  termino: string;
  explicacion: string;
  ejemplo: string;
  revisado: boolean;
}

export interface DictionarySection {
  origen: 'expresion' | 'diccionario';
  termino: string;
  /** Present when the entry is not the word exactly as clicked. */
  formaBase?: string;
  entradas: DictionaryEntry[];
}

export type Section = GlossarySection | DictionarySection;

export interface Resolution {
  consulta: string;
  oracion: string;
  secciones: Section[];
}

export interface Sources {
  glossary: Glossary;
  dictionary: Dictionary;
}

export async function resolve(query: Query, { glossary, dictionary }: Sources): Promise<Resolution> {
  const { palabra, oracion, offsetInSentence } = query;
  const tokens = tokenize(oracion);
  const index = tokens.findIndex(
    (token) => token.start <= offsetInSentence && offsetInSentence < token.end,
  );
  const phrases = index < 0 ? [] : phraseCandidates(oracion, tokens, index);
  const forms = baseForms(palabra);

  const terms = new Set<GlossaryEntry>();
  for (const candidate of [...phrases.map(({ text }) => text), ...forms]) {
    const entry = glossary.find(candidate);
    if (entry) terms.add(entry);
  }
  const secciones: Section[] = [...terms].map(({ termino, explicacion, ejemplo, revisado }) => ({
    origen: 'glosario',
    termino,
    explicacion,
    ejemplo,
    revisado,
  }));

  const found = await Promise.all(phrases.map(({ text }) => dictionary.lookup(text)));
  let expressions = 0;
  for (const [position, entradas] of found.entries()) {
    const { text, gapped } = phrases[position]!;
    if (!entradas || expressions === MAX_EXPRESSIONS) continue;
    if (gapped && !entradas.some(({ categoria }) => VERB_CATEGORY.test(categoria ?? ''))) continue;
    expressions += 1;
    secciones.push({ origen: 'expresion', termino: text, entradas });
  }

  // The word as clicked, then the lemma the dictionary declares, then guesses.
  const [exact = '', ...guesses] = forms;
  const declared = exact ? await dictionary.lemmas(exact) : [];
  for (const form of new Set([exact, ...declared, ...guesses])) {
    const entradas = await dictionary.lookup(form);
    if (!entradas) continue;
    const base = form === exact ? {} : { formaBase: form };
    secciones.push({ origen: 'diccionario', termino: form, ...base, entradas });
    break;
  }

  return { consulta: palabra, oracion, secciones };
}

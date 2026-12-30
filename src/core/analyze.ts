// What can be recognised inside a selected phrase, and for a term typed by
// hand. Exact matches only, like `resolve`; nothing is translated.
import { glossaryKey } from './glossary';
import { phraseCandidates, variants } from './phrases';
import {
  glossarySection,
  isVerbEntry,
  lookupWord,
  resolve,
  type Resolution,
  type Section,
  type Sources,
} from './resolve';
import { tokenize, type WordMatch } from './segment';

/** Words hidden until asked for: they say little inside a phrase. */
const STOP_WORDS = new Set(
  `a an the of in on at to for from with by as into onto over under about and or but nor so
  if than then that this these those is are was were be been being am it its he she they we you i
  his her their our your my me him them us not no do does did has have had will would can could
  should may might must there here out up off down`.split(/\s+/),
);

export interface PhraseWord {
  palabra: string;
  /** An article, preposition or the like. */
  comun: boolean;
  secciones: Section[];
}

export interface PhraseAnalysis {
  frase: string;
  expresiones: Section[];
  palabras: PhraseWord[];
}

/** The glossary and dictionary entries for one spelling of several words. */
async function expression(text: string, gapped: boolean, { glossary, dictionary }: Sources): Promise<Section[]> {
  const sections: Section[] = [];
  const term = glossary.find(text);
  if (term) sections.push(glossarySection(term));
  const entradas = await dictionary.lookup(text);
  if (entradas && (!gapped || entradas.some(isVerbEntry))) {
    sections.push({ origen: 'expresion', termino: text, entradas });
  }
  return sections;
}

export async function analyzePhrase(frase: string, sources: Sources): Promise<PhraseAnalysis> {
  const tokens = tokenize(frase);
  const candidates = new Map<string, { gapped: boolean; position: number }>();
  const add = (text: string, gapped: boolean, position: number) => {
    if (!candidates.has(text)) candidates.set(text, { gapped, position });
  };
  // Glossary terms longer than the candidate window.
  if (tokens.length > 1) add(glossaryKey(frase), false, 0);
  tokens.forEach((_, index) => {
    for (const { text, gapped } of phraseCandidates(frase, tokens, index)) add(text, gapped, index);
  });

  const found: { section: Section; words: number; position: number }[] = [];
  for (const [text, { gapped, position }] of candidates) {
    for (const section of await expression(text, gapped, sources)) {
      found.push({ section, words: section.termino.split(/[\s-]+/).length, position });
    }
  }
  found.sort(
    (a, b) =>
      b.words - a.words || b.section.termino.length - a.section.termino.length || a.position - b.position,
  );
  const listed = new Set<string>();
  const expresiones = found
    .map(({ section }) => section)
    .filter((section) => {
      const key = `${section.origen}:${glossaryKey(section.termino)}`;
      return !listed.has(key) && listed.add(key);
    });

  return { frase, expresiones, palabras: await words(tokens, sources) };
}

async function words(tokens: readonly WordMatch[], { glossary, dictionary }: Sources): Promise<PhraseWord[]> {
  const seen = new Set<string>();
  const result: PhraseWord[] = [];
  for (const { word } of tokens) {
    const key = word.toLowerCase().replaceAll('\u2019', "'");
    if (seen.has(key)) continue;
    seen.add(key);
    const secciones: Section[] = [];
    const term = glossary.find(key);
    if (term) secciones.push(glossarySection(term));
    const entry = await lookupWord(word, dictionary);
    if (entry) secciones.push(entry);
    result.push({ palabra: word, comun: STOP_WORDS.has(key), secciones });
  }
  return result;
}

/** The same order as a click: glossary, then expression, then word. */
export async function searchTerm(texto: string, sources: Sources): Promise<Resolution> {
  const consulta = texto.replace(/\s+/g, ' ').trim();
  const tokens = tokenize(consulta);
  if (tokens.length < 2) {
    return resolve({ palabra: tokens[0]?.word ?? consulta, oracion: consulta, offsetInSentence: 0 }, sources);
  }
  const spellings = variants(tokens.map(({ word }) => word.toLowerCase().replaceAll('\u2019', "'")));
  const secciones: Section[] = [];
  const origins = new Set<string>();
  for (const spelling of spellings) {
    for (const section of await expression(spelling, false, sources)) {
      if (!origins.has(section.origen)) secciones.push(section);
      origins.add(section.origen);
    }
  }
  secciones.sort((a, b) => Number(b.origen === 'glosario') - Number(a.origen === 'glosario'));
  return { consulta, oracion: consulta, secciones };
}

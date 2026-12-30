// Multiword expressions that include the clicked word. Candidates are only
// guesses: the caller keeps those that exist in the glossary or dictionary.
import { baseForms } from './lemma';
import type { WordMatch } from './segment';

const MAX_TOKENS = 5;
const MAX_GAP = 3;

// Only these adverbial particles may sit apart from their verb. Prepositions
// such as "to", "for" or "on" matched too many unrelated words.
const SEPARABLE_PARTICLES = new Set(
  'up out off down over away back apart along around through'.split(' '),
);

export interface PhraseCandidate {
  text: string;
  /** The words are apart: only a verb can be split like this. */
  gapped: boolean;
}

// Words that cannot head a separable verb.
const NOT_A_VERB = new Set(
  `a an the this that these those my your his her its our their i you he she it we they me him us
  them of and or but not no to in on at by for with from as`.split(/\s+/),
);

/** The words joined by a space, then with one word at a time in a base form. */
export function variants(words: string[]): string[] {
  const result = [words.join(' ')];
  words.forEach((word, position) => {
    for (const form of baseForms(word).slice(1)) {
      result.push(words.map((other, at) => (at === position ? form : other)).join(' '));
    }
  });
  return result;
}

/** Candidate headwords: side by side ones first, longest first. */
export function phraseCandidates(
  sentence: string,
  tokens: readonly WordMatch[],
  index: number,
): PhraseCandidate[] {
  if (!tokens[index]) return [];
  const words = tokens.map((token) => token.word.toLowerCase().replaceAll('\u2019', "'"));
  // Only blank space joins two tokens: expressions never cross punctuation.
  const joined = (from: number, to: number): boolean => {
    for (let at = from; at < to; at += 1) {
      if (!/^\s+$/.test(sentence.slice(tokens[at]!.end, tokens[at + 1]!.start))) return false;
    }
    return true;
  };

  const found: string[] = [];
  for (let size = MAX_TOKENS; size >= 2; size -= 1) {
    for (let start = index - size + 1; start <= index; start += 1) {
      const end = start + size - 1;
      if (start < 0 || end >= tokens.length || !joined(start, end)) continue;
      found.push(...variants(words.slice(start, end + 1)));
    }
  }

  // Separable verbs: "set the system up".
  const apart: string[] = [];
  for (let verb = 0; verb < tokens.length; verb += 1) {
    for (let particle = verb + 2; particle <= verb + MAX_GAP + 1; particle += 1) {
      if (verb !== index && particle !== index) continue;
      if (particle >= tokens.length || !SEPARABLE_PARTICLES.has(words[particle]!)) continue;
      if (NOT_A_VERB.has(words[verb]!) || !joined(verb, particle)) continue;
      for (const form of baseForms(words[verb]!)) apart.push(`${form} ${words[particle]}`);
    }
  }

  const together = new Set(found);
  return [
    ...[...together].map((text) => ({ text, gapped: false })),
    ...[...new Set(apart)]
      .filter((text) => !together.has(text))
      .map((text) => ({ text, gapped: true })),
  ];
}

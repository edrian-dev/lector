// Which part of a sentence a chosen term covers: "carry out" saved from a
// click on "out" marks "carried out".
import { baseForms } from '../lemma';
import { tokenize } from '../segment';

const MAX_GAP = 3;

/** Offsets in `sentence`; the clicked word alone when nothing longer matches. */
export function termSpan(sentence: string, offset: number, term: string): { start: number; end: number } {
  const tokens = tokenize(sentence);
  const index = tokens.findIndex(({ start, end }) => start <= offset && offset < end);
  const clicked = tokens[index];
  if (!clicked) return { start: offset, end: offset };

  const words = term.toLowerCase().replaceAll('\u2019', "'").split(/\s+/);
  const is = (at: number, word: string) => at >= 0 && at < tokens.length && baseForms(tokens[at]!.word).includes(word);
  const span = (from: number, to: number) => ({ start: tokens[from]!.start, end: tokens[to]!.end });

  if (words.length > 1) {
    for (let start = index - words.length + 1; start <= index; start += 1) {
      if (words.every((word, position) => is(start + position, word))) {
        return span(start, start + words.length - 1);
      }
    }
  }
  // A separated phrasal verb.
  if (words.length === 2) {
    for (let verb = 0; verb < tokens.length; verb += 1) {
      for (let particle = verb + 2; particle <= verb + MAX_GAP + 1; particle += 1) {
        if ((verb === index || particle === index) && is(verb, words[0]!) && is(particle, words[1]!)) {
          return span(verb, particle);
        }
      }
    }
  }
  return { start: clicked.start, end: clicked.end };
}

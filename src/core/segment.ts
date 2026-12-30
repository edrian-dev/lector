// Pure string segmentation: which word and which sentence sit at an offset.

export interface WordMatch {
  start: number;
  end: number;
  word: string;
}

export interface SentenceMatch {
  start: number;
  end: number;
  sentence: string;
}

interface Span {
  start: number;
  end: number;
}

// Hyphen-minus, hyphen and non-breaking hyphen. Dashes are deliberately absent.
const HYPHEN = /^[-\u2010\u2011]$/;

/** Word-like segments, with words joined by a single hyphen merged into one. */
function wordSpans(text: string, locale: string): Span[] {
  const spans: Span[] = [];
  for (const segment of new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)) {
    if (!segment.isWordLike) continue;
    const start = segment.index;
    const end = start + segment.segment.length;
    const previous = spans.at(-1);
    if (previous && HYPHEN.test(text.slice(previous.end, start))) previous.end = end;
    else spans.push({ start, end });
  }
  return spans;
}

/** Every word of the text, with the same hyphen merging as `wordAt`. */
export function tokenize(text: string, locale = 'en'): WordMatch[] {
  return wordSpans(text, locale).map((span) => ({ ...span, word: text.slice(span.start, span.end) }));
}

/**
 * The word at a caret position (between characters): the one covering the
 * character after the caret, else the one ending exactly at the caret.
 */
export function wordAt(text: string, offset: number, locale = 'en'): WordMatch | null {
  if (offset < 0 || offset > text.length) return null;
  const spans = wordSpans(text, locale);
  const span =
    spans.find(({ start, end }) => start <= offset && offset < end) ??
    spans.find(({ end }) => end === offset);
  return span ? { ...span, word: text.slice(span.start, span.end) } : null;
}

/** The sentence containing the offset, trimmed and with whitespace collapsed. */
export function sentenceAt(text: string, offset: number, locale = 'en'): SentenceMatch | null {
  if (offset < 0 || offset > text.length) return null;
  // Line breaks coming from the source markup would end a sentence in the
  // segmenter, so they are read as spaces. One for one: offsets do not move.
  const flat = text.replace(/[\t\n\f\r]/g, ' ');
  const segments = [...new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(flat)];
  const found =
    segments.find(({ index, segment }) => offset < index + segment.length) ?? segments.at(-1);
  if (!found) return null;
  const sentence = found.segment.trim();
  if (!sentence) return null;
  const start = found.index + found.segment.indexOf(sentence);
  return { start, end: start + sentence.length, sentence: sentence.replace(/\s+/g, ' ') };
}

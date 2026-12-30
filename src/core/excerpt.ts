// What the card quotes from the book, and which parts of a text stand out.
// Pure string work: nothing here touches the page.

export const EXCERPT_LENGTH = 140;

export interface Excerpt {
  before: string;
  word: string;
  after: string;
}

/**
 * About `max` characters of the sentence around the word at `offset`, cut at
 * spaces, with "…" where something was left out. The word is never cut.
 */
export function excerptAround(sentence: string, offset: number, length: number, max = EXCERPT_LENGTH): Excerpt {
  const wordEnd = offset + length;
  let start = 0;
  let end = sentence.length;
  if (sentence.length > max) {
    const half = Math.floor(Math.max(0, max - length) / 2);
    // Room left unused on one side goes to the other.
    start = Math.max(0, Math.min(offset - half, sentence.length - max));
    end = Math.max(wordEnd, Math.min(sentence.length, start + max));
  }
  if (start > 0) {
    const space = sentence.indexOf(' ', start - 1);
    start = space >= 0 && space < offset ? space + 1 : offset;
  }
  if (end < sentence.length) {
    const space = sentence.lastIndexOf(' ', end);
    end = space >= wordEnd ? space : wordEnd;
  }
  return {
    before: `${start > 0 ? '…' : ''}${sentence.slice(start, offset)}`,
    word: sentence.slice(offset, wordEnd),
    after: `${sentence.slice(wordEnd, end)}${end < sentence.length ? '…' : ''}`,
  };
}

export interface TextPart {
  text: string;
  marked: boolean;
}

/** The text in pieces, marking every whole-word appearance of `word`. */
export function highlightParts(text: string, word: string): TextPart[] {
  if (!word) return [{ text, marked: false }];
  const literal = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A hyphen joins words, as it does when one is looked up.
  const inWord = '[\\p{L}\\p{N}_\\-\\u2010\\u2011]';
  const matches = text.matchAll(new RegExp(`(?<!${inWord})${literal}(?!${inWord})`, 'giu'));
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of matches) {
    parts.push({ text: text.slice(from, match.index), marked: false }, { text: match[0], marked: true });
    from = match.index + match[0].length;
  }
  parts.push({ text: text.slice(from), marked: false });
  return parts.filter((part) => part.text);
}

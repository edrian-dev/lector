import { describe, expect, it } from 'vitest';
import { sentenceAt, wordAt } from '../../src/core/segment';

/** Word found with the caret `delta` characters after the start of `needle`. */
function wordNear(text: string, needle: string, delta = 1): string | null {
  return wordAt(text, text.indexOf(needle) + delta)?.word ?? null;
}

describe('wordAt', () => {
  it('returns the word around the caret with its bounds', () => {
    expect(wordAt('The tide turns', 5)).toEqual({ start: 4, end: 8, word: 'tide' });
  });

  it('resolves a caret placed before the first letter', () => {
    expect(wordAt('The tide turns', 4)?.word).toBe('tide');
  });

  it('resolves a caret placed right after the last letter', () => {
    expect(wordAt('The tide turns', 8)?.word).toBe('tide');
    expect(wordAt('The tide.', 8)?.word).toBe('tide');
    expect(wordAt('The tide', 8)?.word).toBe('tide');
  });

  it('keeps an ASCII apostrophe inside the word', () => {
    expect(wordNear("They don't argue", "don't")).toBe("don't");
    expect(wordNear("They don't argue", "don't", 4)).toBe("don't");
  });

  it('keeps a typographic apostrophe inside the word', () => {
    expect(wordNear('They don\u2019t argue', 'don')).toBe('don\u2019t');
    expect(wordNear('They don\u2019t argue', 'don', 4)).toBe('don\u2019t');
  });

  it.each(['-', '\u2010', '\u2011'])('joins two words around the hyphen %j', (hyphen) => {
    const text = `A trade${hyphen}off here`;
    const expected = { start: 2, end: 11, word: `trade${hyphen}off` };
    expect(wordAt(text, 3)).toEqual(expected);
    expect(wordAt(text, 9)).toEqual(expected);
  });

  it('returns the compound when the caret is on the hyphen', () => {
    expect(wordAt('trade-off', 5)?.word).toBe('trade-off');
    expect(wordAt('trade-off', 6)?.word).toBe('trade-off');
  });

  it('chains several hyphens', () => {
    expect(wordNear('a state-of-the-art lamp', 'of')).toBe('state-of-the-art');
  });

  it.each(['\u2013', '\u2014', ' - ', '--'])('does not join words across %j', (separator) => {
    const text = `dusk${separator}dawn`;
    expect(wordAt(text, 1)?.word).toBe('dusk');
    expect(wordAt(text, text.length - 1)?.word).toBe('dawn');
  });

  it('leaves leading and trailing hyphens out of the word', () => {
    expect(wordAt('-foo', 2)).toEqual({ start: 1, end: 4, word: 'foo' });
    expect(wordAt('foo-', 1)).toEqual({ start: 0, end: 3, word: 'foo' });
    expect(wordAt('-foo', 0)).toBeNull();
    expect(wordAt('foo-', 4)).toBeNull();
  });

  it('returns null on whitespace or punctuation with no word on the left', () => {
    expect(wordAt('one  two', 4)).toBeNull();
    expect(wordAt('one, two', 4)).toBeNull();
    expect(wordAt('  one', 0)).toBeNull();
    expect(wordAt('...', 1)).toBeNull();
  });

  it('returns null for out-of-range offsets and empty text', () => {
    expect(wordAt('tide', -1)).toBeNull();
    expect(wordAt('tide', 5)).toBeNull();
    expect(wordAt('', 0)).toBeNull();
  });

  it('treats numbers as words (accepted behaviour)', () => {
    expect(wordNear('Pi is 3.14 today', '3.14')).toBe('3.14');
    expect(wordNear('In 2026 it rose', '2026')).toBe('2026');
  });
});

describe('sentenceAt', () => {
  const text = 'The tide rose. The keeper waited! Who knew?';

  it('returns the trimmed sentence that contains the offset', () => {
    expect(sentenceAt(text, 20)).toEqual({ start: 15, end: 33, sentence: 'The keeper waited!' });
  });

  it('returns the first and last sentences', () => {
    expect(sentenceAt(text, 0)?.sentence).toBe('The tide rose.');
    expect(sentenceAt(text, text.length)?.sentence).toBe('Who knew?');
  });

  it('collapses whitespace runs and newlines inside the sentence', () => {
    const wrapped = '  The keeper \n\t  waits for\r\nthe tide.  Then he leaves.';
    expect(sentenceAt(wrapped, 8)).toEqual({
      start: 2,
      end: 37,
      sentence: 'The keeper waits for the tide.',
    });
  });

  it('returns null for empty, blank or out-of-range input', () => {
    expect(sentenceAt('', 0)).toBeNull();
    expect(sentenceAt('   ', 1)).toBeNull();
    expect(sentenceAt('Tide.', -1)).toBeNull();
    expect(sentenceAt('Tide.', 6)).toBeNull();
  });
});

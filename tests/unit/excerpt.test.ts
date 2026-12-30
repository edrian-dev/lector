import { describe, expect, it } from 'vitest';
import { excerptAround, highlightParts } from '../../src/core/excerpt';

const at = (sentence: string, word: string, max?: number) =>
  excerptAround(sentence, sentence.indexOf(word), word.length, max);

const joined = ({ before, word, after }: ReturnType<typeof excerptAround>) => `${before}${word}${after}`;

describe('excerptAround', () => {
  it('leaves a short sentence whole, with the word apart', () => {
    expect(at('The lamp glims at night.', 'glims')).toEqual({
      before: 'The lamp ',
      word: 'glims',
      after: ' at night.',
    });
  });

  const long = `${'alpha bravo '.repeat(12)}target ${'delta echo '.repeat(12)}end.`;

  it('cuts a long sentence around the word, at word boundaries, saying where', () => {
    const excerpt = at(long, 'target');
    const text = joined(excerpt);
    expect(excerpt.word).toBe('target');
    expect(text.startsWith('…')).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    const inner = text.slice(1, -1);
    expect(long).toContain(` ${inner} `);
    expect(inner.length).toBeLessThanOrEqual(140);
    expect(inner.length).toBeGreaterThan(120);
    // Context on both sides.
    expect(excerpt.before.length).toBeGreaterThan(40);
    expect(excerpt.after.length).toBeGreaterThan(40);
  });

  it('cuts only the end for a word at the start, and only the start for one at the end', () => {
    const first = joined(at(`target ${'delta echo '.repeat(20)}end.`, 'target'));
    expect(first.startsWith('target delta')).toBe(true);
    expect(first.endsWith('…')).toBe(true);
    const last = joined(at(`${'alpha bravo '.repeat(20)}target`, 'target'));
    expect(last.startsWith('…')).toBe(true);
    expect(last.endsWith('bravo target')).toBe(true);
  });

  it('keeps the word itself when nothing around it can be cut at a space', () => {
    const sentence = `${'x'.repeat(200)}-target-${'y'.repeat(200)}`;
    expect(at(sentence, 'target')).toEqual({ before: '…', word: 'target', after: '…' });
    const huge = 'z'.repeat(300);
    expect(at(`a ${huge} b`, huge)).toEqual({ before: '…', word: huge, after: '…' });
  });
});

describe('highlightParts', () => {
  const marked = (text: string, word: string) =>
    highlightParts(text, word)
      .filter((part) => part.marked)
      .map((part) => part.text);

  it('splits the text around every whole-word match, whatever the case', () => {
    expect(highlightParts('Glim, then glim again.', 'glim')).toEqual([
      { text: 'Glim', marked: true },
      { text: ', then ', marked: false },
      { text: 'glim', marked: true },
      { text: ' again.', marked: false },
    ]);
  });

  it('does not match inside another word or a hyphenated one', () => {
    expect(marked('The glimmer of a glim-like lamp, aglim and glim2.', 'glim')).toEqual([]);
    expect(marked('Its glim’s colour.', 'glim')).toEqual(['glim']);
  });

  it('matches several words, and takes no character of the word as a pattern', () => {
    expect(marked('As a rule of thumb, wait.', 'rule of thumb')).toEqual(['rule of thumb']);
    expect(marked('It runs on a.b and axb.', 'a.b')).toEqual(['a.b']);
    expect(marked('We write C++ daily.', 'C++')).toEqual(['C++']);
  });

  it('returns the whole text unmarked when there is no match', () => {
    expect(highlightParts('Nothing here.', 'glim')).toEqual([{ text: 'Nothing here.', marked: false }]);
    expect(highlightParts('Nothing here.', '')).toEqual([{ text: 'Nothing here.', marked: false }]);
  });
});

import { describe, expect, it } from 'vitest';
import { termSpan } from '../../src/core/store/span';

const of = (sentence: string, word: string, term: string) => {
  const { start, end } = termSpan(sentence, sentence.indexOf(word), term);
  return sentence.slice(start, end);
};

describe('termSpan', () => {
  it('covers an inflected expression from any of its words', () => {
    for (const word of ['carried', 'out']) {
      expect(of('Two crews carried out the plan.', word, 'carry out')).toBe('carried out');
    }
  });

  it('covers a separated verb from the verb to the particle', () => {
    expect(of('They set the signal up again.', 'set', 'set up')).toBe('set the signal up');
  });

  it('covers a multiword glossary term in a plural', () => {
    expect(of('Our bounded contexts end here.', 'contexts', 'bounded context')).toBe('bounded contexts');
  });

  it('keeps the clicked word for single words and unknown spellings', () => {
    expect(of('She decides alone.', 'decides', 'decide')).toBe('decides');
    expect(of('Every trade-off counts.', 'trade-off', 'trade-off')).toBe('trade-off');
    expect(of('A tradeoff again.', 'tradeoff', 'trade off')).toBe('tradeoff');
  });
});

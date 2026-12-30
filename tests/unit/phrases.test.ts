import { describe, expect, it } from 'vitest';
import { phraseCandidates } from '../../src/core/phrases';
import { tokenize } from '../../src/core/segment';

function candidates(sentence: string, word: string): string[] {
  const tokens = tokenize(sentence);
  const index = tokens.findIndex((token) => token.word === word);
  expect(index).toBeGreaterThan(-1);
  return phraseCandidates(sentence, tokens, index).map(({ text }) => text);
}

describe('phraseCandidates', () => {
  it.each(['carried', 'out'])('offers "carry out" from a click on %s', (word) => {
    expect(candidates('They carried out the plan', word)).toContain('carry out');
  });

  it('only returns expressions that include the clicked token', () => {
    for (const phrase of candidates('They carried out the plan', 'plan')) {
      expect(phrase.split(' ')).toContain('plan');
    }
  });

  it('puts longer expressions first', () => {
    const lengths = candidates('one two three four five six seven', 'four').map(
      (phrase) => phrase.split(' ').length,
    );
    expect(lengths[0]).toBe(5);
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
  });

  it.each(['set', 'up'])('offers a separable verb from a click on %s', (word) => {
    expect(candidates('We set the system up', word)).toContain('set up');
  });

  it('allows at most three tokens between verb and particle', () => {
    expect(candidates('set a b c up', 'set')).toContain('set up');
    expect(candidates('set a b c d up', 'set')).not.toContain('set up');
  });

  it('marks only the separated candidates as gapped', () => {
    const tokens = tokenize('We set the system up');
    expect(phraseCandidates('We set the system up', tokens, 1)).toContainEqual({
      text: 'set up',
      gapped: true,
    });
    const together = tokenize('We set up the system');
    expect(phraseCandidates('We set up the system', together, 1)).toContainEqual({
      text: 'set up',
      gapped: false,
    });
  });

  it.each(['to', 'for', 'with', 'in', 'on', 'into', 'about'])(
    'does not separate a verb from "%s"',
    (particle) => {
      expect(candidates(`We set the system ${particle} it`, 'set')).not.toContain(`set ${particle}`);
    },
  );

  it('does not offer a separable verb for a word in the gap', () => {
    expect(candidates('We set the system up', 'system')).not.toContain('set up');
  });

  it('does not treat a determiner as a verb', () => {
    expect(candidates('the lamp up', 'the')).not.toContain('the up');
  });

  it('never crosses punctuation', () => {
    expect(candidates('They carried, out of habit, a lamp', 'carried')).not.toContain('carry out');
    expect(candidates('We set it, then up went the flag', 'set')).not.toContain('set up');
  });

  it('returns nothing for a lone word or a bad index', () => {
    expect(candidates('Systems', 'Systems')).toEqual([]);
    expect(phraseCandidates('one two', tokenize('one two'), 7)).toEqual([]);
  });

  it('stays bounded and unique in the worst case', () => {
    const sentence = 'leaves lives bases founded lying leaves lives bases founded up in on out off';
    const tokens = tokenize(sentence);
    for (let index = 0; index < tokens.length; index += 1) {
      const result = phraseCandidates(sentence, tokens, index);
      expect(result.length).toBeLessThanOrEqual(600);
      expect(new Set(result).size).toBe(result.length);
    }
  });
});

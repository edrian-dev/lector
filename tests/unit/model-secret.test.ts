import { describe, expect, it } from 'vitest';
import { isOptionsSender, keyProblem, lastFour, MAX_KEY_LENGTH } from '../../src/core/model/secret';

const ID = 'abcdefgh';
const OPTIONS = `chrome-extension://${ID}/options.html`;

describe('isOptionsSender', () => {
  it.each([OPTIONS, `${OPTIONS}#model`, `${OPTIONS}?a=1#b`])('accepts %s of this extension', (url) => {
    expect(isOptionsSender({ id: ID, url }, ID, OPTIONS)).toBe(true);
  });

  it.each([
    ['a content script', { id: ID, url: 'https://learning.oreilly.com/library/view/x/1/ch01.html' }],
    ['another page of ours', { id: ID, url: `chrome-extension://${ID}/vocabulario.html` }],
    ['a look-alike path', { id: ID, url: `${OPTIONS}.evil` }],
    ['the options page named in a query', { id: ID, url: `https://evil.example/?${OPTIONS}` }],
    ['another extension', { id: 'other', url: OPTIONS }],
    ['a sender without url', { id: ID }],
    ['a sender without id', { url: OPTIONS }],
  ])('refuses %s', (_name, sender) => {
    expect(isOptionsSender(sender, ID, OPTIONS)).toBe(false);
  });
});

describe('keyProblem', () => {
  it('accepts a key without spaces', () => {
    expect(keyProblem('sk-ant-invented-1234')).toBeNull();
    expect(keyProblem('x'.repeat(MAX_KEY_LENGTH))).toBeNull();
  });

  it.each(['', 'two words', 'line\nbreak', 'tab\tbed', 'x'.repeat(MAX_KEY_LENGTH + 1), 7, undefined])(
    'refuses %o without repeating it',
    (value) => {
      const problem = keyProblem(value);
      expect(problem).not.toBeNull();
      if (typeof value === 'string' && value) expect(problem).not.toContain(value);
    },
  );
});

describe('lastFour', () => {
  it('shows the end of a key, and nothing of one too short to hide', () => {
    expect(lastFour('sk-ant-invented-1234')).toBe('1234');
    expect(lastFour('1234567')).toBe('');
  });
});

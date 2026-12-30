import { describe, expect, it } from 'vitest';
import { baseForms, IRREGULAR_VERBS } from '../../src/core/lemma';

describe('baseForms', () => {
  it.each([
    ['decides', 'decide'],
    ['systems', 'system'],
    ['carried', 'carry'],
    ['carrying', 'carry'],
    ['running', 'run'],
    ['built', 'build'],
    ['dependencies', 'dependency'],
    ['classes', 'class'],
    ['boxes', 'box'],
    ['was', 'be'],
    ['stopped', 'stop'],
    ['decided', 'decide'],
    ['used', 'use'],
    ['making', 'make'],
    ['bigger', 'big'],
    ['simpler', 'simple'],
    ['largest', 'large'],
    ['happier', 'happy'],
    ['went', 'go'],
    ['chose', 'choose'],
    ['written', 'write'],
    ['wrote', 'write'],
    ['ran', 'run'],
    ['children', 'child'],
    ['criteria', 'criterion'],
    ['analyses', 'analysis'],
    ['indices', 'index'],
    ['matrices', 'matrix'],
    ["system's", 'system'],
    ['system\u2019s', 'system'],
    ['added', 'add'],
    ['died', 'die'],
  ])('offers %s -> %s', (word, base) => {
    expect(baseForms(word)).toContain(base);
  });

  it('starts with the lowercased word itself', () => {
    expect(baseForms('Systems')[0]).toBe('systems');
    expect(baseForms('Systems')).toContain('system');
    expect(baseForms('WENT')).toEqual(expect.arrayContaining(['went', 'go']));
  });

  it('prefers the real base over a shorter accidental word', () => {
    const order = (word: string, first: string, second: string) => {
      const forms = baseForms(word);
      const at = forms.indexOf(second);
      expect(forms.indexOf(first)).toBeGreaterThan(-1);
      if (at !== -1) expect(forms.indexOf(first)).toBeLessThan(at);
    };
    order('used', 'use', 'us');
    order('uses', 'use', 'us');
    order('added', 'add', 'ad');
    order('making', 'make', 'mak');
  });

  it.each(['this', 'bus', 'process', 'series', 'always'])('does not mangle %s', (word) => {
    expect(baseForms(word)).toEqual([word]);
  });

  it('keeps data as data', () => {
    expect(baseForms('data')).toEqual(['data']);
  });

  it('is deterministic, unique and bounded', () => {
    for (const word of ['lying', 'leaves', 'lives', 'bases', 'founded', 'singers', "stopped's", 'axes']) {
      const forms = baseForms(word);
      expect(forms).toEqual(baseForms(word));
      expect(new Set(forms).size).toBe(forms.length);
      expect(forms.length).toBeLessThanOrEqual(8);
    }
  });

  it('knows at least 120 irregular verbs', () => {
    expect(IRREGULAR_VERBS.length).toBeGreaterThanOrEqual(120);
  });
});

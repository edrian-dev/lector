import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGlossary, glossaryKey, parseGlossary } from '../../src/core/glossary';

const entry = {
  termino: 'trade-off',
  variantes: ['trade-offs', 'tradeoff'],
  explicacion: 'Algo que se gana a cambio de algo.',
  ejemplo: 'Speed is a trade-off here.',
  revisado: false,
};

describe('glossaryKey', () => {
  it('ignores case, hyphens and repeated spaces', () => {
    expect(glossaryKey('Trade-Off')).toBe('trade off');
    expect(glossaryKey('trade  off')).toBe('trade off');
    expect(glossaryKey('tradeoff')).toBe('tradeoff');
  });
});

describe('createGlossary', () => {
  const glossary = createGlossary([entry]);

  it('finds the term and its variants in any spelling', () => {
    for (const text of ['trade-off', 'Trade off', 'TRADE-OFFS', 'tradeoff']) {
      expect(glossary.find(text)).toBe(entry);
    }
  });

  it('never matches by approximation', () => {
    expect(glossary.find('trade')).toBeNull();
    expect(glossary.find('trade offs now')).toBeNull();
  });
});

describe('parseGlossary', () => {
  it('accepts a well formed list', () => {
    expect(parseGlossary([entry])).toEqual([entry]);
  });

  it.each([
    ['not a list', {}, /list/],
    ['a missing field', [{ ...entry, ejemplo: undefined }], /ejemplo/],
    ['an empty string', [{ ...entry, explicacion: ' ' }], /explicacion/],
    ['a wrong variants type', [{ ...entry, variantes: 'x' }], /variantes/],
    ['a wrong flag type', [{ ...entry, revisado: 'no' }], /revisado/],
    ['an unknown field', [{ ...entry, ejmplo: 'x' }], /ejmplo/],
    ['a repeated spelling', [entry, { ...entry, termino: 'other', variantes: ['trade off'] }], /trade off/],
  ])('rejects %s', (_name, value, message) => {
    expect(() => parseGlossary(value)).toThrow(message);
  });
});

describe('data/glosario.json', () => {
  const entries = parseGlossary(
    JSON.parse(readFileSync(path.resolve(process.cwd(), 'data/glosario.json'), 'utf8')),
  );

  it('holds about thirty entries, all pending review', () => {
    expect(entries.length).toBeGreaterThanOrEqual(30);
    expect(entries.every((candidate) => !candidate.revisado)).toBe(true);
  });
});

// The user's glossary over the packaged one. All text is invented.
import { describe, expect, it } from 'vitest';
import { createGlossary, mergeGlossary, type UserTerm } from '../../src/core/glossary';

const packaged = [
  { termino: 'trade-off', variantes: ['trade-offs'], explicacion: 'Empaquetada.', ejemplo: 'A trade-off.', revisado: false },
  { termino: 'coupling', variantes: ['couplings'], explicacion: 'Acoplamiento.', ejemplo: 'Coupling.', revisado: false },
];

const mine = (over: Partial<UserTerm> = {}): UserTerm => ({
  termino: 'trade off',
  variantes: [],
  explicacion: 'Mía.',
  ejemplo: '',
  nota: '',
  actualizada: '2026-01-01T00:00:00.000Z',
  ...over,
});

const build = (user: Record<string, UserTerm>) => createGlossary(mergeGlossary(packaged, user));

describe('mergeGlossary', () => {
  it('lets the user entry win over the packaged one with the same key', () => {
    const glossary = build({ 'trade off': mine() });
    for (const text of ['trade-off', 'Trade off', 'trade-offs']) {
      expect(glossary.find(text)).toMatchObject({ explicacion: 'Mía.', propio: true });
    }
    expect(glossary.find('coupling')).not.toHaveProperty('propio');
  });

  it('adds new variants to a packaged entry', () => {
    const glossary = build({ coupling: mine({ termino: 'coupling', variantes: ['coupled parts'] }) });
    for (const text of ['coupled parts', 'couplings', 'coupling']) {
      expect(glossary.find(text)!.explicacion).toBe('Mía.');
    }
  });

  it('adds new terms, also of several words', () => {
    const glossary = build({ 'tide ledger': mine({ termino: 'tide ledger', variantes: ['tide ledgers'] }) });
    expect(glossary.find('Tide-Ledgers')).toMatchObject({ termino: 'tide ledger', propio: true });
  });

  it('gives a user spelling priority over a packaged variant of another term', () => {
    const glossary = build({ couplings: mine({ termino: 'couplings' }) });
    expect(glossary.find('couplings')!.explicacion).toBe('Mía.');
    expect(glossary.find('coupling')!.explicacion).toBe('Acoplamiento.');
  });

  it('hides a packaged entry with all its spellings', () => {
    const glossary = build({ 'trade off': mine({ oculto: true, explicacion: '' }) });
    expect(glossary.find('trade-off')).toBeNull();
    expect(glossary.find('trade-offs')).toBeNull();
    expect(glossary.find('coupling')).not.toBeNull();
  });

  it('works with a term named like an object property', () => {
    const glossary = build({ constructor: mine({ termino: 'constructor' }) });
    expect(glossary.find('constructor')!.explicacion).toBe('Mía.');
    expect(build({}).find('constructor')).toBeNull();
  });
});

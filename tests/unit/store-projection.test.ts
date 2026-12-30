import { describe, expect, it } from 'vitest';
import { paintProjection, viewProjection } from '../../src/core/store/projection';
import { aparicion, entrada, stored } from './store-fixtures';

const path = aparicion().pathname;
const base = () => stored([entrada()], [aparicion()]);
const of = (value: unknown) => paintProjection(value, path);

describe('paintProjection', () => {
  it('ignores state changes, so that writing them never causes a repaint', () => {
    expect(of(stored([entrada()], [aparicion({ estado: 'ambigua' })]))).toBe(of(base()));
  });

  it('ignores key order and appearances of other chapters', () => {
    const reordered = JSON.parse(JSON.stringify(base(), Object.keys(base()).reverse().concat(
      'e1', 'a1', ...Object.keys(entrada()).reverse(), ...Object.keys(aparicion()).reverse(), 'marcasVisibles',
    )));
    expect(of(reordered)).toBe(of(base()));
    const elsewhere = stored(
      [entrada(), entrada({ id: 'e2' })],
      [aparicion(), aparicion({ id: 'a2', entradaId: 'e2', pathname: '/other' })],
    );
    expect(of(elsewhere)).toBe(of(base()));
  });

  it.each([
    ['context', stored([entrada()], [aparicion({ prefijo: 'The ' })])],
    ['meaning', stored([entrada({ significado: 'otra' })], [aparicion()])],
    ['note', stored([entrada({ nota: 'n' })], [aparicion()])],
    ['visibility', stored([entrada()], [aparicion()], false)],
    ['removal', stored()],
  ])('changes with the %s', (_name, value) => {
    expect(of(value)).not.toBe(of(base()));
  });

  it('reads a store that does not exist yet as empty', () => {
    expect(of(undefined)).toBe(of(stored()));
  });
});

describe('viewProjection', () => {
  const view = (marcasVisibles = true, over = {}) => ({
    apariciones: [aparicion(over)],
    entradas: [entrada()],
    marcasVisibles,
  });

  it('is what the whole store would project for that chapter', () => {
    expect(viewProjection(view(), path)).toBe(of(base()));
    expect(viewProjection(view(true, { estado: 'ambigua' }), path)).toBe(of(base()));
  });

  it('changes with what is painted', () => {
    expect(viewProjection(view(false), path)).not.toBe(of(base()));
    expect(viewProjection(view(true, { prefijo: 'The ' }), path)).not.toBe(of(base()));
  });
});

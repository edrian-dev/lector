import { describe, expect, it } from 'vitest';
import {
  deleteAparicion,
  deleteEntrada,
  editEntrada,
  replaceAll,
  save,
  setEstados,
  setMarcasVisibles,
  type SaveInput,
} from '../../src/core/store/reducers';
import { aparicion, entrada, stored } from './store-fixtures';

function deps() {
  let count = 0;
  return { newId: () => `id${(count += 1)}`, now: () => '2026-02-02T00:00:00.000Z' };
}

const input: SaveInput = {
  termino: 'glim',
  formaBase: '',
  significado: 'luz pequeña',
  nota: '',
  origen: 'manual',
  pathname: '/book/ch01.html',
  exacto: 'glim',
  prefijo: 'A ',
  sufijo: ' at dusk.',
};

describe('save', () => {
  it('creates an entry and its appearance, without touching the input', () => {
    const before = stored();
    const result = save(before, input, deps());
    expect(before).toEqual(stored());
    expect(result).toMatchObject({ entradaId: 'id1', aparicionId: 'id2' });
    expect(result.store.entradas['id1']).toEqual({
      id: 'id1',
      termino: 'glim',
      formaBase: '',
      significado: 'luz pequeña',
      nota: '',
      origen: 'manual',
      creada: '2026-02-02T00:00:00.000Z',
      actualizada: '2026-02-02T00:00:00.000Z',
    });
    expect(result.store.apariciones['id2']).toMatchObject({
      entradaId: 'id1',
      exacto: 'glim',
      estado: 'sin-comprobar',
    });
  });

  it('adds an appearance to the entry with the same term and meaning', () => {
    const result = save(stored([entrada()], [aparicion()]), { ...input, termino: 'Glim', prefijo: 'The ' }, deps());
    expect(result.entradaId).toBe('e1');
    expect(Object.keys(result.store.entradas)).toEqual(['e1']);
    expect(Object.keys(result.store.apariciones)).toHaveLength(2);
  });

  it('keeps one entry per meaning of the same term', () => {
    const result = save(stored([entrada()], [aparicion()]), { ...input, significado: 'vistazo' }, deps());
    expect(Object.keys(result.store.entradas)).toHaveLength(2);
  });

  it('does not repeat an identical appearance, and keeps a newly typed note', () => {
    const before = stored([entrada()], [aparicion({ pathname: input.pathname })]);
    const result = save(before, { ...input, nota: 'del puerto' }, deps());
    expect(result.aparicionId).toBe('a1');
    expect(Object.keys(result.store.apariciones)).toEqual(['a1']);
    expect(result.store.entradas['e1']).toMatchObject({
      nota: 'del puerto',
      actualizada: '2026-02-02T00:00:00.000Z',
    });
  });
});

describe('other mutations', () => {
  const two = () =>
    stored([entrada(), entrada({ id: 'e2' })], [aparicion(), aparicion({ id: 'a2' }), aparicion({ id: 'a3', entradaId: 'e2' })]);

  it('edits meaning and note', () => {
    const next = editEntrada(two(), 'e1', { significado: 'farol', nota: 'n' }, '2026-03-03T00:00:00.000Z');
    expect(next.entradas['e1']).toMatchObject({ significado: 'farol', nota: 'n', actualizada: '2026-03-03T00:00:00.000Z' });
  });

  it('returns the same document when there is nothing to change', () => {
    const before = two();
    expect(editEntrada(before, 'nope', { significado: 'x', nota: '' }, 'now')).toBe(before);
    expect(editEntrada(before, 'e1', { significado: 'luz pequeña', nota: '' }, 'now')).toBe(before);
    expect(deleteEntrada(before, 'nope')).toBe(before);
    expect(deleteAparicion(before, 'nope')).toBe(before);
    expect(setEstados(before, [{ id: 'a1', estado: 'sin-comprobar' }, { id: 'no', estado: 'ambigua' }])).toBe(before);
    expect(setMarcasVisibles(before, true)).toBe(before);
  });

  it('deletes an entry with all its appearances', () => {
    const next = deleteEntrada(two(), 'e1');
    expect(Object.keys(next.entradas)).toEqual(['e2']);
    expect(Object.keys(next.apariciones)).toEqual(['a3']);
  });

  it('deletes the entry together with its last appearance only', () => {
    const one = deleteAparicion(two(), 'a1');
    expect(Object.keys(one.entradas)).toEqual(['e1', 'e2']);
    expect(Object.keys(deleteAparicion(one, 'a2').entradas)).toEqual(['e2']);
  });

  it('sets states and visibility, and replaces everything', () => {
    expect(setEstados(two(), [{ id: 'a2', estado: 'ambigua' }]).apariciones['a2']!.estado).toBe('ambigua');
    expect(setMarcasVisibles(two(), false).ajustes.marcasVisibles).toBe(false);
    expect(replaceAll(two(), stored())).toEqual(stored());
  });
});

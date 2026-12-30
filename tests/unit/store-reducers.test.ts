import { describe, expect, it } from 'vitest';
import {
  deleteAparicion,
  deleteEntrada,
  editEntrada,
  replaceAll,
  save,
  setEstados,
  setMarcasVisibles,
  setAtajo,
  resetAtajos,
  setModeloActivo,
  setModelo,
  saveTerm,
  deleteTerm,
  setTermHidden,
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

describe('image places', () => {
  const image: SaveInput = { ...input, tipo: 'imagen', prefijo: '', sufijo: '' };

  it('is stored without anchor and apart from a text place', () => {
    const first = save(stored(), image, deps());
    expect(first.store.apariciones['id2']).toMatchObject({ tipo: 'imagen', estado: 'sin-ancla' });
    let count = 10;
    const again = save(first.store, { ...input, prefijo: '', sufijo: '' }, { ...deps(), newId: () => `n${(count += 1)}` });
    expect(Object.keys(again.store.apariciones)).toHaveLength(2);
  });

  it('never changes its state', () => {
    const before = stored([entrada()], [aparicion({ tipo: 'imagen', estado: 'sin-ancla' })]);
    expect(setEstados(before, [{ id: 'a1', estado: 'ambigua' }])).toBe(before);
  });
});

describe('user glossary', () => {
  const term = { termino: 'Tide-Ledger', variantes: [' tide ledgers ', ''], explicacion: ' Cuaderno. ', ejemplo: '', nota: '' };
  const now = '2026-03-03T00:00:00.000Z';

  it('stores a term under its normalized key, trimmed', () => {
    const next = saveTerm(stored(), term, now);
    expect(next.glosarioUsuario['tide ledger']).toEqual({
      termino: 'Tide-Ledger',
      variantes: ['tide ledgers'],
      explicacion: 'Cuaderno.',
      ejemplo: '',
      nota: '',
      actualizada: now,
    });
  });

  it('hides a packaged term, and restoring it removes the record', () => {
    const hidden = setTermHidden(stored(), 'Coupling', true, now);
    expect(hidden.glosarioUsuario['coupling']).toMatchObject({ oculto: true, explicacion: '' });
    expect(setTermHidden(hidden, 'coupling', false, now).glosarioUsuario).toEqual({});
  });

  it('keeps the own text of a term that is hidden and restored', () => {
    const hidden = setTermHidden(saveTerm(stored(), term, now), 'tide ledger', true, now);
    expect(setTermHidden(hidden, 'tide ledger', false, now).glosarioUsuario['tide ledger']).toMatchObject({
      explicacion: 'Cuaderno.',
    });
    expect(deleteTerm(hidden, 'tide ledger').glosarioUsuario).toEqual({});
    const empty = stored();
    expect(deleteTerm(empty, 'constructor')).toBe(empty);
  });
});

describe('model settings', () => {
  it('starts off, with Haiku', () => {
    expect(stored().ajustes.modelo).toEqual({ activo: false, modelo: 'claude-haiku-5-5' });
  });

  it('turns the model on and picks another one, keeping the rest', () => {
    const next = setModelo(setModeloActivo(stored(), true), 'claude-sonnet-5-6');
    expect(next.ajustes).toEqual({ ...stored().ajustes, modelo: { activo: true, modelo: 'claude-sonnet-5-6' } });
  });

  it('returns the same document when nothing changes', () => {
    const same = stored();
    expect(setModeloActivo(same, false)).toBe(same);
    expect(setModelo(same, 'claude-haiku-5-5')).toBe(same);
  });
});

describe('shortcuts', () => {
  const k = { code: 'KeyK', alt: true, shift: false, ctrl: false, meta: false };

  it('sets one and resets them all', () => {
    const next = setAtajo(stored(), 'frase', k);
    expect(next.ajustes.atajos.frase).toEqual(k);
    expect(resetAtajos(next)).toEqual(stored());
    const same = stored();
    expect(resetAtajos(same)).toBe(same);
    expect(setAtajo(same, 'frase', same.ajustes.atajos.frase)).toBe(same);
  });
});

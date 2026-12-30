// Schema 3: review progress and chapter titles, from migration to the worker.
import { describe, expect, it } from 'vitest';
import { createStoreService } from '../../src/background/store';
import { localDate, type Progreso } from '../../src/core/review/leitner';
import { migrate } from '../../src/core/store/migrate';
import * as reducers from '../../src/core/store/reducers';
import type { Stored } from '../../src/core/store/types';
import { toExport, validateImport } from '../../src/core/store/validate';
import { aparicion, entrada, stored } from './store-fixtures';

process.env.TZ = 'America/New_York';

const SAVED_AT = '2026-05-11T03:30:00.000Z'; // 10 May, 23:30 local.
const LIBRARY = '/library/view/invented-book/9990001/ch01.html';

const deps = (now = SAVED_AT) => {
  let count = 0;
  return { newId: () => `id${(count += 1)}`, now: () => now };
};

const input: reducers.SaveInput = {
  termino: 'glim',
  formaBase: '',
  significado: 'luz pequeña',
  nota: '',
  origen: 'manual',
  pathname: LIBRARY,
  exacto: 'glim',
  prefijo: 'A ',
  sufijo: ' at dusk.',
};

/** A version 2 document: no progress, no titles. */
function version2(creada = SAVED_AT) {
  const { repaso: _repaso, capitulos: _titles, ...rest } = stored([entrada({ creada })], [aparicion()]);
  return { ...rest, version: 2 };
}

const fresh: Progreso = { caja: 1, proximo: '2026-05-10', ultima: null, aciertos: 0, fallos: 0, aprendida: false };

describe('migration 2 to 3', () => {
  it('puts every word in box 1, due on the local day it was saved', () => {
    const before = version2();
    const copy = structuredClone(before);
    const after = migrate(before);
    expect(after).toMatchObject({ version: 3, capitulos: {} });
    expect(after.repaso).toEqual({ e1: fresh });
    expect(before).toEqual(copy);
  });

  it.each([1, 2])('imports a version %i export, initializing progress', (version) => {
    const data = structuredClone(version2()) as Record<string, any>;
    if (version === 1) {
      delete data.glosarioUsuario;
      delete data.apariciones.a1.tipo;
      delete data.ajustes.atajos;
    }
    const result = validateImport({ ...data, version, formato: 'lector-export', exportado: SAVED_AT });
    expect(result).toMatchObject({ ok: true, data: { version: 3, repaso: { e1: fresh }, capitulos: {} } });
  });
});

describe('validation of schema 3', () => {
  const full = (): Stored => ({
    ...stored([entrada()], [aparicion({ pathname: LIBRARY })]),
    repaso: { e1: { ...fresh, caja: 5, ultima: SAVED_AT, aciertos: 6, fallos: 1, aprendida: true } },
    capitulos: { [LIBRARY]: { libro: 'The Harbour Handbook', capitulo: 'Chapter 1' } },
  });
  const file = () => JSON.parse(JSON.stringify(toExport(full(), SAVED_AT)));

  it('round-trips progress and titles', () => {
    expect(validateImport(file())).toEqual({ ok: true, data: full() });
  });

  const broken: [string, (value: any) => void, string][] = [
    ['progress of no word', (v) => (v.repaso.e9 = v.repaso.e1), 'repaso.e9: la palabra no existe'],
    ['a word without progress', (v) => delete v.repaso.e1, 'entradas.e1: no tiene progreso'],
    ['no progress block', (v) => delete v.repaso, '«repaso» debe ser un objeto'],
    ['progress as a list', (v) => (v.repaso = []), '«repaso» debe ser un objeto'],
    ['box 0', (v) => (v.repaso.e1.caja = 0), '«caja»'],
    ['box 6', (v) => (v.repaso.e1.caja = 6), '«caja»'],
    ['a box as text', (v) => (v.repaso.e1.caja = '2'), '«caja»'],
    ['a date in another form', (v) => (v.repaso.e1.proximo = '10/05/2026'), '«proximo»'],
    ['an impossible date', (v) => (v.repaso.e1.proximo = '2026-02-30'), '«proximo»'],
    ['a bad last answer', (v) => (v.repaso.e1.ultima = 'ayer'), '«ultima»'],
    ['negative counters', (v) => (v.repaso.e1.fallos = -1), '«fallos»'],
    ['fractional counters', (v) => (v.repaso.e1.aciertos = 1.5), '«aciertos»'],
    ['a learned flag as text', (v) => (v.repaso.e1.aprendida = 'sí'), '«aprendida»'],
    ['an unknown field', (v) => (v.repaso.e1.extra = 1), 'extra'],
    ['a long book title', (v) => (v.capitulos[LIBRARY].libro = 'x'.repeat(201)), '«libro»'],
    ['a long chapter title', (v) => (v.capitulos[LIBRARY].capitulo = 'x'.repeat(201)), '«capitulo»'],
    ['a title of a relative path', (v) => (v.capitulos['ch01'] = v.capitulos[LIBRARY]), 'capitulos.ch01'],
  ];
  it.each(broken)('rejects %s, in Spanish', (_name, breakIt, expected) => {
    const value = file();
    breakIt(value);
    const result = validateImport(value);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errores.join('\n')).toContain(expected);
  });

  it('does not accept progress in an older file', () => {
    const value = { ...file(), version: 2 };
    delete value.capitulos;
    const result = validateImport(value);
    expect(!result.ok && result.errores.join('\n')).toContain('repaso');
  });
});

describe('reducers keep progress with its word', () => {
  it('creates progress when a word is saved, once', () => {
    const first = reducers.save(stored(), input, deps());
    expect(first.store.repaso).toEqual({ id1: fresh });
    const answered = reducers.answerReview(first.store, 'id1', true, new Date(SAVED_AT));
    const again = reducers.save(answered, { ...input, prefijo: 'The ' }, deps('2026-06-01T12:00:00.000Z'));
    expect(again.store.repaso).toEqual(answered.repaso);
  });

  it('keeps the title of the chapter, with the slug when there is no book', () => {
    const titled = reducers.save(stored(), { ...input, titulo: 'Chapter 1. Tides | The Harbour Handbook' }, deps());
    expect(titled.store.capitulos).toEqual({ [LIBRARY]: { libro: 'The Harbour Handbook', capitulo: 'Chapter 1. Tides' } });
    const bare = reducers.save(stored(), { ...input, titulo: 'Tides' }, deps());
    expect(bare.store.capitulos[LIBRARY]).toEqual({ libro: 'invented-book', capitulo: 'Tides' });
    const elsewhere = reducers.save(stored(), { ...input, pathname: '/reader.html', titulo: 'Tides' }, deps());
    expect(elsewhere.store.capitulos['/reader.html']).toEqual({ libro: '', capitulo: 'Tides' });
    expect(reducers.save(stored(), { ...input, titulo: '  ' }, deps()).store.capitulos).toEqual({});
    expect(reducers.save(stored(), input, deps()).store.capitulos).toEqual({});
  });

  const saved = () => reducers.save(stored(), { ...input, titulo: 'One | Book' }, deps()).store;

  it('drops progress and title with the word', () => {
    for (const next of [reducers.deleteEntrada(saved(), 'id1'), reducers.deleteAparicion(saved(), 'id2')]) {
      expect([next.entradas, next.repaso, next.capitulos]).toEqual([{}, {}, {}]);
    }
  });

  it('keeps progress while another place remains', () => {
    const two = reducers.save(saved(), { ...input, prefijo: 'The ' }, { ...deps(), newId: () => 'other' }).store;
    const one = reducers.deleteAparicion(two, 'id2');
    expect(Object.keys(one.repaso)).toEqual(['id1']);
    expect(Object.keys(one.capitulos)).toEqual([LIBRARY]);
  });

  it('answers only what is due', () => {
    const now = new Date('2026-05-12T16:00:00.000Z');
    const before = saved();
    const once = reducers.answerReview(before, 'id1', true, now);
    expect(once.repaso['id1']).toMatchObject({ caja: 2, proximo: '2026-05-14', aciertos: 1 });
    // A second answer the same day, as from another tab, changes nothing.
    expect(reducers.answerReview(once, 'id1', true, now)).toBe(once);
    expect(reducers.answerReview(before, 'nope', true, now)).toBe(before);
    expect(reducers.answerReview(before, 'constructor', true, now)).toBe(before);
  });

  it('never leaves an orphan, whatever is done', () => {
    // Deterministic pseudo-random numbers (mulberry32).
    let seed = 20260510;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)] as T;
    let count = 0;
    const ids = { newId: () => `r${(count += 1)}`, now: () => SAVED_AT };
    let store = stored();
    let backup = store;
    const operations: (() => Stored)[] = [
      () =>
        reducers.save(
          store,
          { ...input, termino: pick(['a', 'b', 'c', 'd']), pathname: pick(['/x', '/y', LIBRARY]), titulo: 'T | B' },
          ids,
        ).store,
      () => reducers.deleteEntrada(store, pick(Object.keys(store.entradas)) ?? 'none'),
      () => reducers.deleteAparicion(store, pick(Object.keys(store.apariciones)) ?? 'none'),
      () => reducers.editEntrada(store, pick(Object.keys(store.entradas)) ?? 'none', { significado: 'z', nota: '' }, SAVED_AT),
      () => reducers.answerReview(store, pick(Object.keys(store.entradas)) ?? 'none', random() < 0.5, new Date(SAVED_AT)),
      () => ((backup = store), store),
      () => reducers.replaceAll(store, backup),
      () => (random() < 0.2 ? reducers.replaceAll(store, stored()) : store),
    ];
    let removed = 0;
    for (let step = 0; step < 3000; step += 1) {
      const before = Object.keys(store.entradas).length;
      store = pick(operations)();
      if (Object.keys(store.entradas).length < before) removed += 1;
      expect(Object.keys(store.repaso).sort()).toEqual(Object.keys(store.entradas).sort());
      const paths = new Set(Object.values(store.apariciones).map((item) => item.pathname));
      expect(Object.keys(store.capitulos).filter((path) => !paths.has(path))).toEqual([]);
    }
    expect(removed).toBeGreaterThan(100);
  });
});

describe('review messages of the worker', () => {
  function setup(initial: unknown) {
    let value = initial;
    const service = createStoreService({
      read: async () => structuredClone(value),
      write: async (next) => void (value = structuredClone(next)),
      ...deps(),
    });
    return { service, value: () => value as Stored };
  }

  it('lists the words with their progress and titles', async () => {
    const { service } = setup(version2());
    expect(await service.handle({ type: 'vocab:list' })).toMatchObject({
      ok: true,
      entradas: { e1: { termino: 'glim' } },
      apariciones: { a1: { exacto: 'glim' } },
      repaso: { e1: fresh },
      capitulos: {},
    });
  });

  it('gives the queue and the figures for the moment the page sends', async () => {
    const { service } = setup(version2());
    const early = await service.handle({ type: 'review:get', now: '2026-05-10T03:00:00.000Z' });
    expect(early).toMatchObject({ cola: [], stats: { guardadas: 1, pendientesHoy: 0, aprendidas: 0 } });
    const due = await service.handle({ type: 'review:get', now: SAVED_AT });
    expect(due).toMatchObject({ cola: ['e1'], stats: { pendientesHoy: 1 } });
  });

  it('applies an answer with that same moment', async () => {
    const { service, value } = setup(version2());
    const now = '2026-07-01T12:00:00.000Z';
    expect(await service.handle({ type: 'review:answer', entradaId: 'e1', sabia: true, now })).toMatchObject({ ok: true });
    expect(value().repaso['e1']).toMatchObject({ caja: 2, proximo: '2026-07-03', ultima: now });
    expect(localDate(new Date(now))).toBe('2026-07-01');
  });

  it('refuses a moment or an answer that is not one', async () => {
    const { service, value } = setup(stored([entrada()], [aparicion()]));
    const before = value();
    for (const request of [
      { type: 'review:get', now: 'ayer' },
      { type: 'review:answer', entradaId: 'e1', sabia: true, now: '' },
      { type: 'review:answer', entradaId: 'e1', sabia: 'no' as never, now: SAVED_AT },
    ] as const) {
      expect(await service.handle(request)).toMatchObject({ ok: false });
    }
    expect(value()).toEqual(before);
  });

  it('accepts the page title on save and refuses one that is not text', async () => {
    const { service, value } = setup(undefined);
    expect(await service.handle({ type: 'store:save', input: { ...input, titulo: 'One | Book' } })).toMatchObject({ ok: true });
    expect(value().capitulos[LIBRARY]).toEqual({ libro: 'Book', capitulo: 'One' });
    const bad = { ...input, titulo: 4 as never };
    expect(await service.handle({ type: 'store:save', input: bad })).toMatchObject({ ok: false });
  });
});

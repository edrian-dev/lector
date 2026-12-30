import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bookOptions,
  buildRows,
  chapterOptions,
  filterRows,
  type Filters,
} from '../../src/core/review/vocab';
import { watchDay } from '../../src/vocab/day';
import { aparicion, entrada, stored } from './store-fixtures';

process.env.TZ = 'America/New_York';

const TIDES = '/library/view/invented-book/9990001/ch01.html';
const LAMPS = '/library/view/invented-book/9990001/ch02.html';
const QUAY = '/library/view/second-book/9990002/ch01.html';

function data() {
  const base = stored(
    [
      entrada({ id: 'e1', termino: 'glim', significado: 'Luz pequeña', creada: '2026-05-01T12:00:00.000Z' }),
      entrada({ id: 'e2', termino: 'Ábaco', significado: 'cuenta', nota: 'del muelle', creada: '2026-05-03T12:00:00.000Z' }),
      entrada({ id: 'e3', termino: 'zyglow', significado: 'brillo', creada: '2026-05-02T12:00:00.000Z' }),
    ],
    [
      aparicion({ id: 'a1', entradaId: 'e1', pathname: TIDES }),
      aparicion({ id: 'a2', entradaId: 'e1', pathname: QUAY, fecha: '2026-05-04T12:00:00.000Z' }),
      aparicion({ id: 'a3', entradaId: 'e2', pathname: LAMPS }),
      aparicion({ id: 'a4', entradaId: 'e3', pathname: '/reader.html' }),
    ],
  );
  base.repaso['e2'] = { ...base.repaso['e2']!, proximo: '2026-06-01', aprendida: true, caja: 5 };
  base.capitulos = { [TIDES]: { libro: 'The Harbour Handbook', capitulo: 'Tides' } };
  return base;
}

const rows = () => buildRows(data());
const find = (over: Partial<Filters> = {}) =>
  filterRows(rows(), { texto: '', libroId: '', pathname: '', estado: 'todas', orden: 'fecha', ...over }, '2026-05-10').map(
    (row) => row.entrada.id,
  );

describe('rows of the word list', () => {
  it('names book and chapter, falling back to the path when there is no title', () => {
    const [first, second] = [rows().find((row) => row.entrada.id === 'e1')!, rows().find((row) => row.entrada.id === 'e3')!];
    expect(first.places.map(({ aparicion: place, libro, capitulo }) => [place.id, libro, capitulo])).toEqual([
      ['a1', 'The Harbour Handbook', 'Tides'],
      ['a2', 'second-book', 'ch01.html'],
    ]);
    expect(second.places[0]).toMatchObject({ libro: 'Otros', capitulo: '/reader.html' });
  });

  it('offers each book once, and the chapters of the chosen one', () => {
    expect(bookOptions(rows()).map((option) => option.label)).toEqual(['Otros', 'second-book', 'The Harbour Handbook']);
    expect(chapterOptions(rows(), 'invented-book/9990001')).toEqual([
      { value: LAMPS, label: 'ch02.html' },
      { value: TIDES, label: 'Tides' },
    ]);
    expect(chapterOptions(rows(), '')).toEqual([]);
  });

  it('takes the book name from any chapter that has a title', () => {
    expect(bookOptions(rows()).find((option) => option.value === 'invented-book/9990001')!.label).toBe('The Harbour Handbook');
    const lamps = rows().find((row) => row.entrada.id === 'e2')!;
    expect(lamps.places[0]!.libro).toBe('The Harbour Handbook');
  });
});

describe('filters', () => {
  it('searches term, meaning and note without case or accents', () => {
    expect(find({ texto: 'ABACO' })).toEqual(['e2']);
    expect(find({ texto: 'pequena' })).toEqual(['e1']);
    expect(find({ texto: 'múelle ' })).toEqual(['e2']);
    expect(find({ texto: 'nada' })).toEqual([]);
  });

  it('filters by book and by chapter', () => {
    expect(find({ libroId: 'invented-book/9990001' })).toEqual(['e2', 'e1']);
    expect(find({ libroId: 'second-book/9990002' })).toEqual(['e1']);
    expect(find({ libroId: 'invented-book/9990001', pathname: TIDES })).toEqual(['e1']);
    expect(find({ libroId: 'otros' })).toEqual(['e3']);
  });

  it('filters by state', () => {
    expect(find({ estado: 'pendientes' })).toEqual(['e3', 'e1']);
    expect(find({ estado: 'aprendidas' })).toEqual(['e2']);
  });

  it('sorts by date, newest first, or by term', () => {
    expect(find()).toEqual(['e2', 'e3', 'e1']);
    expect(find({ orden: 'termino' })).toEqual(['e2', 'e1', 'e3']);
  });
});

describe('watching the day with a fake clock', () => {
  afterEach(() => vi.useRealTimers());

  it('tells once when local midnight passes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 23, 59, 0));
    const changed = vi.fn();
    const stop = watchDay(changed);
    vi.advanceTimersByTime(30_000);
    expect(changed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(90_000);
    expect(changed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3_600_000);
    expect(changed).toHaveBeenCalledTimes(1);
    stop();
  });

  it('checks when the page becomes visible again', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 12));
    const changed = vi.fn();
    const stop = watchDay(changed);
    // Asleep for a day: the clock jumps and no timer has run yet.
    vi.setSystemTime(new Date(2026, 4, 11, 12));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(changed).toHaveBeenCalledTimes(1);
    stop();
    vi.setSystemTime(new Date(2026, 4, 13, 12));
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(120_000);
    expect(changed).toHaveBeenCalledTimes(1);
  });
});

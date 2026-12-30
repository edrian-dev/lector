// The word list as the vocabulary page shows it: one row per word, with its
// places named after their book and chapter, filtered and sorted. Pure.
import { OTHER_BOOK, parsePath, type Titles } from '../book';
import type { Aparicion, Entrada } from '../store/types';
import type { Progreso } from './leitner';

export interface Place {
  aparicion: Aparicion;
  libroId: string;
  libro: string;
  capitulo: string;
}

export interface Row {
  entrada: Entrada;
  progreso: Progreso;
  places: Place[];
  /** Term, meaning and note, folded once for searching. */
  haystack: string;
}

export interface VocabularyData {
  entradas: Record<string, Entrada>;
  apariciones: Record<string, Aparicion>;
  repaso: Record<string, Progreso>;
  capitulos: Record<string, Titles>;
}

export interface Scope {
  /** Empty for every book. */
  libroId: string;
  /** Empty for every chapter. */
  pathname: string;
}

export interface Filters extends Scope {
  texto: string;
  estado: 'todas' | 'pendientes' | 'aprendidas';
  orden: 'fecha' | 'termino';
}

export interface Option {
  value: string;
  label: string;
}

/** Without case and without accents (which also reads "ñ" as "n"). */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function buildRows(data: VocabularyData): Row[] {
  // A book is named by any of its chapters that has a title.
  const books = new Map<string, string>();
  for (const [pathname, { libro }] of Object.entries(data.capitulos)) {
    const { libroId } = parsePath(pathname);
    if (libro && libroId !== OTHER_BOOK) books.set(libroId, libro);
  }
  const places = new Map<string, Place[]>();
  for (const aparicion of Object.values(data.apariciones).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const { libroId, capituloId } = parsePath(aparicion.pathname);
    const place: Place = {
      aparicion,
      libroId,
      libro: libroId === OTHER_BOOK ? 'Otros' : (books.get(libroId) ?? libroId.split('/')[0]!),
      capitulo: data.capitulos[aparicion.pathname]?.capitulo || capituloId,
    };
    const list = places.get(aparicion.entradaId);
    if (list) list.push(place);
    else places.set(aparicion.entradaId, [place]);
  }
  return Object.values(data.entradas).flatMap((entrada) => {
    const progreso = data.repaso[entrada.id];
    const found = places.get(entrada.id);
    if (!progreso || !found) return [];
    const haystack = fold([entrada.termino, entrada.significado, entrada.nota].join('\n'));
    return [{ entrada, progreso, places: found, haystack }];
  });
}

export const inScope = (place: Place, { libroId, pathname }: Scope): boolean =>
  (!libroId || place.libroId === libroId) && (!pathname || place.aparicion.pathname === pathname);

const collator = new Intl.Collator('es');

export function filterRows(rows: readonly Row[], filters: Filters, today: string): Row[] {
  const needle = fold(filters.texto.trim());
  const found = rows.filter(
    ({ progreso, places, haystack }) =>
      haystack.includes(needle) &&
      places.some((place) => inScope(place, filters)) &&
      (filters.estado === 'todas' ||
        (filters.estado === 'pendientes' ? today >= progreso.proximo : progreso.aprendida)),
  );
  return found.sort((a, b) =>
    filters.orden === 'termino'
      ? collator.compare(a.entrada.termino, b.entrada.termino)
      : // Newest first.
        b.entrada.creada.localeCompare(a.entrada.creada),
  );
}

function options(places: Iterable<Place>, entry: (place: Place) => [string, string]): Option[] {
  const found = new Map<string, string>();
  for (const place of places) found.set(...entry(place));
  return [...found].map(([value, label]) => ({ value, label })).sort((a, b) => collator.compare(a.label, b.label));
}

const allPlaces = (rows: readonly Row[]) => rows.flatMap((row) => row.places);

export const bookOptions = (rows: readonly Row[]): Option[] =>
  options(allPlaces(rows), (place) => [place.libroId, place.libro]);

export const chapterOptions = (rows: readonly Row[], libroId: string): Option[] =>
  libroId
    ? options(
        allPlaces(rows).filter((place) => place.libroId === libroId),
        (place) => [place.aparicion.pathname, place.capitulo],
      )
    : [];

// Every change to the stored document, as pure functions. A change that does
// nothing returns the very same document, so that nothing is written.
import { parsePath, parseTitle, OTHER_BOOK, TITLE_LIMIT } from '../book';
import { glossaryKey, type UserTerm } from '../glossary';
import type { Modelo } from '../model/settings';
import { answer, initialProgress, isDue } from '../review/leitner';
import { DEFAULT_SHORTCUTS, sameShortcut, type Action, type Shortcut } from '../shortcuts';
import type { Entrada, Estado, Origen, Stored, Tipo } from './types';

export type TermInput = Pick<UserTerm, 'termino' | 'variantes' | 'explicacion' | 'ejemplo' | 'nota'>;

export interface SaveInput {
  termino: string;
  formaBase: string;
  significado: string;
  nota: string;
  origen: Origen;
  pathname: string;
  exacto: string;
  prefijo: string;
  sufijo: string;
  /** Where the word was: in the text (default) or in an image. */
  tipo?: Tipo;
  /** Title of the page it was saved from. */
  titulo?: string;
}

export interface Ids {
  newId(): string;
  now(): string;
}

export interface EstadoChange {
  id: string;
  estado: Estado;
}

const without = <T>(record: Record<string, T>, drop: (value: T, id: string) => boolean) =>
  Object.fromEntries(Object.entries(record).filter(([id, value]) => !drop(value, id)));

/** The chapter titles with the ones of this save, if the page had a title. */
function titled(store: Stored, pathname: string, title = ''): Stored['capitulos'] {
  const { capitulo, libro } = parseTitle(title);
  if (!capitulo && !libro) return store.capitulos;
  const { libroId } = parsePath(pathname);
  const slug = libroId === OTHER_BOOK ? '' : libroId.split('/')[0]!.slice(0, TITLE_LIMIT);
  return { ...store.capitulos, [pathname]: { libro: libro || slug, capitulo } };
}

/** Titles of chapters where nothing is saved any more are not kept. */
function pruned(store: Stored): Stored {
  const used = new Set(Object.values(store.apariciones).map((item) => item.pathname));
  return { ...store, capitulos: without(store.capitulos, (_, pathname) => !used.has(pathname)) };
}

export function save(
  store: Stored,
  input: SaveInput,
  { newId, now }: Ids,
): { store: Stored; entradaId: string; aparicionId: string } {
  const { termino, formaBase, origen, pathname, exacto, prefijo, sufijo, tipo = 'texto' } = input;
  const significado = input.significado.trim();
  const nota = input.nota.trim();
  const date = now();
  const capitulos = titled(store, pathname, input.titulo);

  const existing = Object.values(store.entradas).find(
    (item) => item.termino.toLowerCase() === termino.toLowerCase() && item.significado === significado,
  );
  let entrada: Entrada =
    existing ??
    { id: newId(), termino, formaBase, significado, nota, origen, creada: date, actualizada: date };
  // A note typed now is not thrown away.
  if (existing && nota && nota !== existing.nota) entrada = { ...existing, nota, actualizada: date };
  const entradas =
    entrada === existing ? store.entradas : { ...store.entradas, [entrada.id]: entrada };

  const same = Object.values(store.apariciones).find(
    (item) =>
      item.entradaId === entrada.id &&
      item.tipo === tipo &&
      item.pathname === pathname &&
      item.exacto === exacto &&
      item.prefijo === prefijo &&
      item.sufijo === sufijo,
  );
  const repaso = Object.hasOwn(store.repaso, entrada.id)
    ? store.repaso
    : { ...store.repaso, [entrada.id]: initialProgress(new Date(date)) };
  if (same) {
    return { store: { ...store, entradas, repaso, capitulos }, entradaId: entrada.id, aparicionId: same.id };
  }
  const id = newId();
  const aparicion = {
    id,
    entradaId: entrada.id,
    tipo,
    pathname,
    exacto,
    prefijo,
    sufijo,
    fecha: date,
    estado: tipo === 'imagen' ? ('sin-ancla' as const) : ('sin-comprobar' as const),
  };
  return {
    store: { ...store, entradas, repaso, capitulos, apariciones: { ...store.apariciones, [id]: aparicion } },
    entradaId: entrada.id,
    aparicionId: id,
  };
}

export function editEntrada(
  store: Stored,
  id: string,
  changes: { significado: string; nota: string },
  now: string,
): Stored {
  if (!Object.hasOwn(store.entradas, id)) return store;
  const entrada = store.entradas[id]!;
  const significado = changes.significado.trim();
  const nota = changes.nota.trim();
  if (significado === entrada.significado && nota === entrada.nota) return store;
  return {
    ...store,
    entradas: { ...store.entradas, [id]: { ...entrada, significado, nota, actualizada: now } },
  };
}

export function deleteEntrada(store: Stored, id: string): Stored {
  if (!Object.hasOwn(store.entradas, id)) return store;
  return pruned({
    ...store,
    entradas: without(store.entradas, (_, key) => key === id),
    repaso: without(store.repaso, (_, key) => key === id),
    apariciones: without(store.apariciones, (item) => item.entradaId === id),
  });
}

export function deleteAparicion(store: Stored, id: string): Stored {
  if (!Object.hasOwn(store.apariciones, id)) return store;
  const { entradaId } = store.apariciones[id]!;
  const apariciones = without(store.apariciones, (_, key) => key === id);
  const used = Object.values(apariciones).some((item) => item.entradaId === entradaId);
  return pruned({
    ...store,
    apariciones,
    entradas: used ? store.entradas : without(store.entradas, (_, key) => key === entradaId),
    repaso: used ? store.repaso : without(store.repaso, (_, key) => key === entradaId),
  });
}

/**
 * An answer counts only while the word is due, so that the same card answered
 * twice (two tabs, a double key press) does not move two boxes.
 */
export function answerReview(store: Stored, id: string, knew: boolean, now: Date): Stored {
  if (!Object.hasOwn(store.repaso, id) || !isDue(store.repaso[id]!, now)) return store;
  return { ...store, repaso: { ...store.repaso, [id]: answer(store.repaso[id]!, knew, now) } };
}

export function setEstados(store: Stored, changes: readonly EstadoChange[]): Stored {
  const real = changes.filter(
    ({ id, estado }) =>
      Object.hasOwn(store.apariciones, id) &&
      store.apariciones[id]!.tipo !== 'imagen' &&
      store.apariciones[id]!.estado !== estado,
  );
  if (real.length === 0) return store;
  const apariciones = { ...store.apariciones };
  for (const { id, estado } of real) apariciones[id] = { ...apariciones[id]!, estado };
  return { ...store, apariciones };
}

export function setMarcasVisibles(store: Stored, marcasVisibles: boolean): Stored {
  if (store.ajustes.marcasVisibles === marcasVisibles) return store;
  return { ...store, ajustes: { ...store.ajustes, marcasVisibles } };
}

export function setModeloActivo(store: Stored, activo: boolean): Stored {
  if (store.ajustes.modelo.activo === activo) return store;
  return { ...store, ajustes: { ...store.ajustes, modelo: { ...store.ajustes.modelo, activo } } };
}

export function setModelo(store: Stored, modelo: Modelo): Stored {
  if (store.ajustes.modelo.modelo === modelo) return store;
  return { ...store, ajustes: { ...store.ajustes, modelo: { ...store.ajustes.modelo, modelo } } };
}

const withTerm = (store: Stored, key: string, term: UserTerm): Stored => ({
  ...store,
  glosarioUsuario: { ...store.glosarioUsuario, [key]: term },
});

export function saveTerm(store: Stored, input: TermInput, now: string): Stored {
  const termino = input.termino.trim();
  return withTerm(store, glossaryKey(termino), {
    termino,
    variantes: input.variantes.map((variant) => variant.trim()).filter(Boolean),
    explicacion: input.explicacion.trim(),
    ejemplo: input.ejemplo.trim(),
    nota: input.nota.trim(),
    actualizada: now,
  });
}

/** Removing the user's record brings the packaged entry back, if there is one. */
export function deleteTerm(store: Stored, termino: string): Stored {
  const key = glossaryKey(termino);
  if (!Object.hasOwn(store.glosarioUsuario, key)) return store;
  return { ...store, glosarioUsuario: without(store.glosarioUsuario, (_, other) => other === key) };
}

export function setTermHidden(store: Stored, termino: string, hidden: boolean, now: string): Stored {
  const key = glossaryKey(termino);
  const current = Object.hasOwn(store.glosarioUsuario, key) ? store.glosarioUsuario[key]! : undefined;
  if (hidden) {
    const blank = { termino: termino.trim(), variantes: [], explicacion: '', ejemplo: '', nota: '' };
    return withTerm(store, key, { ...(current ?? blank), oculto: true, actualizada: now });
  }
  if (!current?.oculto) return store;
  if (!current.explicacion) return deleteTerm(store, key);
  const { oculto: _oculto, ...shown } = current;
  return withTerm(store, key, { ...shown, actualizada: now });
}

export function setAtajo(store: Stored, action: Action, spec: Shortcut): Stored {
  if (sameShortcut(store.ajustes.atajos[action], spec)) return store;
  const atajos = { ...store.ajustes.atajos, [action]: spec };
  return { ...store, ajustes: { ...store.ajustes, atajos } };
}

export function resetAtajos(store: Stored): Stored {
  let next = store;
  for (const action of Object.keys(DEFAULT_SHORTCUTS) as Action[]) {
    next = setAtajo(next, action, DEFAULT_SHORTCUTS[action]);
  }
  return next;
}

/** Import replaces everything. */
export function replaceAll(_store: Stored, next: Stored): Stored {
  return next;
}

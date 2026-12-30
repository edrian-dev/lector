// Every change to the stored document, as pure functions. A change that does
// nothing returns the very same document, so that nothing is written.
import type { Entrada, Estado, Origen, Stored } from './types';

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

export function save(
  store: Stored,
  input: SaveInput,
  { newId, now }: Ids,
): { store: Stored; entradaId: string; aparicionId: string } {
  const { termino, formaBase, origen, pathname, exacto, prefijo, sufijo } = input;
  const significado = input.significado.trim();
  const nota = input.nota.trim();
  const date = now();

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
      item.pathname === pathname &&
      item.exacto === exacto &&
      item.prefijo === prefijo &&
      item.sufijo === sufijo,
  );
  if (same) {
    return { store: { ...store, entradas }, entradaId: entrada.id, aparicionId: same.id };
  }
  const id = newId();
  const aparicion = {
    id,
    entradaId: entrada.id,
    pathname,
    exacto,
    prefijo,
    sufijo,
    fecha: date,
    estado: 'sin-comprobar' as const,
  };
  return {
    store: { ...store, entradas, apariciones: { ...store.apariciones, [id]: aparicion } },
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
  return {
    ...store,
    entradas: without(store.entradas, (_, key) => key === id),
    apariciones: without(store.apariciones, (item) => item.entradaId === id),
  };
}

export function deleteAparicion(store: Stored, id: string): Stored {
  if (!Object.hasOwn(store.apariciones, id)) return store;
  const { entradaId } = store.apariciones[id]!;
  const apariciones = without(store.apariciones, (_, key) => key === id);
  const used = Object.values(apariciones).some((item) => item.entradaId === entradaId);
  return {
    ...store,
    apariciones,
    entradas: used ? store.entradas : without(store.entradas, (_, key) => key === entradaId),
  };
}

export function setEstados(store: Stored, changes: readonly EstadoChange[]): Stored {
  const real = changes.filter(
    ({ id, estado }) => Object.hasOwn(store.apariciones, id) && store.apariciones[id]!.estado !== estado,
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

/** Import replaces everything. */
export function replaceAll(_store: Stored, next: Stored): Stored {
  return next;
}

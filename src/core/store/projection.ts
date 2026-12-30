// What a chapter paints and shows, as one comparable string. States are left
// out on purpose: writing them must never cause another repaint.
import type { Stored } from './types';

export function paintProjection(value: unknown, pathname: string): string {
  const store = value as Partial<Stored> | undefined;
  // Compared field by field: the storage does not keep the order of keys.
  const apariciones = Object.values(store?.apariciones ?? {})
    .filter((item) => item.pathname === pathname)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, entradaId, exacto, prefijo, sufijo, tipo }) => [id, entradaId, exacto, prefijo, sufijo, tipo]);
  const used = new Set(apariciones.map(([, entradaId]) => entradaId!));
  const entradas = [...used].sort().map((id) => {
    const entrada = store?.entradas?.[id];
    return [id, entrada?.termino, entrada?.significado, entrada?.nota];
  });
  return JSON.stringify([store?.ajustes?.marcasVisibles ?? true, apariciones, entradas]);
}

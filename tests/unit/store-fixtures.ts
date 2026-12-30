// Invented data shared by the store tests.
import { initialProgress } from '../../src/core/review/leitner';
import { DEFAULT_SHORTCUTS } from '../../src/core/shortcuts';
import type { Aparicion, Entrada, Stored } from '../../src/core/store/types';

export const entrada = (over: Partial<Entrada> = {}): Entrada => ({
  id: 'e1',
  termino: 'glim',
  formaBase: '',
  significado: 'luz pequeña',
  nota: '',
  origen: 'manual',
  creada: '2026-01-01T00:00:00.000Z',
  actualizada: '2026-01-01T00:00:00.000Z',
  ...over,
});

export const aparicion = (over: Partial<Aparicion> = {}): Aparicion => ({
  id: 'a1',
  entradaId: 'e1',
  tipo: 'texto',
  pathname: '/library/view/invented-book/ch01.html',
  exacto: 'glim',
  prefijo: 'A ',
  sufijo: ' at dusk.',
  fecha: '2026-01-01T00:00:00.000Z',
  estado: 'sin-comprobar',
  ...over,
});

export const stored = (
  entradas: Entrada[] = [],
  apariciones: Aparicion[] = [],
  marcasVisibles = true,
): Stored => ({
  version: 4,
  entradas: Object.fromEntries(entradas.map((item) => [item.id, item])),
  apariciones: Object.fromEntries(apariciones.map((item) => [item.id, item])),
  ajustes: { marcasVisibles, atajos: DEFAULT_SHORTCUTS, modelo: { activo: false, modelo: 'claude-haiku-5-5' } },
  glosarioUsuario: {},
  repaso: Object.fromEntries(entradas.map((item) => [item.id, initialProgress(new Date(item.creada))])),
  capitulos: {},
});

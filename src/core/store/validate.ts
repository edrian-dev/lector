// Strict validation of anything that enters the store from outside. It never
// throws, and its messages are shown to the user.
import { migrate, VERSION } from './migrate';
import type { SaveInput } from './reducers';
import { CONTEXT_LENGTH, ESTADOS, LIMITS, ORIGENES, type Stored } from './types';

export const EXPORT_FORMAT = 'lector-export';

export interface ExportFile extends Stored {
  formato: typeof EXPORT_FORMAT;
  exportado: string;
}

export type ImportResult = { ok: true; data: Stored } | { ok: false; errores: string[] };

export function toExport(store: Stored, exportado: string): ExportFile {
  const { version, entradas, apariciones, ajustes } = store;
  return { formato: EXPORT_FORMAT, version, exportado, entradas, apariciones, ajustes };
}

const MAX_ERRORS = 20;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type Data = Record<string, unknown>;
type Check = (value: unknown) => string | null;

const isRecord = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text =
  (max: number, min = 0): Check =>
  (value) => {
    if (typeof value !== 'string') return 'debe ser un texto';
    if (value.trim().length < min) return 'no puede estar vacío';
    return value.length > max ? `no puede superar ${max} caracteres` : null;
  };

const oneOf =
  (values: readonly string[]): Check =>
  (value) =>
    values.includes(value as string) ? null : `debe ser uno de: ${values.join(', ')}`;

const date: Check = (value) =>
  text(LIMITS.fecha, 1)(value) ?? (Number.isNaN(Date.parse(value as string)) ? 'no es una fecha' : null);

const pathname: Check = (value) =>
  text(LIMITS.pathname, 1)(value) ??
  ((value as string).startsWith('/') ? null : 'debe empezar por «/»');

const ENTRADA: Record<string, Check> = {
  id: text(LIMITS.id, 1),
  termino: text(LIMITS.termino, 1),
  formaBase: text(LIMITS.termino),
  significado: text(LIMITS.significado, 1),
  nota: text(LIMITS.nota),
  origen: oneOf(ORIGENES),
  creada: date,
  actualizada: date,
};

const APARICION: Record<string, Check> = {
  id: text(LIMITS.id, 1),
  entradaId: text(LIMITS.id, 1),
  pathname,
  exacto: text(LIMITS.exacto, 1),
  prefijo: text(CONTEXT_LENGTH),
  sufijo: text(CONTEXT_LENGTH),
  fecha: date,
  estado: oneOf(ESTADOS),
};

function fields(value: unknown, shape: Record<string, Check>, where: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${where}: debe ser un objeto.`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(shape, key)) errors.push(`${where}: campo desconocido «${key}».`);
  }
  for (const [key, check] of Object.entries(shape)) {
    const problem = Object.hasOwn(value, key) ? check(value[key]) : 'falta';
    if (problem) errors.push(`${where}: «${key}» ${problem}.`);
  }
}

/** The fields of a save that come from a page or from the user. */
export function saveInputErrors(input: SaveInput): string[] {
  const errors: string[] = [];
  const { termino, formaBase, significado, nota, origen } = ENTRADA;
  const { pathname, exacto, prefijo, sufijo } = APARICION;
  const shape = { termino, formaBase, significado, nota, origen, pathname, exacto, prefijo, sufijo };
  fields(input, shape as Record<string, Check>, 'Palabra', errors);
  return errors;
}

export function editErrors(significado: unknown, nota: unknown): string[] {
  const errors: string[] = [];
  const shape = { significado: ENTRADA['significado']!, nota: ENTRADA['nota']! };
  fields({ significado, nota }, shape, 'Palabra', errors);
  return errors;
}

export const isEstado = (value: unknown): boolean => APARICION['estado']!(value) === null;

/** A key such as "__proto__" has no place anywhere in the file. */
function forbiddenKey(value: unknown, depth = 0): string | null {
  if (depth > 6 || typeof value !== 'object' || value === null) return null;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) return key;
    const inner = forbiddenKey((value as Data)[key], depth + 1);
    if (inner) return inner;
  }
  return null;
}

function records(
  data: Data,
  name: 'entradas' | 'apariciones',
  shape: Record<string, Check>,
  errors: string[],
): void {
  const record = data[name];
  if (!isRecord(record)) {
    errors.push(`«${name}» debe ser un objeto.`);
    return;
  }
  const items = Object.entries(record);
  if (items.length > LIMITS[name]) {
    errors.push(`«${name}» supera el máximo de ${LIMITS[name]} elementos.`);
    return;
  }
  for (const [key, value] of items) {
    if (errors.length > MAX_ERRORS) return;
    const where = `${name}.${key}`;
    fields(value, shape, where, errors);
    if (isRecord(value) && value['id'] !== key) errors.push(`${where}: «id» no coincide con su clave.`);
  }
}

function check(json: unknown): { data?: Stored; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(json)) return { errors: ['El archivo no contiene un objeto JSON.'] };
  const forbidden = forbiddenKey(json);
  if (forbidden) return { errors: [`El archivo contiene una clave no permitida: «${forbidden}».`] };

  const { formato, exportado, ...rest } = json;
  if (formato !== EXPORT_FORMAT) return { errors: [`El formato no es «${EXPORT_FORMAT}».`] };
  if (date(exportado)) errors.push('«exportado» no es una fecha.');
  const version = rest['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0 || version > VERSION) {
    return { errors: [`La versión del archivo (${String(version)}) no es compatible.`] };
  }
  const known = ['version', 'entradas', 'apariciones', 'ajustes'];
  for (const key of Object.keys(rest)) {
    if (!known.includes(key)) errors.push(`Campo desconocido «${key}».`);
  }
  // An older file may lack what a migration adds, but must hold its words.
  for (const name of ['entradas', 'apariciones']) {
    if (!isRecord(rest[name])) errors.push(`«${name}» debe ser un objeto.`);
  }
  if (errors.length > 0) return { errors };

  const data = migrate(rest);
  records(data as unknown as Data, 'entradas', ENTRADA, errors);
  records(data as unknown as Data, 'apariciones', APARICION, errors);
  fields(
    data.ajustes,
    { marcasVisibles: (value) => (typeof value === 'boolean' ? null : 'debe ser verdadero o falso') },
    'ajustes',
    errors,
  );
  if (errors.length > 0) return { errors };

  const used = new Set<string>();
  for (const { id, entradaId } of Object.values(data.apariciones)) {
    used.add(entradaId);
    if (!Object.hasOwn(data.entradas, entradaId)) {
      errors.push(`apariciones.${id}: la entrada «${entradaId}» no existe.`);
    }
  }
  for (const id of Object.keys(data.entradas)) {
    if (!used.has(id)) errors.push(`entradas.${id}: no tiene ninguna aparición.`);
  }
  return errors.length > 0 ? { errors } : { data, errors };
}

export function validateImport(json: unknown): ImportResult {
  let outcome: { data?: Stored; errors: string[] };
  try {
    outcome = check(json);
  } catch (error) {
    outcome = { errors: [`No se pudo leer el archivo: ${String(error)}`] };
  }
  const { data, errors } = outcome;
  if (data) return { ok: true, data };
  const extra = errors.length - MAX_ERRORS;
  return {
    ok: false,
    errores: extra > 0 ? [...errors.slice(0, MAX_ERRORS), 'Hay más errores.'] : errors,
  };
}

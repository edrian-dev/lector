// Strict validation of anything that enters the store from outside. It never
// throws, and its messages are shown to the user.
import { TITLE_LIMIT } from '../book';
import { glossaryKey } from '../glossary';
import { MODELOS } from '../model/settings';
import { isDate } from '../review/leitner';
import { ACTIONS, validateShortcut, type Shortcuts } from '../shortcuts';
import { migrate, VERSION } from './migrate';
import type { SaveInput, TermInput } from './reducers';
import { CONTEXT_LENGTH, ESTADOS, LIMITS, ORIGENES, TIPOS, type Stored } from './types';

export const EXPORT_FORMAT = 'lector-export';

export interface ExportFile extends Stored {
  formato: typeof EXPORT_FORMAT;
  exportado: string;
}

export type ImportResult = { ok: true; data: Stored } | { ok: false; errores: string[] };

export function toExport(store: Stored, exportado: string): ExportFile {
  const { version, entradas, apariciones, ajustes, glosarioUsuario, repaso, capitulos } = store;
  return {
    formato: EXPORT_FORMAT,
    version,
    exportado,
    entradas,
    apariciones,
    ajustes,
    glosarioUsuario,
    repaso,
    capitulos,
  };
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
  tipo: oneOf(TIPOS),
  pathname,
  exacto: text(LIMITS.exacto, 1),
  prefijo: text(CONTEXT_LENGTH),
  sufijo: text(CONTEXT_LENGTH),
  fecha: date,
  estado: oneOf(ESTADOS),
};

const counter: Check = (value) =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? null : 'debe ser un número entero no negativo';

const PROGRESO: Record<string, Check> = {
  caja: (value) => ([1, 2, 3, 4, 5].includes(value as number) ? null : 'debe ser un número del 1 al 5'),
  proximo: (value) => (typeof value === 'string' && isDate(value) ? null : 'debe ser una fecha AAAA-MM-DD'),
  ultima: (value) => (value === null ? null : date(value)),
  aciertos: counter,
  fallos: counter,
  aprendida: (value) => (typeof value === 'boolean' ? null : 'debe ser verdadero o falso'),
};

const MODELO: Record<string, Check> = {
  activo: (value) => (typeof value === 'boolean' ? null : 'debe ser verdadero o falso'),
  modelo: oneOf(MODELOS),
};

const TITULOS: Record<string, Check> = {
  libro: text(TITLE_LIMIT),
  capitulo: text(TITLE_LIMIT),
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

const variants: Check = (value) =>
  Array.isArray(value) && value.length <= LIMITS.variantes && value.every((item) => !text(LIMITS.termino, 1)(item))
    ? null
    : `debe ser una lista de como máximo ${LIMITS.variantes} textos`;

const TERM: Record<string, Check> = {
  termino: (value) =>
    text(LIMITS.termino, 1)(value) ?? (glossaryKey(value as string) === '__proto__' ? 'no está permitido' : null),
  variantes: variants,
  explicacion: text(LIMITS.significado, 1),
  ejemplo: text(LIMITS.significado),
  nota: text(LIMITS.nota),
};

/** A term of the user's glossary, as typed. */
export function termErrors(input: TermInput): string[] {
  const errors: string[] = [];
  fields(input, TERM, 'Glosario', errors);
  if (errors.length === 0 && !glossaryKey(input.termino)) errors.push('Glosario: «termino» no puede estar vacío.');
  return errors;
}

/** The fields of a save that come from a page or from the user. */
export function saveInputErrors(input: SaveInput): string[] {
  const errors: string[] = [];
  const { termino, formaBase, significado, nota, origen } = ENTRADA;
  const { pathname, exacto, prefijo, sufijo, tipo } = APARICION;
  const shape = { termino, formaBase, significado, nota, origen, pathname, exacto, prefijo, sufijo };
  const known = {
    ...shape,
    ...(Object.hasOwn(input, 'tipo') ? { tipo } : {}),
    ...(Object.hasOwn(input, 'titulo') ? { titulo: text(LIMITS.titulo) } : {}),
  };
  fields(input, known as Record<string, Check>, 'Palabra', errors);
  if (input.tipo === 'imagen' && (input.prefijo || input.sufijo)) {
    errors.push('Palabra: una imagen no tiene contexto.');
  }
  return errors;
}

export function editErrors(significado: unknown, nota: unknown): string[] {
  const errors: string[] = [];
  const shape = { significado: ENTRADA['significado']!, nota: ENTRADA['nota']! };
  fields({ significado, nota }, shape, 'Palabra', errors);
  return errors;
}

export const isEstado = (value: unknown): boolean => APARICION['estado']!(value) === null;

/**
 * A key such as "__proto__" has no place anywhere in the file. Glossary keys
 * are terms, so "constructor" and "prototype" are words there.
 */
function forbiddenKey(value: unknown, depth = 0, terms = false): string | null {
  if (depth > 6 || typeof value !== 'object' || value === null) return null;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key) && !(terms && key !== '__proto__')) return key;
    const inner = forbiddenKey((value as Data)[key], depth + 1, depth === 0 && key === 'glosarioUsuario');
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

function shortcuts(stored: Shortcuts, errors: string[]): void {
  for (const key of Object.keys(stored)) {
    if (!(ACTIONS as readonly string[]).includes(key)) errors.push(`ajustes.atajos: campo desconocido «${key}».`);
  }
  for (const action of ACTIONS) {
    if (!stored[action]) errors.push(`ajustes.atajos: «${action}» falta.`);
  }
  if (errors.length > 0) return;
  for (const action of ACTIONS) {
    const problem = validateShortcut(action, stored[action], stored);
    if (problem) errors.push(`ajustes.atajos.${action}: ${problem}`);
  }
}

function userTerms(record: unknown, errors: string[]): void {
  if (!isRecord(record)) {
    errors.push('«glosarioUsuario» debe ser un objeto.');
    return;
  }
  const items = Object.entries(record);
  if (items.length > LIMITS.glosario) {
    errors.push(`«glosarioUsuario» supera el máximo de ${LIMITS.glosario} elementos.`);
    return;
  }
  for (const [key, value] of items) {
    if (errors.length > MAX_ERRORS) return;
    const where = `glosarioUsuario.${key}`;
    const hidden = isRecord(value) && value['oculto'] === true;
    // A hidden term may have no text of its own.
    const shape = {
      ...TERM,
      actualizada: date,
      ...(hidden ? { explicacion: text(LIMITS.significado) } : {}),
      ...(isRecord(value) && Object.hasOwn(value, 'oculto')
        ? { oculto: ((flag) => (typeof flag === 'boolean' ? null : 'debe ser verdadero o falso')) as Check }
        : {}),
    };
    fields(value, shape, where, errors);
    const termino = isRecord(value) ? value['termino'] : undefined;
    if (typeof termino === 'string' && glossaryKey(termino) !== key) {
      errors.push(`${where}: la clave no coincide con el término.`);
    }
  }
}

/** Every word has its progress, and no progress is without its word. */
function progressRecords(data: Stored, errors: string[]): void {
  for (const [key, value] of Object.entries(data.repaso)) {
    if (errors.length > MAX_ERRORS) return;
    if (!Object.hasOwn(data.entradas, key)) errors.push(`repaso.${key}: la palabra no existe.`);
    else fields(value, PROGRESO, `repaso.${key}`, errors);
  }
  for (const key of Object.keys(data.entradas)) {
    if (errors.length > MAX_ERRORS) return;
    if (!Object.hasOwn(data.repaso, key)) errors.push(`entradas.${key}: no tiene progreso de repaso.`);
  }
}

function titles(record: Stored['capitulos'], errors: string[]): void {
  const items = Object.entries(record);
  if (items.length > LIMITS.apariciones) {
    errors.push(`«capitulos» supera el máximo de ${LIMITS.apariciones} elementos.`);
    return;
  }
  for (const [key, value] of items) {
    if (errors.length > MAX_ERRORS) return;
    const problem = pathname(key);
    if (problem) errors.push(`capitulos.${key}: la ruta ${problem}.`);
    fields(value, TITULOS, `capitulos.${key}`, errors);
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
  // Progress and titles came with version 3; an older file cannot hold them.
  const added = version >= 3 ? ['repaso', 'capitulos'] : [];
  const known = ['version', 'entradas', 'apariciones', 'ajustes', 'glosarioUsuario', ...added];
  for (const key of Object.keys(rest)) {
    if (!known.includes(key)) errors.push(`Campo desconocido «${key}».`);
  }
  // An older file may lack what a migration adds, but must hold its words.
  for (const name of ['entradas', 'apariciones', ...(version >= 2 ? ['glosarioUsuario'] : []), ...added]) {
    if (!isRecord(rest[name])) errors.push(`«${name}» debe ser un objeto.`);
  }
  if (errors.length > 0) return { errors };

  const data = migrate(rest);
  records(data as unknown as Data, 'entradas', ENTRADA, errors);
  records(data as unknown as Data, 'apariciones', APARICION, errors);
  fields(
    data.ajustes,
    {
      marcasVisibles: (value) => (typeof value === 'boolean' ? null : 'debe ser verdadero o falso'),
      atajos: (value) => (isRecord(value) ? null : 'debe ser un objeto'),
      modelo: (value) => (isRecord(value) ? null : 'debe ser un objeto'),
    },
    'ajustes',
    errors,
  );
  if (errors.length > 0) return { errors };
  fields(data.ajustes.modelo, MODELO, 'ajustes.modelo', errors);
  shortcuts(data.ajustes.atajos, errors);
  userTerms(data.glosarioUsuario, errors);
  progressRecords(data, errors);
  titles(data.capitulos, errors);
  for (const { id, tipo, estado, prefijo, sufijo } of Object.values(data.apariciones)) {
    if (errors.length > MAX_ERRORS) break;
    if (tipo === 'imagen' && (estado !== 'sin-ancla' || prefijo || sufijo)) {
      errors.push(`apariciones.${id}: una imagen no tiene contexto ni se localiza.`);
    } else if (tipo === 'texto' && estado === 'sin-ancla') {
      errors.push(`apariciones.${id}: un texto no puede estar «sin-ancla».`);
    }
  }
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

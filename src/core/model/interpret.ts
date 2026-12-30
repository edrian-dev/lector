// Reads an answer of the model. Anything but a finished answer with what was
// asked for means "no suggestion" or "no translation", which is not an error.
import { CATEGORIAS, REGISTROS, type Tarjeta } from './card';

export const MAX_TRANSLATION = 160;

export const LIMITS_OF_CARD = {
  pronunciacion: 60,
  traduccion: MAX_TRANSLATION,
  definicion: 200,
  enContexto: 200,
  patron: 80,
  explicacion: 160,
  ejemplo: 200,
} as const;

const MAX_USES = 3;
const MAX_EXAMPLES = 2;

/** The model's own text, on one line and bounded. It is still untrusted. */
function line(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  // Cut by code points, so that no character is halved.
  return [...text].slice(0, max).join('').trimEnd();
}

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const oneOf = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  (allowed as readonly unknown[]).includes(value) ? (value as T) : fallback;

/** Pairs of texts: an item missing either one is dropped, then the list is capped. */
function pairs<A extends string, B extends string>(
  value: unknown,
  first: readonly [A, number],
  second: readonly [B, number],
  count: number,
): Record<A | B, string>[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const fields = fieldsOf(item);
      return [line(fields[first[0]], first[1]), line(fields[second[0]], second[1])] as const;
    })
    .filter(([a, b]) => a && b)
    .slice(0, count)
    .map(([a, b]) => ({ [first[0]]: a, [second[0]]: b }) as Record<A | B, string>);
}

/** The card as it may be shown, or null when there is no translation to show. */
export function interpretCard(value: unknown): Tarjeta | null {
  const fields = fieldsOf(value);
  const limit = LIMITS_OF_CARD;
  const traduccion = line(fields['traduccion'], limit.traduccion);
  if (!traduccion) return null;
  return {
    categoria: oneOf(CATEGORIAS, fields['categoria'], 'otro'),
    registro: oneOf(REGISTROS, fields['registro'], 'neutro'),
    pronunciacion: line(fields['pronunciacion'], limit.pronunciacion),
    traduccion,
    definicion: line(fields['definicion'], limit.definicion),
    enContexto: line(fields['enContexto'], limit.enContexto),
    usos: pairs(fields['usos'], ['patron', limit.patron], ['explicacion', limit.explicacion], MAX_USES),
    ejemplos: pairs(fields['ejemplos'], ['en', limit.ejemplo], ['es', limit.ejemplo], MAX_EXAMPLES),
  };
}

/** A refused, cut or malformed answer is a failure: never a partial card. */
export const isComplete = ({ stop_reason, parsed_output }: { stop_reason: string | null; parsed_output: unknown }) =>
  stop_reason === 'end_turn' && parsed_output !== null && parsed_output !== undefined;

export interface ModelAnswer {
  stop_reason: string | null;
  parsed_output: { indice?: unknown; traduccion?: unknown } | null;
}

export function inRange(indice: unknown, count: number): number | null {
  return Number.isInteger(indice) && (indice as number) >= 0 && (indice as number) < count
    ? (indice as number)
    : null;
}

export function interpret({ stop_reason, parsed_output }: ModelAnswer, count: number): number | null {
  return stop_reason === 'end_turn' ? inRange(parsed_output?.indice, count) : null;
}

/** The model's own text, on one line and bounded. It is still untrusted. */
export function cleanTranslation(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const line = value.replace(/\s+/g, ' ').trim();
  // Cut by code points, so that no character is halved.
  return [...line].slice(0, MAX_TRANSLATION).join('').trimEnd() || null;
}

export function interpretTranslation({ stop_reason, parsed_output }: ModelAnswer): string | null {
  return stop_reason === 'end_turn' ? cleanTranslation(parsed_output?.traduccion) : null;
}

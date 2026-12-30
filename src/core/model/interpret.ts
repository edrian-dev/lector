// Reads an answer of the model. Anything but a finished answer with what was
// asked for means "no suggestion" or "no translation", which is not an error.

export const MAX_TRANSLATION = 160;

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

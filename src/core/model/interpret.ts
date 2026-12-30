// Reads an answer of the model. Anything but a finished answer with a position
// inside the list means "no suggestion", which is not an error.

export interface ModelAnswer {
  stop_reason: string | null;
  parsed_output: { indice?: unknown } | null;
}

export function inRange(indice: unknown, count: number): number | null {
  return Number.isInteger(indice) && (indice as number) >= 0 && (indice as number) < count
    ? (indice as number)
    : null;
}

export function interpret({ stop_reason, parsed_output }: ModelAnswer, count: number): number | null {
  return stop_reason === 'end_turn' ? inRange(parsed_output?.indice, count) : null;
}

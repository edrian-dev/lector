// The port to whatever picks a sense: today a model called from this browser,
// later perhaps a server. It only ever answers with a position in the list.
import type { Modelo } from './settings';

export interface ChooserInput {
  palabra: string;
  oracion: string;
  candidatos: string[];
  modelo: Modelo;
  signal: AbortSignal;
}

/** `null` when it has no suggestion. */
export type SenseChooser = (input: ChooserInput) => Promise<{ indice: number | null }>;

/** A failure whose message may be shown to the user. */
export class ChooserError extends Error {}

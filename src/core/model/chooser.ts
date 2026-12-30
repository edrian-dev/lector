// The port to whatever picks a sense: today a model called from this browser,
// later perhaps a server. Choosing only ever answers with a position in the list.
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

/**
 * The second operation, for a word found nowhere: the one case in which text
 * written by the model is shown. `null` when it has no translation.
 */
export type Translator = (input: Omit<ChooserInput, 'candidatos'>) => Promise<{ traduccion: string | null }>;

/** A failure whose message may be shown to the user. */
export class ChooserError extends Error {}

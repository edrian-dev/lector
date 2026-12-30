// The port to whatever writes the card of a word: today a model called from
// this browser, later perhaps a server.
import type { Tarjeta } from './card';
import type { Modelo } from './settings';

export interface CardInput {
  palabra: string;
  oracion: string;
  modelo: Modelo;
  signal: AbortSignal;
}

/** `null` when it does not know the word. Anything unfinished is a failure. */
export type CardWriter = (input: CardInput) => Promise<Tarjeta | null>;

/** A failure whose message may be shown to the user. */
export class ModelError extends Error {}

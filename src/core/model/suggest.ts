// Decides whether to ask the model for the card of a word, asks, and answers.
// It never throws: everything ends in a status the tooltip understands.
import type { Query } from '../resolve';
import { cardKey, type CardCache } from './cache';
import type { Tarjeta } from './card';
import { interpretCard } from './interpret';
import { ModelError, type CardWriter } from './port';
import type { ModelSettings } from './settings';

export type CardAnswer =
  /** Why nothing was asked. */
  | { estado: 'apagado'; motivo: 'desactivado' | 'sin-clave' }
  | { estado: 'omitido' }
  | { estado: 'tarjeta'; tarjeta: Tarjeta }
  /** The model does not know the word. */
  | { estado: 'sin-tarjeta' }
  | { estado: 'error'; mensaje: string };

/** Above either limit nothing is sent: a text is never cut to fit. */
export const MAX_SENTENCE = 600;
/** A longer "word" is not one. */
export const MAX_WORD = 60;

const FAILED = 'No se pudo consultar al modelo.';

export interface SuggesterDeps {
  settings(): Promise<ModelSettings>;
  hasKey(): Promise<boolean>;
  cache: CardCache;
  writer: CardWriter;
  signal(): AbortSignal;
}

export function createSuggester({ settings, hasKey, cache, writer, signal }: SuggesterDeps) {
  /** `onPending` is called only when there is a call to wait for. */
  return async function suggest({ palabra, oracion }: Query, onPending: () => void): Promise<CardAnswer> {
    try {
      const { activo, modelo } = await settings();
      if (!activo) return { estado: 'apagado', motivo: 'desactivado' };
      if (!(await hasKey())) return { estado: 'apagado', motivo: 'sin-clave' };
      if (oracion.length > MAX_SENTENCE || palabra.length > MAX_WORD) return { estado: 'omitido' };

      const tarjeta = await cache.resolve(
        await cardKey({ palabra, oracion }),
        async () => interpretCard(await writer({ palabra, oracion, modelo, signal: signal() })),
        onPending,
      );
      return tarjeta ? { estado: 'tarjeta', tarjeta } : { estado: 'sin-tarjeta' };
    } catch (error) {
      return { estado: 'error', mensaje: error instanceof ModelError ? error.message : FAILED };
    }
  };
}

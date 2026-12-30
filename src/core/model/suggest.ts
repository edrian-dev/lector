// Decides whether to ask which sense fits, asks, and says where that sense is.
// It never throws: everything ends in a status the tooltip understands.
import type { Query, Resolution } from '../resolve';
import { cacheKey, type ChoiceCache } from './cache';
import { candidatesOf, type SenseAddress } from './candidates';
import { ChooserError, type SenseChooser } from './chooser';
import { inRange } from './interpret';
import type { ModelSettings } from './settings';

export interface SenseAnswer {
  estado: 'apagado' | 'omitido' | 'sin-eleccion' | 'elegida' | 'error';
  /** Why nothing was asked, when it is off. */
  motivo?: 'desactivado' | 'sin-clave';
  eleccion?: SenseAddress;
  mensaje?: string;
}

const FAILED = 'No se pudo consultar al modelo.';

export interface SuggesterDeps {
  settings(): Promise<ModelSettings>;
  hasKey(): Promise<boolean>;
  /** Looks the word up again: sense texts are never taken from the page. */
  resolve(query: Query): Promise<Resolution>;
  cache: ChoiceCache;
  chooser: SenseChooser;
  signal(): AbortSignal;
}

export function createSuggester({ settings, hasKey, resolve, cache, chooser, signal }: SuggesterDeps) {
  return async function suggest(query: Query, onPending: () => void): Promise<SenseAnswer> {
    try {
      const { activo, modelo } = await settings();
      if (!activo) return { estado: 'apagado', motivo: 'desactivado' };
      if (!(await hasKey())) return { estado: 'apagado', motivo: 'sin-clave' };
      const resolution = await resolve(query);
      const candidates = candidatesOf(resolution);
      if (!candidates) return { estado: 'omitido' };

      const input = {
        palabra: query.palabra,
        oracion: resolution.oracion,
        candidatos: candidates.map(({ texto }) => texto),
      };
      const index = await cache.resolve(
        await cacheKey(input),
        async () => {
          const { indice } = await chooser({ ...input, modelo, signal: signal() });
          return inRange(indice, candidates.length) ?? -1;
        },
        onPending,
      );
      const chosen = candidates[index];
      return chosen ? { estado: 'elegida', eleccion: chosen.direccion } : { estado: 'sin-eleccion' };
    } catch (error) {
      return { estado: 'error', mensaje: error instanceof ChooserError ? error.message : FAILED };
    }
  };
}

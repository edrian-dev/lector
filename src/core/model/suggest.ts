// Decides whether to ask the model, asks, and says where the sense that fits is
// or, for a word found nowhere, how the model translates it. It never throws:
// everything ends in a status the tooltip understands.
import type { Query, Resolution } from '../resolve';
import { cacheKey, translationKey, type ChoiceCache } from './cache';
import { candidatesOf, MAX_SENTENCE, type SenseAddress } from './candidates';
import { ChooserError, type SenseChooser, type Translator } from './chooser';
import { cleanTranslation, inRange } from './interpret';
import type { ModelSettings } from './settings';

export interface SenseAnswer {
  estado: 'apagado' | 'omitido' | 'sin-eleccion' | 'elegida' | 'traducida' | 'error';
  /** Why nothing was asked, when it is off. */
  motivo?: 'desactivado' | 'sin-clave';
  eleccion?: SenseAddress;
  /** Written by the model: the only text of its own that is shown. */
  traduccion?: string;
  /** The dictionary had senses and the model found that none fits. */
  descartadas?: true;
  mensaje?: string;
}

/** A longer "word" is not one, and is not sent. */
export const MAX_WORD = 60;

const FAILED = 'No se pudo consultar al modelo.';

export interface SuggesterDeps {
  settings(): Promise<ModelSettings>;
  hasKey(): Promise<boolean>;
  /** Looks the word up again: sense texts are never taken from the page. */
  resolve(query: Query): Promise<Resolution>;
  cache: ChoiceCache;
  chooser: SenseChooser;
  translator: Translator;
  signal(): AbortSignal;
}

export function createSuggester({ settings, hasKey, resolve, cache, chooser, translator, signal }: SuggesterDeps) {
  async function translate(
    input: { palabra: string; oracion: string },
    modelo: ModelSettings['modelo'],
    onPending: () => void,
  ): Promise<SenseAnswer> {
    if (input.oracion.length > MAX_SENTENCE || input.palabra.length > MAX_WORD) return { estado: 'omitido' };
    const text = await cache.resolve(
      await translationKey(input),
      async () => {
        const { traduccion } = await translator({ ...input, modelo, signal: signal() });
        return cleanTranslation(traduccion) ?? '';
      },
      onPending,
    );
    return text ? { estado: 'traducida', traduccion: text } : { estado: 'sin-eleccion' };
  }

  return async function suggest(query: Query, onPending: () => void): Promise<SenseAnswer> {
    try {
      const { activo, modelo } = await settings();
      if (!activo) return { estado: 'apagado', motivo: 'desactivado' };
      if (!(await hasKey())) return { estado: 'apagado', motivo: 'sin-clave' };
      const resolution = await resolve(query);
      if (resolution.secciones.length === 0) {
        return await translate({ palabra: query.palabra, oracion: resolution.oracion }, modelo, onPending);
      }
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
      if (chosen) return { estado: 'elegida', eleccion: chosen.direccion };
      // A name that is also a common word: the dictionary has it, but not this.
      const answer = await translate({ palabra: query.palabra, oracion: resolution.oracion }, modelo, onPending);
      return answer.estado === 'traducida' ? { ...answer, descartadas: true } : { estado: 'sin-eleccion' };
    } catch (error) {
      return { estado: 'error', mensaje: error instanceof ChooserError ? error.message : FAILED };
    }
  };
}

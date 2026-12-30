// Brings a stored document up to the current version. Every step is pure.
import { defaultModelSettings } from '../model/settings';
import { initialProgress } from '../review/leitner';
import { DEFAULT_SHORTCUTS } from '../shortcuts';
import type { Stored } from './types';

export const VERSION = 4;

type Data = Record<string, unknown>;
export type Migration = (data: Data) => Data;

const isRecord = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The step at position n turns version n into version n + 1. */
export const MIGRATIONS: readonly Migration[] = [
  // 0: nothing stored yet, or a document without settings.
  (data) => ({
    ...data,
    entradas: isRecord(data['entradas']) ? data['entradas'] : {},
    apariciones: isRecord(data['apariciones']) ? data['apariciones'] : {},
    ajustes: isRecord(data['ajustes']) ? data['ajustes'] : { marcasVisibles: true },
  }),
  // 1: every place was in the text; no user glossary or shortcuts yet.
  // What is not understood is left for validation to report.
  (data) => {
    const places = data['apariciones'];
    const settings = data['ajustes'];
    return {
      ...data,
      apariciones: isRecord(places)
        ? Object.fromEntries(
            Object.entries(places).map(([id, place]) => [id, isRecord(place) ? { tipo: 'texto', ...place } : place]),
          )
        : places,
      ajustes: isRecord(settings) ? { atajos: structuredClone(DEFAULT_SHORTCUTS), ...settings } : settings,
      glosarioUsuario: isRecord(data['glosarioUsuario']) ? data['glosarioUsuario'] : {},
    };
  },
  // 2: nothing was reviewed yet. Every word starts in box 1, due on the local
  // day it was saved. A word without a date is left for validation to report.
  (data) => {
    const words = isRecord(data['entradas']) ? data['entradas'] : {};
    return {
      ...data,
      repaso: Object.fromEntries(
        Object.entries(words).flatMap(([id, word]) => {
          const creada = new Date(isRecord(word) ? String(word['creada']) : '');
          return Number.isNaN(creada.getTime()) ? [] : [[id, initialProgress(creada)]];
        }),
      ),
      capitulos: {},
    };
  },
  // 3: no model settings yet. The feature starts turned off.
  (data) => {
    const settings = data['ajustes'];
    return {
      ...data,
      ajustes: isRecord(settings) ? { modelo: defaultModelSettings(), ...settings } : settings,
    };
  },
];

/**
 * Throws on anything it does not understand, so that the caller never
 * overwrites data written by a newer version.
 */
export function migrate(raw: unknown, steps: readonly Migration[] = MIGRATIONS): Stored {
  if (raw !== undefined && raw !== null && !isRecord(raw)) {
    throw new Error('Los datos guardados no tienen un formato reconocible.');
  }
  let data: Data = raw ?? {};
  const version = data['version'] ?? 0;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0 || version > steps.length) {
    throw new Error(
      `Los datos usan una versión que esta extensión no conoce (${String(version)}). Actualiza Lector.`,
    );
  }
  for (let at = version; at < steps.length; at += 1) data = { ...steps[at]!(data), version: at + 1 };
  return data as unknown as Stored;
}

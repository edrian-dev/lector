// The senses a model may choose between: exactly the ones the tooltip shows from
// the dictionary, in order. Over a cap nothing is cut off: the lookup is skipped.
import type { Resolution } from '../resolve';

export const MAX_CANDIDATES = 40;
export const MAX_SENTENCE = 600;

/** Where a sense is in a resolution. */
export interface SenseAddress {
  seccion: number;
  entrada: number;
  acepcion: number;
}

export interface Candidate {
  direccion: SenseAddress;
  texto: string;
}

/** Null when there is nothing worth asking about. */
export function candidatesOf({ oracion, secciones }: Resolution): Candidate[] | null {
  // A glossary term is already the meaning in this context.
  if (oracion.length > MAX_SENTENCE || secciones.some((section) => section.origen === 'glosario')) return null;
  const candidates = secciones.flatMap((section, seccion) => {
    if (section.origen === 'glosario') return [];
    // An expression's senses mean nothing without knowing which words they cover.
    const head = section.origen === 'expresion' ? `${section.termino} — ` : '';
    return section.entradas.flatMap(({ categoria, acepciones }, entrada) =>
      acepciones.map(({ texto, glosa }, acepcion) => {
        const shown = `${head}${categoria ? `${categoria}: ` : ''}${texto}${glosa ? ` (${glosa})` : ''}`;
        return { direccion: { seccion, entrada, acepcion }, texto: shown.replace(/\s+/g, ' ').trim() };
      }),
    );
  });
  return candidates.length < 2 || candidates.length > MAX_CANDIDATES ? null : candidates;
}

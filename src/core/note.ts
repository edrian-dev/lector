// Plain text of a saved word, to be pasted by hand into a note of the reader.
import type { Aparicion, Entrada } from './store/types';

const line = (value: string): string => value.replace(/\s+/g, ' ').trim();

export function formatNote(
  entrada: Pick<Entrada, 'termino' | 'significado' | 'nota'>,
  aparicion?: Pick<Aparicion, 'tipo' | 'prefijo' | 'exacto' | 'sufijo'>,
): string {
  const lines = [`${line(entrada.termino)} — ${line(entrada.significado)}`];
  if (line(entrada.nota)) lines.push(`Nota: ${line(entrada.nota)}`);
  // A place in an image, or a word alone, has no context to show.
  if (aparicion && aparicion.tipo !== 'imagen' && line(aparicion.prefijo + aparicion.sufijo)) {
    lines.push(`"${line(aparicion.prefijo + aparicion.exacto + aparicion.sufijo)}"`);
  }
  return lines.join('\n');
}

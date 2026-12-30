import type { Sense, SourceId } from '../core/dictionary.ts';

/** One headword of one source with one part of speech, before merging. */
export interface Item {
  headword: string;
  fuente: SourceId;
  categoria?: string;
  acepciones: Sense[];
}

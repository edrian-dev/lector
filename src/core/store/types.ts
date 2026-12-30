// What is saved. One document under one key of chrome.storage.local.

export const STORAGE_KEY = 'lector';

export const ORIGENES = ['glosario', 'expresion', 'diccionario', 'manual'] as const;
export type Origen = (typeof ORIGENES)[number];

export const ESTADOS = ['localizada', 'no-localizada', 'ambigua', 'sin-comprobar'] as const;
export type Estado = (typeof ESTADOS)[number];

/** A term with one meaning. The same term may have several. */
export interface Entrada {
  id: string;
  termino: string;
  /** Headword the meaning was found under, when the book had another form. */
  formaBase: string;
  significado: string;
  nota: string;
  origen: Origen;
  creada: string;
  actualizada: string;
}

/** One place of one chapter where an entry was saved. */
export interface Aparicion {
  id: string;
  entradaId: string;
  pathname: string;
  /** The text as it appears in the book, possibly inflected. */
  exacto: string;
  /** Text of the same block around it, at most CONTEXT_LENGTH characters. */
  prefijo: string;
  sufijo: string;
  fecha: string;
  estado: Estado;
}

export interface Ajustes {
  marcasVisibles: boolean;
}

export interface Stored {
  version: 1;
  entradas: Record<string, Entrada>;
  apariciones: Record<string, Aparicion>;
  ajustes: Ajustes;
}

export const CONTEXT_LENGTH = 32;

export const LIMITS = {
  id: 100,
  termino: 200,
  significado: 2000,
  nota: 2000,
  exacto: 300,
  pathname: 2048,
  fecha: 40,
  entradas: 10_000,
  apariciones: 20_000,
} as const;

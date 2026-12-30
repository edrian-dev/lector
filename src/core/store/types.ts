// What is saved. One document under one key of chrome.storage.local.

import type { Titles } from '../book';
import type { UserTerm } from '../glossary';
import type { ModelSettings } from '../model/settings';
import type { Progreso } from '../review/leitner';
import type { Shortcuts } from '../shortcuts';

export const STORAGE_KEY = 'lector';

export const ORIGENES = ['glosario', 'expresion', 'diccionario', 'manual'] as const;
export type Origen = (typeof ORIGENES)[number];

/** 'sin-ancla' is for places that are never searched for, such as images. */
export const ESTADOS = ['localizada', 'no-localizada', 'ambigua', 'sin-comprobar', 'sin-ancla'] as const;
export type Estado = (typeof ESTADOS)[number];

export const TIPOS = ['texto', 'imagen'] as const;
export type Tipo = (typeof TIPOS)[number];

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
  tipo: Tipo;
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
  atajos: Shortcuts;
  /** The model-assisted sense selection. The API key is stored apart. */
  modelo: ModelSettings;
}

export interface Stored {
  version: 4;
  entradas: Record<string, Entrada>;
  apariciones: Record<string, Aparicion>;
  ajustes: Ajustes;
  /** Kept apart from the packaged glossary, so it survives updates. */
  glosarioUsuario: Record<string, UserTerm>;
  /** Review progress, one per entry, under the id of the entry. */
  repaso: Record<string, Progreso>;
  /** Titles of the chapters with saved words, by pathname. Optional. */
  capitulos: Record<string, Titles>;
}

export const CONTEXT_LENGTH = 32;

export const LIMITS = {
  id: 100,
  // A saved phrase is its own term.
  termino: 300,
  significado: 2000,
  nota: 2000,
  exacto: 300,
  pathname: 2048,
  fecha: 40,
  entradas: 10_000,
  apariciones: 20_000,
  variantes: 30,
  glosario: 5_000,
  // The page title, before it is split.
  titulo: 2048,
} as const;

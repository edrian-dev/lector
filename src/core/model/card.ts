// The vocabulary card a model writes about one word in its sentence. Every
// text in it is plain text, and none of it comes from the dictionary.

export const CATEGORIAS = [
  'sustantivo',
  'verbo',
  'adjetivo',
  'adverbio',
  'pronombre',
  'preposicion',
  'conjuncion',
  'determinante',
  'interjeccion',
  'expresion',
  'verbo-frasal',
  'nombre-propio',
  'abreviatura',
  'otro',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const REGISTROS = ['neutro', 'formal', 'informal', 'tecnico'] as const;
export type Registro = (typeof REGISTROS)[number];

export interface Uso {
  patron: string;
  explicacion: string;
}

export interface Ejemplo {
  en: string;
  es: string;
}

export interface Tarjeta {
  categoria: Categoria;
  registro: Registro;
  pronunciacion: string;
  traduccion: string;
  definicion: string;
  enContexto: string;
  usos: Uso[];
  ejemplos: Ejemplo[];
}

export const CATEGORY_LABELS: Record<Categoria, string> = {
  sustantivo: 'Sustantivo',
  verbo: 'Verbo',
  adjetivo: 'Adjetivo',
  adverbio: 'Adverbio',
  pronombre: 'Pronombre',
  preposicion: 'Preposición',
  conjuncion: 'Conjunción',
  determinante: 'Determinante',
  interjeccion: 'Interjección',
  expresion: 'Expresión',
  'verbo-frasal': 'Verbo frasal',
  'nombre-propio': 'Nombre propio',
  abreviatura: 'Abreviatura',
  otro: 'Otro',
};

/** Empty when there is nothing worth saying. */
export const REGISTER_LABELS: Record<Registro, string> = {
  neutro: '',
  formal: 'Formal',
  informal: 'Informal',
  tecnico: 'Uso técnico',
};

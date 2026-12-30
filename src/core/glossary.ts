// The hand-edited technical glossary. This module is also imported by the
// build script, so it must not have relative value imports.

export interface GlossaryEntry {
  termino: string;
  variantes: string[];
  explicacion: string;
  ejemplo: string;
  revisado: boolean;
  /** Written by the user, over or besides the packaged ones. */
  propio?: boolean;
  nota?: string;
}

/** What the user keeps about a term, by `glossaryKey`. */
export interface UserTerm {
  termino: string;
  variantes: string[];
  explicacion: string;
  ejemplo: string;
  nota: string;
  actualizada: string;
  /** Hides the packaged entry of the same term. */
  oculto?: boolean;
}

export interface Glossary {
  /** Exact match on the term or a variant; never approximate. */
  find(text: string): GlossaryEntry | null;
}

const FIELDS = ['termino', 'variantes', 'explicacion', 'ejemplo', 'revisado'];

/** Case, hyphen and spacing differences do not matter. */
export function glossaryKey(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('\u2019', "'")
    .replace(/[-\u2010\u2011\s]+/g, ' ')
    .trim();
}

export function createGlossary(entries: readonly GlossaryEntry[]): Glossary {
  const index = new Map<string, GlossaryEntry>();
  for (const entry of entries) {
    for (const spelling of [entry.termino, ...entry.variantes]) {
      index.set(glossaryKey(spelling), entry);
    }
  }
  return { find: (text) => index.get(glossaryKey(text)) ?? null };
}

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/**
 * The packaged entries with the user's over them. The user's text wins, their
 * variants are added, and theirs come last so that their spellings win too.
 */
export function mergeGlossary(
  packaged: readonly GlossaryEntry[],
  user: Readonly<Record<string, UserTerm>>,
): GlossaryEntry[] {
  const base = new Map(packaged.map((entry) => [glossaryKey(entry.termino), entry]));
  const kept = packaged.filter((entry) => !Object.hasOwn(user, glossaryKey(entry.termino)));
  const own = Object.entries(user)
    .filter(([, term]) => !term.oculto)
    .sort(([, a], [, b]) => a.actualizada.localeCompare(b.actualizada))
    .map(([key, { termino, variantes, explicacion, ejemplo, nota }]) => ({
      termino,
      variantes: [...new Set([...(base.get(key)?.variantes ?? []), ...variantes])],
      explicacion,
      ejemplo,
      nota,
      revisado: true,
      propio: true,
    }));
  return [...kept, ...own];
}

/** Validates the parsed JSON file and throws on the first problem. */
export function parseGlossary(value: unknown): GlossaryEntry[] {
  if (!Array.isArray(value)) throw new Error('Glossary: the file must hold a list of entries');
  const owners = new Map<string, number>();

  value.forEach((raw: unknown, position) => {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const where = `Glossary entry ${position + 1} (${String(entry['termino'] ?? '?')})`;
    const fail = (problem: string): never => {
      throw new Error(`${where}: ${problem}`);
    };

    const unknown = Object.keys(entry).find((key) => !FIELDS.includes(key));
    if (unknown) fail(`unknown field "${unknown}"`);
    for (const field of ['termino', 'explicacion', 'ejemplo']) {
      if (!isText(entry[field])) fail(`"${field}" must be a non-empty text`);
    }
    const variants = entry['variantes'];
    if (!Array.isArray(variants) || !variants.every(isText)) {
      fail('"variantes" must be a list of non-empty texts');
    }
    if (typeof entry['revisado'] !== 'boolean') fail('"revisado" must be true or false');

    for (const spelling of [entry['termino'] as string, ...(variants as string[])]) {
      const key = glossaryKey(spelling);
      const owner = owners.get(key);
      if (owner !== undefined && owner !== position) {
        fail(`"${spelling}" already belongs to entry ${owner + 1}`);
      }
      owners.set(key, position);
    }
  });

  return value as GlossaryEntry[];
}

// Converts the downloaded sources into data/generated/dictionary.json, the
// single input of the production build. Usage: node scripts/dict-build.mjs
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
// Node strips the types of these modules on import.
import { parseEswiktLine } from '../src/dict-tools/eswikt.ts';
import { computeStats, mergeItems } from '../src/dict-tools/merge.ts';
import { wikdictItems } from '../src/dict-tools/wikdict.ts';
import { SOURCES } from './dict-sources.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'data/generated');
const [wikdictFile = '', eswiktFile = ''] = SOURCES.map(({ file }) =>
  path.join(root, 'data/sources', file),
);

for (const file of [wikdictFile, eswiktFile]) {
  if (!existsSync(file)) {
    console.error(`Missing ${path.relative(root, file)}. Run first: pnpm dict:fetch`);
    process.exit(1);
  }
}

const BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0/';
/** @type {import('../src/core/dictionary.ts').Attribution[]} */
const attributions = [
  {
    id: 'eswikt',
    nombre: 'Wikcionario en español',
    licencia: 'CC BY-SA 4.0',
    licenciaUrl: BY_SA,
    url: 'https://es.wiktionary.org/',
    texto:
      'Definiciones del Wikcionario en español, © sus colaboradores, extraídas con Wiktextract y distribuidas por kaikki.org. Datos modificados: filtrados a entradas inglesas, combinados con otra fuente y convertidos a JSON. Autores en el historial de https://es.wiktionary.org/wiki/PALABRA.',
  },
  {
    id: 'wikdict',
    nombre: 'WikDict',
    licencia: 'CC BY-SA 4.0',
    licenciaUrl: BY_SA,
    url: 'https://www.wikdict.com/',
    texto:
      'Datos del diccionario: WikDict, de Karl Bartel, extraídos de Wiktionary mediante DBnary (Gilles Sérasset). © colaboradores de Wiktionary. Datos modificados: filtrados, combinados con otra fuente y convertidos a JSON. Los autores de cada entrada figuran en el historial de https://en.wiktionary.org/wiki/PALABRA.',
  },
];

const database = new DatabaseSync(wikdictFile, { readOnly: true });
const rows = database
  .prepare(
    'SELECT lexentry, sense, written_rep, trans_list, importance FROM translation ORDER BY rowid',
  )
  .iterate();
const items = wikdictItems(/** @type {any} */ (rows));
database.close();

/** @type {[string, string][]} */
const forms = [];
const lines = createInterface({
  input: createReadStream(eswiktFile).pipe(createGunzip()),
  crlfDelay: Infinity,
});
for await (const line of lines) {
  // Cheap filter: most lines belong to other languages.
  if (!line.includes('"lang_code": "en"')) continue;
  const parsed = parseEswiktLine(line);
  items.push(...parsed.items);
  forms.push(...parsed.forms);
}

const words = mergeItems(items, forms);
const json = JSON.stringify({ fuentes: attributions, palabras: words });
const stats = { ...computeStats(words), bytes: Buffer.byteLength(json) };

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'dictionary.json'), json);
await writeFile(path.join(outDir, 'STATS.json'), `${JSON.stringify(stats, null, 2)}\n`);
console.log(stats);

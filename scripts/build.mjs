// Builds the extension into dist/ (production) or dist-dev/ (with --dev).
// Usage: node scripts/build.mjs [--dev] [--dictionary=<path to a source JSON>]
//        [--glossary=<path>] [--out=<dir>]   (used to imitate an update in tests)
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
// Node strips the types of this module on import; it must stay free of
// non-erasable TypeScript syntax (enforced by `erasableSyntaxOnly`).
import { createManifest } from '../src/manifest.ts';
import { buildShards, parseDictionarySource, SHARD_LIMIT_BYTES } from '../src/core/dictionary.ts';
import { parseGlossary } from '../src/core/glossary.ts';

// Inputs of the packaged dictionary. Development builds stay small, offline and
// deterministic; production uses the file written by scripts/dict-build.mjs.
const DEV_DICTIONARY = 'data/dictionary-dev.json';
const GENERATED_DICTIONARY = 'data/generated/dictionary.json';
const DATA_LICENSE = 'data/LICENSE-DATOS.md';
const GLOSSARY_DEFAULT = 'data/glosario.json';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
/** @param {string} name */
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);

const outDir = path.resolve(root, option('out') ?? (dev ? 'dist-dev' : 'dist'));
const glossaryInput = path.resolve(root, option('glossary') ?? GLOSSARY_DEFAULT);

const flag = option('dictionary');
const dictionaryInput = flag
  ? flag
  : dev
    ? DEV_DICTIONARY
    : GENERATED_DICTIONARY;

if (!existsSync(path.resolve(root, dictionaryInput))) {
  console.error(`Missing dictionary: ${dictionaryInput}`);
  if (dictionaryInput === GENERATED_DICTIONARY) {
    console.error('Run first: pnpm dict:fetch && pnpm dict:build');
  }
  process.exit(1);
}

/** @param {string} file */
const readJson = async (file) => JSON.parse(await readFile(path.resolve(root, file), 'utf8'));

// Both inputs are validated before anything is written.
parseGlossary(await readJson(glossaryInput));
const dictionary = parseDictionarySource(await readJson(dictionaryInput));

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

/** @type {import('esbuild').BuildOptions} */
const common = {
  bundle: true,
  // The worker takes the packaged glossary from the chosen file.
  plugins: [
    {
      name: 'glossary',
      setup: (builder) => {
        builder.onResolve({ filter: /data\/glosario\.json$/ }, () => ({ path: glossaryInput }));
      },
    },
  ],
  platform: 'browser',
  target: 'chrome120',
  // External maps in development, so bundle sizes stay meaningful.
  sourcemap: dev,
  minify: !dev,
  legalComments: 'none',
  logLevel: 'warning',
  define: {
    LECTOR_DEV: String(dev),
    // Development links lead to the local fixture (scripts/serve.mjs).
    LECTOR_READER_ORIGIN: JSON.stringify(dev ? 'http://localhost:5179' : 'https://learning.oreilly.com'),
    // Development builds never reach Anthropic: the local server imitates it.
    LECTOR_API_URL: JSON.stringify(dev ? 'http://localhost:5179/fake-anthropic' : 'https://api.anthropic.com'),
  },
};

await build({
  ...common,
  entryPoints: [path.join(root, 'src/content/main.ts')],
  outfile: path.join(outDir, 'content.js'),
  format: 'iife',
  // It runs in every tab of the site: kept small in development builds too.
  minify: true,
});
await build({
  ...common,
  entryPoints: [path.join(root, 'src/background/main.ts')],
  outfile: path.join(outDir, 'background.js'),
  format: 'esm',
});
await build({
  ...common,
  entryPoints: [path.join(root, 'src/options/main.ts')],
  outfile: path.join(outDir, 'options.js'),
  format: 'iife',
});
await build({
  ...common,
  entryPoints: [path.join(root, 'src/vocab/main.ts')],
  outfile: path.join(outDir, 'vocabulario.js'),
  format: 'iife',
});
const pages = [
  'content/content.css',
  'options/options.html',
  'options/options.css',
  'vocab/vocabulario.html',
  'vocab/vocabulario.css',
];
for (const file of pages) {
  await copyFile(path.join(root, 'src', file), path.join(outDir, path.basename(file)));
}

const dictDir = path.join(outDir, 'dict');
await mkdir(dictDir, { recursive: true });
const { shards, split } = buildShards(dictionary);
/** @type {[string, number][]} */
const sizes = [];
for (const [key, shard] of shards) {
  const json = JSON.stringify(shard);
  // The "s_" prefix avoids names that some systems reserve, such as "con.json".
  await writeFile(path.join(dictDir, `s_${key}.json`), json);
  sizes.push([`s_${key}.json`, Buffer.byteLength(json)]);
}
await writeFile(path.join(dictDir, 'INDEX.json'), JSON.stringify({ split }));
await writeFile(path.join(dictDir, 'ATTRIBUTION.json'), JSON.stringify(dictionary.fuentes));
await copyFile(path.join(root, DATA_LICENSE), path.join(dictDir, 'LICENSE-DATOS.md'));

await writeFile(
  path.join(outDir, 'manifest.json'),
  `${JSON.stringify(createManifest({ dev }), null, 2)}\n`,
);

console.log(`Built ${dev ? 'development' : 'production'} extension in ${path.relative(root, outDir)}/`);

sizes.sort((a, b) => b[1] - a[1]);
const kb = (/** @type {number} */ bytes) => `${(bytes / 1000).toFixed(1)} kB`;
const total = sizes.reduce((sum, [, bytes]) => sum + bytes, 0);
console.log(`Dictionary: ${sizes.length} shards, ${kb(total)} in total, ${split.length} split prefixes`);
console.log(`Largest: ${sizes.slice(0, 3).map(([name, bytes]) => `${name} ${kb(bytes)}`).join(', ')}`);
const heavy = sizes.filter(([, bytes]) => bytes > SHARD_LIMIT_BYTES);
if (heavy.length > 0) console.warn(`Above ${kb(SHARD_LIMIT_BYTES)}: ${heavy.map(([name]) => name).join(', ')}`);

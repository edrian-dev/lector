// Builds the extension into dist/ (production) or dist-dev/ (with --dev).
// Usage: node scripts/build.mjs [--dev] [--dictionary=<path to a source JSON>]
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
// Node strips the types of this module on import; it must stay free of
// non-erasable TypeScript syntax (enforced by `erasableSyntaxOnly`).
import { createManifest } from '../src/manifest.ts';
import { buildShards, parseDictionarySource } from '../src/core/dictionary.ts';
import { parseGlossary } from '../src/core/glossary.ts';

// Input of the packaged dictionary. A converter for the chosen source only has
// to produce a file with this shape and be named here (or passed as a flag).
const DICTIONARY_INPUT = 'data/dictionary-dev.json';
const GLOSSARY_INPUT = 'data/glosario.json';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const outDir = path.join(root, dev ? 'dist-dev' : 'dist');

const flag = process.argv.find((argument) => argument.startsWith('--dictionary='));
const dictionaryInput = flag ? flag.slice('--dictionary='.length) : DICTIONARY_INPUT;

/** @param {string} file */
const readJson = async (file) => JSON.parse(await readFile(path.resolve(root, file), 'utf8'));

// Both inputs are validated before anything is written.
parseGlossary(await readJson(GLOSSARY_INPUT));
const dictionary = parseDictionarySource(await readJson(dictionaryInput));

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

/** @type {import('esbuild').BuildOptions} */
const common = {
  bundle: true,
  platform: 'browser',
  target: 'chrome120',
  // External maps in development, so bundle sizes stay meaningful.
  sourcemap: dev,
  minify: !dev,
  legalComments: 'none',
  logLevel: 'warning',
};

await build({
  ...common,
  entryPoints: [path.join(root, 'src/content/main.ts')],
  outfile: path.join(outDir, 'content.js'),
  format: 'iife',
});
await build({
  ...common,
  entryPoints: [path.join(root, 'src/background/main.ts')],
  outfile: path.join(outDir, 'background.js'),
  format: 'esm',
});
await copyFile(path.join(root, 'src/content/content.css'), path.join(outDir, 'content.css'));

const dictDir = path.join(outDir, 'dict');
await mkdir(dictDir, { recursive: true });
for (const [key, shard] of buildShards(dictionary)) {
  await writeFile(path.join(dictDir, `${key}.json`), JSON.stringify(shard));
}
await writeFile(path.join(dictDir, 'ATTRIBUTION.json'), JSON.stringify(dictionary.atribucion));

await writeFile(
  path.join(outDir, 'manifest.json'),
  `${JSON.stringify(createManifest({ dev }), null, 2)}\n`,
);

console.log(`Built ${dev ? 'development' : 'production'} extension in ${path.relative(root, outDir)}/`);

// Builds the extension into dist/ (production) or dist-dev/ (with --dev).
// Usage: node scripts/build.mjs [--dev]
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
// Node strips the types of this module on import; it must stay free of
// non-erasable TypeScript syntax (enforced by `erasableSyntaxOnly`).
import { createManifest } from '../src/manifest.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const outDir = path.join(root, dev ? 'dist-dev' : 'dist');

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/content/main.ts')],
  outfile: path.join(outDir, 'content.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'chrome120',
  sourcemap: dev ? 'inline' : false,
  minify: !dev,
  legalComments: 'none',
  logLevel: 'warning',
});

await writeFile(
  path.join(outDir, 'manifest.json'),
  `${JSON.stringify(createManifest({ dev }), null, 2)}\n`,
);

console.log(`Built ${dev ? 'development' : 'production'} extension in ${path.relative(root, outDir)}/`);

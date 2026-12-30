// Downloads the two dictionary sources into data/sources/ and records what was
// fetched. Usage: node scripts/dict-fetch.mjs [--force] [--dir=<folder>]
// This runs on the developer's machine only; the extension never downloads.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { SOURCES } from './dict-sources.mjs';


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const flag = process.argv.find((argument) => argument.startsWith('--dir='));
const directory = path.resolve(root, flag ? flag.slice('--dir='.length) : 'data/sources');
const manifestFile = path.join(directory, 'SOURCES.json');

/** @param {string} file */
async function sha256(file) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
}

/** @param {string} url @param {string} target */
async function download(url, target) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`);
  const partial = `${target}.part`;
  try {
    await pipeline(Readable.fromWeb(/** @type {any} */ (response.body)), createWriteStream(partial));
    await rename(partial, target);
  } finally {
    await rm(partial, { force: true });
  }
}

await mkdir(directory, { recursive: true });
/** @type {Record<string, { url: string, fetched: string, bytes: number, sha256: string }>} */
const manifest = existsSync(manifestFile) ? JSON.parse(await readFile(manifestFile, 'utf8')) : {};

for (const { file, url } of SOURCES) {
  const target = path.join(directory, file);
  const downloading = force || !existsSync(target);
  if (downloading) {
    console.log(`Downloading ${url}`);
    await download(url, target);
  }
  const { size, mtime } = await stat(target);
  const digest = await sha256(target);
  const known = manifest[file];
  // A file that was already there keeps the date on which it was written.
  const fetched = !downloading && known?.sha256 === digest ? known.fetched : mtime.toISOString();
  manifest[file] = { url, fetched, bytes: size, sha256: digest };
  console.log(
    `${downloading ? 'Fetched' : 'Kept'} ${file}: ${size} bytes (${(size / 1e6).toFixed(1)} MB), sha256 ${digest}`,
  );
}

await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

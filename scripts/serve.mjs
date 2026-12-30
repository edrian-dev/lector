// Dependency-free static server for the local reader fixture in dev/.
// Usage: node scripts/serve.mjs  ->  http://localhost:5179/reader.html
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAKE_PREFIX, handleFake } from './fake-anthropic.mjs';

const HOST = '127.0.0.1';
// Keep in sync with the development match pattern in src/manifest.ts.
const PORT = 5179;
const devDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dev');

/** @type {Record<string, string>} */
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/**
 * Maps a request path to a file inside dev/, or null when it must not be
 * served. Chapter URLs pushed by the fixture resolve to the reader page so
 * that reloading after "Next chapter" keeps working.
 * @param {string} pathname
 * @returns {string | null}
 */
function resolveFile(pathname) {
  if (pathname === '/' || pathname.startsWith('/library/view/')) {
    return path.join(devDir, 'reader.html');
  }
  const file = path.resolve(devDir, `.${path.posix.normalize(pathname)}`);
  return file.startsWith(devDir + path.sep) ? file : null;
}

const server = createServer(async (request, response) => {
  let file = null;
  try {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', `http://${HOST}`).pathname);
    if (pathname.startsWith(`${FAKE_PREFIX}/`)) {
      await handleFake(request, response, pathname).catch(() => response.writeHead(400).end());
      return;
    }
    file = resolveFile(pathname);
  } catch {
    // Malformed URL: fall through to 404.
  }
  const contentType = file ? CONTENT_TYPES[path.extname(file)] : undefined;
  if (!file || !contentType || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found\n');
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found\n');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Reader fixture: http://localhost:${PORT}/reader.html`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

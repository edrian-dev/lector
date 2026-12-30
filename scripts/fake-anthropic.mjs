// @ts-check
// Stands in for the Anthropic API in development builds and e2e tests, under
// /fake-anthropic. Nothing here reaches the real one. How it behaves depends on
// the key it is sent: one containing "bad" is refused, one containing "flaky"
// hits a limit on the first question only, one containing "slow" is answered
// late, and one containing "mute" does not know the word. It remembers the
// calls so that tests can count them.

/** @typedef {import('@anthropic-ai/sdk/resources/messages').Message} Message */

export const FAKE_PREFIX = '/fake-anthropic';
/** Every translation. It carries markup, which must show as text. */
const TRANSLATION = 'fulgor <b>tenue</b> & breve';

/**
 * An invented card for whatever word was asked about.
 * @param {string} word
 */
const card = (word) => ({
  categoria: 'verbo',
  registro: 'tecnico',
  pronunciacion: '/feɪk/',
  traduccion: TRANSLATION,
  definicion: 'Dar una luz pequeña.',
  enContexto: 'Aquí tiene un sentido inventado.',
  usos: [
    { patron: 'Formas', explicacion: 'verbo regular.' },
    { patron: `${word} + algo`, explicacion: 'lleva objeto directo.' },
  ],
  ejemplos: [
    { en: `We write ${word} on the board.`, es: 'Escribimos la palabra en la pizarra.' },
    { en: 'The lamp stays on all night.', es: 'La lámpara sigue encendida toda la noche.' },
  ],
});

/** @param {any} body */
const wordOf = (body) => JSON.parse(/^Word: (.*)$/m.exec(body.messages[0].content)?.[1] ?? '""');
const SLOW_MS = 1500;

/** @type {{ method: string, path: string, key: string, body: unknown }[]} */
let calls = [];

/**
 * @param {string} model
 * @param {object} output
 * @returns {Message}
 */
const answer = (model, output) => ({
  id: 'msg_fake',
  type: 'message',
  role: 'assistant',
  model,
  content: [{ type: 'text', text: JSON.stringify(output), citations: null }],
  container: null,
  diagnostics: null,
  stop_reason: 'end_turn',
  stop_sequence: null,
  stop_details: null,
  usage: {
    input_tokens: 1,
    output_tokens: 1,
    cache_creation: null,
    cache_creation_input_tokens: null,
    cache_read_input_tokens: null,
    inference_geo: null,
    output_tokens_details: null,
    server_tool_use: null,
    service_tier: null,
    speed: null,
  },
});

/**
 * @param {import('node:http').IncomingMessage} request
 * @returns {Promise<any>}
 */
async function bodyOf(request) {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : null;
}

/**
 * @param {import('node:http').IncomingMessage} request
 * @param {import('node:http').ServerResponse} response
 * @param {string} pathname
 */
export async function handleFake(request, response, pathname) {
  const path = pathname.slice(FAKE_PREFIX.length);
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    // `*` would not cover Authorization, so the request's own list is echoed.
    'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*',
    'access-control-allow-private-network': 'true',
  };
  /** @param {number} status @param {unknown} body */
  const send = (status, body) => {
    response.writeHead(status, {
      ...cors,
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-should-retry': 'false',
    });
    response.end(JSON.stringify(body));
  };

  if (request.method === 'OPTIONS') return void response.writeHead(204, cors).end();
  if (path === '/_calls') return send(200, calls);
  if (path === '/_reset') {
    calls = [];
    return send(200, {});
  }

  const key = String(request.headers['x-api-key'] ?? request.headers.authorization ?? '').replace(/^Bearer /, '');
  const body = await bodyOf(request);
  calls.push({ method: request.method ?? '', path, key, body });

  if (!key || key.includes('bad')) {
    return send(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
  }
  if (key.includes('slow')) await new Promise((done) => setTimeout(done, SLOW_MS));

  if (request.method === 'POST' && path === '/v1/messages') {
    if (key.includes('flaky') && calls.filter((call) => call.path === path).length === 1) {
      return send(429, { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } });
    }
    const written = card(wordOf(body));
    return send(200, answer(body.model, key.includes('mute') ? { ...written, traduccion: '' } : written));
  }
  const model = /^\/v1\/models\/([\w-]+)$/.exec(path)?.[1];
  if (request.method === 'GET' && model) {
    return send(200, { type: 'model', id: model, display_name: model, created_at: '2026-01-01T00:00:00Z' });
  }
  send(404, { type: 'error', error: { type: 'not_found_error', message: 'Not found' } });
}

// The adapter with a stand-in for `fetch`: nothing reaches the network. All
// keys and texts are invented.
// @vitest-environment node
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { createAnthropic, describeError } from '../../src/background/anthropic';
import { ModelError, type CardInput } from '../../src/core/model/port';
import type { Modelo } from '../../src/core/model/settings';

const KEY = 'sk-ant-invented-0000';
const BASE = 'https://api.invalid';

const message = (text: string, stop_reason = 'end_turn') => ({
  id: 'msg_invented',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'text', text, citations: null }],
  stop_reason,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

function setup(body: unknown = message('{}'), status = 200, key: string | null = KEY) {
  const calls: { url: string; headers: Headers; body: any }[] = [];
  const api = createAnthropic({
    apiKey: async () => key,
    baseURL: BASE,
    fetch: async (url, init) => {
      calls.push({
        url: String(url),
        headers: new Headers(init?.headers),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', 'x-should-retry': 'false' },
      });
    },
  });
  return { api, calls };
}

const input = (modelo: Modelo = 'claude-haiku-5-5'): CardInput => ({
  palabra: 'bar',
  oracion: 'The bar hums.',
  modelo,
  signal: new AbortController().signal,
});

const failure = (status: number, type: string, text = 'nope') => ({ type: 'error', error: { type, message: text } });

const written = {
  categoria: 'sustantivo',
  registro: 'neutro',
  pronunciacion: '/bɑː/',
  traduccion: ' barra,\n banco ',
  definicion: 'Un banco de arena.',
  enContexto: 'Aquí es la arena que suena.',
  usos: [{ patron: 'Plural', explicacion: 'bars' }],
  ejemplos: [{ en: 'The bar is low.', es: 'El banco está bajo.' }],
};
const answered = message(JSON.stringify(written));

describe('writer', () => {
  it('asks Haiku for a structured card with thinking off and room for it', async () => {
    const { api, calls } = setup(answered);
    expect(await api.writer(input())).toEqual({ ...written, traduccion: 'barra, banco' });
    const [call] = calls;
    expect(call!.url).toBe(`${BASE}/v1/messages`);
    // This version of the SDK sends an API key as a bearer token.
    expect(call!.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(call!.body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 800,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
    expect(call!.body.messages).toHaveLength(1);
    expect(call!.body.messages[0].content).toContain('Sentence: "The bar hums."');
    expect(JSON.stringify(call!.body)).not.toContain(KEY);
    for (const banned of ['temperature', 'top_p', 'top_k', 'budget_tokens']) {
      expect(JSON.stringify(call!.body)).not.toContain(banned);
    }
  });

  it('sends a schema with every property required and no length keyword', async () => {
    const { api, calls } = setup(answered);
    await api.writer(input());
    const { schema } = calls[0]!.body.output_config.format;
    expect(schema.required).toEqual(Object.keys(written));
    expect(Object.keys(schema.properties)).toEqual(schema.required);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.categoria.enum).toContain('verbo-frasal');
    expect(schema.properties.registro.enum).toEqual(['neutro', 'formal', 'informal', 'tecnico']);
    for (const [list, fields] of [['usos', ['patron', 'explicacion']], ['ejemplos', ['en', 'es']]] as const) {
      expect(schema.properties[list].items).toMatchObject({ required: fields, additionalProperties: false });
    }
    // The API refuses or ignores these; the caps are applied by our own code.
    for (const keyword of ['maxItems', 'minItems', 'maxLength', 'minLength', 'description']) {
      expect(JSON.stringify(schema)).not.toContain(`"${keyword}":`);
    }
  });

  it.each(['claude-sonnet-5-6', 'claude-opus-5-6'] as const)(
    'sends %s no thinking setting, and room to think',
    async (modelo) => {
      const { api, calls } = setup(answered);
      await api.writer(input(modelo));
      expect(calls[0]!.body).toMatchObject({ model: modelo, max_tokens: 2048 });
      expect(calls[0]!.body).not.toHaveProperty('thinking');
    },
  );

  it('has no card for a word the model does not know', async () => {
    const { api } = setup(message(JSON.stringify({ ...written, traduccion: '' })));
    expect(await api.writer(input())).toBeNull();
  });

  it.each([
    ['a refusal', message('', 'refusal')],
    ['a cut answer', message('{"cat', 'max_tokens')],
    ['a cut answer that still reads', message(JSON.stringify(written), 'max_tokens')],
    ['an unmet schema', message(JSON.stringify(written), 'schema_enforcement_failed')],
    ['text that is not JSON', message('destello')],
    ['no content', { ...message(''), content: [] }],
  ])('fails, with no partial card, after %s', async (_name, body) => {
    const { api } = setup(body);
    const error = await api.writer(input()).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(ModelError);
    expect((error as Error).message).toBe('El modelo no dio una respuesta completa.');
  });

  it('fails with a message of its own, never with the key', async () => {
    const { api } = setup(failure(401, 'authentication_error', `bad key ${KEY}`), 401);
    const error = await api.writer(input()).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(ModelError);
    expect((error as Error).message).toBe('Clave inválida o sin permiso.');
  });

  it('does not ask without a key', async () => {
    const { api, calls } = setup(undefined, 200, null);
    await expect(api.writer(input())).rejects.toBeInstanceOf(ModelError);
    expect(calls).toEqual([]);
  });
});

describe('check', () => {
  it('reads the chosen model, which costs nothing', async () => {
    const { api, calls } = setup({ id: 'claude-opus-5-6', type: 'model' });
    await api.check('claude-opus-5-6');
    expect(calls[0]!.url).toBe(`${BASE}/v1/models/claude-opus-5-6`);
    expect(calls[0]!.body).toBeUndefined();
  });

  it.each([
    [403, 'permission_error', 'nope', 'Clave inválida o sin permiso.'],
    [402, 'billing_error', 'nope', 'Sin créditos en la cuenta de Anthropic.'],
    [400, 'invalid_request_error', 'Your credit balance is too low', 'Sin créditos en la cuenta de Anthropic.'],
    [404, 'not_found_error', 'nope', 'El modelo elegido no está disponible para esta clave.'],
    [429, 'rate_limit_error', 'nope', 'Límite de Anthropic alcanzado. Inténtalo más tarde.'],
    [400, 'invalid_request_error', 'nope', 'Anthropic rechazó la consulta.'],
  ])('explains a %i %s (%s)', async (status, type, text, expected) => {
    const { api } = setup(failure(status, type, text), status);
    await expect(api.check('claude-haiku-5-5')).rejects.toThrow(expected);
  });
});

describe('describeError', () => {
  it('reads a lost connection, a timeout and an abort as no connection', () => {
    for (const error of [
      new Anthropic.APIConnectionError({ message: 'down' }),
      new Anthropic.APIConnectionTimeoutError(),
      new Anthropic.APIUserAbortError(),
    ]) {
      expect(describeError(error)).toBe('Sin conexión con el modelo.');
    }
  });

  it('says nothing about what it does not know', () => {
    expect(describeError(new Error(KEY))).toBe('No se pudo consultar al modelo.');
  });
});

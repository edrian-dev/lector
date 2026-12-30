// The adapter with a stand-in for `fetch`: nothing reaches the network. All
// keys and texts are invented.
// @vitest-environment node
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { createAnthropic, describeError } from '../../src/background/anthropic';
import { ChooserError, type ChooserInput } from '../../src/core/model/chooser';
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

function setup(body: unknown = message('{"indice":1}'), status = 200, key: string | null = KEY) {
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

const input = (modelo: Modelo = 'claude-haiku-5-5'): ChooserInput => ({
  palabra: 'bar',
  oracion: 'The bar hums.',
  candidatos: ['barra', 'banco de arena'],
  modelo,
  signal: new AbortController().signal,
});

const failure = (status: number, type: string, text = 'nope') => ({ type: 'error', error: { type, message: text } });

describe('chooser', () => {
  it('asks Haiku for a structured index with thinking off', async () => {
    const { api, calls } = setup();
    expect(await api.chooser(input())).toEqual({ indice: 1 });
    const [call] = calls;
    expect(call!.url).toBe(`${BASE}/v1/messages`);
    // This version of the SDK sends an API key as a bearer token.
    expect(call!.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(call!.body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 64,
      thinking: { type: 'disabled' },
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: { type: 'object', required: ['indice'], additionalProperties: false },
        },
      },
    });
    expect(call!.body.messages).toHaveLength(1);
    expect(call!.body.messages[0].content).toContain('1. banco de arena');
    expect(JSON.stringify(call!.body)).not.toContain(KEY);
    for (const banned of ['temperature', 'top_p', 'top_k', 'budget_tokens']) {
      expect(JSON.stringify(call!.body)).not.toContain(banned);
    }
  });

  it.each(['claude-sonnet-5-6', 'claude-opus-5-6'] as const)(
    'sends %s no thinking setting, and room to think',
    async (modelo) => {
      const { api, calls } = setup();
      await api.chooser(input(modelo));
      expect(calls[0]!.body).toMatchObject({ model: modelo, max_tokens: 2048 });
      expect(calls[0]!.body).not.toHaveProperty('thinking');
    },
  );

  it.each([
    ['-1', message('{"indice":-1}')],
    ['a refusal', message('', 'refusal')],
    ['a cut answer', message('{"ind', 'max_tokens')],
    ['an unmet schema', message('{"indice":0}', 'schema_enforcement_failed')],
    ['text that is not JSON', message('the first one')],
    ['no content', { ...message(''), content: [] }],
  ])('has no suggestion after %s', async (_name, body) => {
    const { api } = setup(body);
    expect(await api.chooser(input())).toEqual({ indice: null });
  });

  it('fails with a message of its own, never with the key', async () => {
    const { api } = setup(failure(401, 'authentication_error', `bad key ${KEY}`), 401);
    const error = await api.chooser(input()).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(ChooserError);
    expect((error as Error).message).toBe('Clave inválida o sin permiso.');
  });

  it('does not ask without a key', async () => {
    const { api, calls } = setup(undefined, 200, null);
    await expect(api.chooser(input())).rejects.toBeInstanceOf(ChooserError);
    expect(calls).toEqual([]);
  });
});

describe('translator', () => {
  const answered = message('{"traduccion":" destello,\\n brillo "}');
  const word = (modelo: Modelo = 'claude-haiku-5-5') => {
    const { candidatos: _none, ...rest } = input(modelo);
    return rest;
  };

  it('asks Haiku for a structured translation with thinking off and some room', async () => {
    const { api, calls } = setup(answered);
    expect(await api.translator(word())).toEqual({ traduccion: 'destello, brillo' });
    const [call] = calls;
    expect(call!.url).toBe(`${BASE}/v1/messages`);
    expect(call!.body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 128,
      thinking: { type: 'disabled' },
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: { type: 'object', required: ['traduccion'], additionalProperties: false },
        },
      },
    });
    expect(call!.body.messages).toHaveLength(1);
    expect(call!.body.messages[0].content).toContain('Sentence: "The bar hums."');
    expect(JSON.stringify(call!.body)).not.toContain(KEY);
    for (const banned of ['temperature', 'top_p', 'top_k', 'budget_tokens']) {
      expect(JSON.stringify(call!.body)).not.toContain(banned);
    }
  });

  it.each(['claude-sonnet-5-6', 'claude-opus-5-6'] as const)('sends %s no thinking setting', async (modelo) => {
    const { api, calls } = setup(answered);
    await api.translator(word(modelo));
    expect(calls[0]!.body).toMatchObject({ model: modelo, max_tokens: 2048 });
    expect(calls[0]!.body).not.toHaveProperty('thinking');
  });

  it.each([
    ['an empty answer', message('{"traduccion":""}')],
    ['a refusal', message('', 'refusal')],
    ['a cut answer', message('{"trad', 'max_tokens')],
    ['an unmet schema', message('{"traduccion":"x"}', 'schema_enforcement_failed')],
    ['text that is not JSON', message('destello')],
    ['no content', { ...message(''), content: [] }],
  ])('has no translation after %s', async (_name, body) => {
    const { api } = setup(body);
    expect(await api.translator(word())).toEqual({ traduccion: null });
  });

  it('fails with the same messages as the chooser', async () => {
    const { api } = setup(failure(429, 'rate_limit_error'), 429);
    await expect(api.translator(word())).rejects.toThrow('Límite de Anthropic alcanzado. Inténtalo más tarde.');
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

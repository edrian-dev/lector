// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createSecretHandler } from '../../src/background/secrets';
import { ChooserError } from '../../src/core/model/chooser';
import { isSecretRequest, isSenseRequest } from '../../src/shared/model-messages';

const KEY = 'sk-ant-invented-9876';

function setup({ check = async () => {}, restricted = Promise.resolve() as Promise<unknown> } = {}) {
  let stored: string | null = null;
  let disabled = 0;
  const handle = createSecretHandler({
    read: async () => stored,
    write: async (key) => {
      stored = key;
    },
    remove: async () => {
      stored = null;
    },
    restricted,
    check,
    disable: async () => {
      disabled += 1;
    },
  });
  return { handle, stored: () => stored, disabled: () => disabled };
}

describe('secret handler', () => {
  it('saves a trimmed key and only ever tells its last four characters', async () => {
    const { handle, stored } = setup();
    expect(await handle({ type: 'secret:status' })).toEqual({ ok: true, presente: false, ultimos4: '' });
    const saved = await handle({ type: 'secret:set', clave: `  ${KEY}\n` });
    expect(saved).toEqual({ ok: true, presente: true, ultimos4: '9876' });
    expect(stored()).toBe(KEY);
    expect(JSON.stringify(await handle({ type: 'secret:status' }))).not.toContain(KEY);
  });

  it('refuses a malformed key, keeping the one it had', async () => {
    const { handle, stored } = setup();
    await handle({ type: 'secret:set', clave: KEY });
    const answer = await handle({ type: 'secret:set', clave: 'two words' });
    expect(answer).toMatchObject({ ok: false });
    expect(JSON.stringify(answer)).not.toContain('two words');
    expect(stored()).toBe(KEY);
  });

  it('stores nothing when content scripts could read it', async () => {
    const restricted = Promise.reject(new Error('unsupported'));
    restricted.catch(() => {});
    const { handle, stored } = setup({ restricted });
    expect(await handle({ type: 'secret:set', clave: KEY })).toMatchObject({ ok: false });
    expect(stored()).toBeNull();
  });

  it('deletes the key and turns the model off', async () => {
    const { handle, stored, disabled } = setup();
    await handle({ type: 'secret:set', clave: KEY });
    expect(await handle({ type: 'secret:clear' })).toEqual({ ok: true, presente: false, ultimos4: '' });
    expect([stored(), disabled()]).toEqual([null, 1]);
  });

  it('checks the saved key and passes on only messages meant for the user', async () => {
    let problem: Error | null = null;
    const { handle } = setup({
      check: async () => {
        if (problem) throw problem;
      },
    });
    expect(await handle({ type: 'secret:test' })).toEqual({ ok: false, error: 'Guarda una clave antes de probarla.' });
    await handle({ type: 'secret:set', clave: KEY });
    expect(await handle({ type: 'secret:test' })).toEqual({ ok: true, presente: true, ultimos4: '9876' });
    problem = new ChooserError('Sin conexión con el modelo.');
    expect(await handle({ type: 'secret:test' })).toEqual({ ok: false, error: 'Sin conexión con el modelo.' });
    problem = new Error(KEY);
    expect(JSON.stringify(await handle({ type: 'secret:test' }))).not.toContain(KEY);
  });
});

describe('model messages', () => {
  const sense = { type: 'sense:suggest', id: 'x', palabra: 'bar', oracion: 'The bar.', offsetInSentence: 4 };

  it('recognises a request for a suggestion', () => {
    expect(isSenseRequest(sense)).toBe(true);
    for (const bad of [null, { ...sense, id: 3 }, { ...sense, palabra: undefined }, { ...sense, type: 'lookup' }]) {
      expect(isSenseRequest(bad)).toBe(false);
    }
  });

  it('recognises the requests reserved to the options page', () => {
    for (const type of ['secret:set', 'secret:clear', 'secret:status', 'secret:test']) {
      expect(isSecretRequest({ type })).toBe(true);
    }
    expect(isSecretRequest({ type: 'secret:read' })).toBe(false);
    expect(isSecretRequest(null)).toBe(false);
  });
});

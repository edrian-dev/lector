// The optional model, against the fake endpoint of scripts/serve.mjs: nothing
// reaches Anthropic. Keys and prose are invented.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { launchReaderBrowser, READER_URL, type LaunchedContext } from './extension';
import { dialogOf, lookUp } from './reader';

const FAKE = 'http://localhost:5179/fake-anthropic';
const KEY = 'sk-ant-invented-e2e-4321';

interface Call {
  method: string;
  path: string;
  key: string;
  body: { model: string; max_tokens: number; thinking?: unknown; messages: { content: string }[] } | null;
}

let browser: LaunchedContext;
let reader: Page;
let options: Page;
let requests: string[];
let errors: string[];

const calls = async (): Promise<Call[]> => (await fetch(`${FAKE}/_calls`)).json() as Promise<Call[]>;

test.beforeEach(async () => {
  await fetch(`${FAKE}/_reset`, { method: 'POST' });
  browser = await launchReaderBrowser({ extension: true });
  requests = [];
  errors = [];
  browser.context.on('request', (request) => requests.push(request.url()));
  browser.context.on('weberror', (error) => errors.push(error.error().message));
  const [worker] = browser.context.serviceWorkers();
  const started = worker ?? (await browser.context.waitForEvent('serviceworker'));
  reader = await browser.context.newPage();
  await reader.goto(READER_URL);
  await reader.locator('#book-content p').first().waitFor();
  options = await browser.context.newPage();
  await options.goto(`${started.url().replace(/background\.js$/, '')}options.html`);
  await expect(options.locator('#key-status')).toHaveText('No hay ninguna clave guardada.');
});

test.afterEach(async () => {
  await browser.close();
  expect(errors).toEqual([]);
  expect(requests.filter((url) => !/^(http:\/\/localhost:5179\/|(blob:)?chrome-extension:\/\/)/.test(url))).toEqual([]);
});

async function saveKey(key: string): Promise<void> {
  await options.getByLabel('Clave de API de Anthropic').fill(key);
  await options.getByRole('button', { name: 'Guardar clave' }).click();
  await expect(options.locator('#model-message')).toHaveText('Clave guardada.');
}

async function enable(key = KEY): Promise<void> {
  await saveKey(key);
  await options.getByLabel('Sugerir la acepción con el modelo').check();
  await expect(options.locator('#model-message')).toHaveText('Modelo activado.');
}

/** Looks a word up in the reader and waits for what the model part ends in. */
async function consult(word: string, estado: string): Promise<void> {
  await reader.bringToFront();
  await lookUp(reader, word);
  await expect(dialogOf(reader)).toHaveAttribute('data-modelo', estado);
}

const suggested = () => dialogOf(reader).locator('.sense.suggested');

test('sends nothing while the model is off, with or without a key', async () => {
  await expect(options.getByLabel('Sugerir la acepción con el modelo')).toBeDisabled();
  await consult('ledger', 'apagado');
  await saveKey(KEY);
  await consult('ledger', 'apagado');
  await expect(suggested()).toHaveCount(0);
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();
  expect(await calls()).toEqual([]);
});

test('marks the suggested sense, and asks only once per word and sentence', async () => {
  await enable();
  await expect(options.getByLabel('Clave de API de Anthropic')).toHaveValue('');
  await expect(options.locator('#key-status')).toHaveText('Clave guardada, termina en 4321.');

  await consult('ledger', 'elegida');
  await expect(suggested()).toHaveCount(1);
  await expect(suggested()).toContainText('libro mayor (contabilidad)');
  await expect(suggested().locator('.suggestion')).toHaveText('Sugerida por el modelo');
  await expect(suggested()).toHaveAccessibleName(/Sugerida por el modelo/);
  await expect(suggested()).toHaveAttribute('aria-checked', 'false');
  await expect(dialogOf(reader).locator('.sense')).toHaveCount(2);
  await expect(dialogOf(reader).locator('.model')).toContainText('Sugerida por el modelo: libro mayor');

  const [call, ...more] = await calls();
  expect(more).toEqual([]);
  expect(call).toMatchObject({ method: 'POST', path: '/v1/messages', key: KEY });
  expect(call!.body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 64, thinking: { type: 'disabled' } });
  expect(call!.body!.messages[0]!.content).toContain('Word: "ledger"');
  expect(JSON.stringify(call!.body)).not.toContain(KEY);

  await consult('ledger', 'elegida');
  await expect(suggested()).toHaveCount(1);
  expect(await calls()).toHaveLength(1);

  await expect(options.locator('#cache-count')).toHaveText('Respuestas en la caché: 1.');
  await options.getByRole('button', { name: 'Vaciar caché del modelo' }).click();
  await expect(options.locator('#cache-count')).toHaveText('Respuestas en la caché: 0.');
  await consult('ledger', 'elegida');
  expect(await calls()).toHaveLength(2);
});

test('sends another model no thinking setting', async () => {
  await enable();
  await options.getByLabel('Modelo', { exact: true }).selectOption('claude-sonnet-5-6');
  await expect(options.locator('#model-message')).toHaveText('Modelo guardado.');
  await consult('ledger', 'elegida');
  const [call] = await calls();
  expect(call!.body).toMatchObject({ model: 'claude-sonnet-5-6', max_tokens: 2048 });
  expect(call!.body).not.toHaveProperty('thinking');
});

test('does not ask about a glossary term or a word with one sense', async () => {
  await enable();
  await consult('trade-off', 'omitido');
  await consult('harbour', 'omitido');
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();
  expect(await calls()).toEqual([]);
});

test('says there is a wait, and drops an answer that arrives for another word', async () => {
  await enable('sk-ant-invented-slow-0001');
  await reader.bringToFront();
  await lookUp(reader, 'ledger');
  await expect(dialogOf(reader).locator('.model')).toHaveText('Consultando al modelo…');
  await expect(dialogOf(reader).locator('.model')).toHaveAttribute('aria-live', 'polite');

  await consult('harbour', 'omitido');
  await reader.waitForTimeout(2500);
  await expect(dialogOf(reader)).toHaveAttribute('data-modelo', 'omitido');
  await expect(suggested()).toHaveCount(0);
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();

  // The late answer was kept, so there is nothing to wait for now.
  await consult('ledger', 'elegida');
  expect(await calls()).toHaveLength(1);
});

test('reports a refused key discreetly and leaves the tooltip usable', async () => {
  await enable('sk-ant-invented-bad-0002');
  await options.getByRole('button', { name: 'Probar clave' }).click();
  await expect(options.locator('#model-message')).toHaveText('Clave inválida o sin permiso.');

  await consult('ledger', 'error');
  await expect(dialogOf(reader).locator('.model')).toHaveText('Clave inválida o sin permiso.');
  await expect(suggested()).toHaveCount(0);
  await dialogOf(reader).getByRole('radio', { name: /libro de registro/ }).click();
  await dialogOf(reader).getByRole('button', { name: 'Guardar palabra' }).click();
  await expect(dialogOf(reader).getByLabel('Significado')).toHaveValue('libro de registro');
});

const NO_RESULT = 'Sin resultados para «zyglow». No hay entrada en el glosario ni en el diccionario.';
const translation = () => dialogOf(reader).locator('[data-origen="modelo"]');

test('translates a word found nowhere, saying the model wrote it, and asks once', async () => {
  await enable();
  await consult('zyglow', 'traducida');
  await expect(dialogOf(reader).locator('.empty')).toHaveText(NO_RESULT);
  await expect(translation().locator('.origin')).toHaveText('Traducción del modelo');
  await expect(translation().locator('.note')).toHaveText('Generada por el modelo, no viene del diccionario.');
  await expect(translation().locator('.sense')).toHaveText('fulgor <b>tenue</b> & breve');
  await expect(translation().locator('b')).toHaveCount(0);
  await expect(dialogOf(reader).locator('.model')).toContainText('Traducción del modelo: fulgor');

  const [call, ...more] = await calls();
  expect(more).toEqual([]);
  expect(call!.body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 128, thinking: { type: 'disabled' } });
  expect(call!.body!.messages[0]!.content).toContain('Word: "zyglow"');
  expect(JSON.stringify(call!.body)).not.toContain(KEY);

  await consult('zyglow', 'traducida');
  await expect(translation()).toHaveCount(1);
  expect(await calls()).toHaveLength(1);
  await expect(options.locator('#cache-count')).toHaveText('Respuestas en la caché: 1.');

  // It can be saved, as a meaning of the reader's own.
  await translation().locator('.sense').click();
  await dialogOf(reader).getByRole('button', { name: 'Guardar palabra' }).click();
  await expect(dialogOf(reader).getByLabel('Significado')).toHaveValue('fulgor <b>tenue</b> & breve');
  await dialogOf(reader).getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogOf(reader).locator('.saved-item .meaning')).toHaveText('fulgor <b>tenue</b> & breve');
  await options.bringToFront();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(Object.values(file.entradas)).toMatchObject([{ termino: 'zyglow', formaBase: '', origen: 'manual' }]);
});

test('leaves a word found nowhere as before while the model is off', async () => {
  await saveKey(KEY);
  await consult('zyglow', 'apagado');
  await expect(dialogOf(reader).locator('.empty')).toHaveText(NO_RESULT);
  await expect(dialogOf(reader).locator('section')).toHaveCount(0);
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();
  expect(await calls()).toEqual([]);
});

test('translates a word whose dictionary senses do not fit, above them', async () => {
  await enable('sk-ant-invented-unfit-0005');
  await consult('ledger', 'traducida');
  await expect(suggested()).toHaveCount(0);
  await expect(translation().locator('.discarded')).toHaveText(
    'Ninguna acepción del diccionario encaja en esta oración.',
  );
  await expect(translation().locator('.sense')).toHaveText('fulgor <b>tenue</b> & breve');
  // The senses stay, below what the model wrote.
  await expect(dialogOf(reader).locator('.results > section').first()).toHaveAttribute('data-origen', 'modelo');
  await expect(dialogOf(reader).locator('.sense')).toHaveCount(3);
  expect(await calls()).toHaveLength(2);

  await consult('ledger', 'traducida');
  expect(await calls()).toHaveLength(2);
});

test('adds nothing when the model knows no translation', async () => {
  await enable('sk-ant-invented-mute-0003');
  await consult('zyglow', 'sin-eleccion');
  await expect(dialogOf(reader).locator('.empty')).toHaveText(NO_RESULT);
  await expect(dialogOf(reader).locator('section')).toHaveCount(0);
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();
  expect(await calls()).toHaveLength(1);
});

test('reports a failed translation discreetly', async () => {
  await enable('sk-ant-invented-bad-0004');
  await consult('zyglow', 'error');
  await expect(dialogOf(reader).locator('.empty')).toHaveText(NO_RESULT);
  await expect(dialogOf(reader).locator('.model')).toHaveText('Clave inválida o sin permiso.');
  await expect(translation()).toHaveCount(0);
});

test('tests a good key for free and deletes it', async () => {
  await enable();
  await options.getByRole('button', { name: 'Probar clave' }).click();
  await expect(options.locator('#model-message')).toHaveText('La clave funciona.');
  expect(await calls()).toMatchObject([{ method: 'GET', path: '/v1/models/claude-haiku-5-5', key: KEY }]);

  await options.getByRole('button', { name: 'Borrar clave' }).click();
  await expect(options.locator('#key-status')).toHaveText('No hay ninguna clave guardada.');
  await expect(options.getByLabel('Sugerir la acepción con el modelo')).not.toBeChecked();
  await expect(options.getByLabel('Sugerir la acepción con el modelo')).toBeDisabled();
  await consult('ledger', 'apagado');
  expect(await calls()).toHaveLength(1);
});

test('keeps the key from the page and from the content script', async () => {
  await enable();
  const cdp = await browser.context.newCDPSession(reader);
  const worlds: { id: number; name: string; auxData?: { type?: string } }[] = [];
  cdp.on('Runtime.executionContextCreated', ({ context }) => worlds.push(context as (typeof worlds)[number]));
  await cdp.send('Runtime.enable');
  await expect.poll(() => worlds.some((world) => world.name === 'Lector (dev)')).toBe(true);
  const contextId = worlds.find((world) => world.name === 'Lector (dev)')!.id;
  const inContentScript = async (expression: string): Promise<string> => {
    const { result } = await cdp.send('Runtime.evaluate', {
      contextId,
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return String(result.value);
  };
  const outcome = '.then((value) => `got ${JSON.stringify(value)}`, (error) => `refused: ${error.message}`)';

  expect(await inContentScript(`chrome.storage.local.get(null)${outcome}`)).toMatch(/^refused: .*not allowed/);
  for (const message of ["{ type: 'secret:status' }", "{ type: 'secret:set', clave: 'planted' }", "{ type: 'secret:clear' }"]) {
    expect(await inContentScript(`chrome.runtime.sendMessage(${message})${outcome}`)).not.toContain('ultimos4');
  }
  expect(await reader.evaluate(() => typeof (globalThis as { chrome?: { storage?: unknown } }).chrome?.storage)).toBe(
    'undefined',
  );

  await options.reload();
  await expect(options.locator('#key-status')).toHaveText('Clave guardada, termina en 4321.');
});

test('leaves the key and the cache out of the export', async () => {
  await enable();
  await consult('ledger', 'elegida');
  await options.bringToFront();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await readFile(await (await download).path(), 'utf8');
  expect(file).not.toContain(KEY);
  expect(file).not.toContain('cache');
  expect(JSON.parse(file).ajustes.modelo).toEqual({ activo: true, modelo: 'claude-haiku-5-5' });
});

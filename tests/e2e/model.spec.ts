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
  await options.getByLabel('Explicar cada palabra con el modelo').check();
  await expect(options.locator('#model-message')).toHaveText('Modelo activado.');
}

/** Looks a word up in the reader and waits for what the model part ends in. */
async function consult(word: string, estado: string): Promise<void> {
  await reader.bringToFront();
  await lookUp(reader, word);
  await expect(dialogOf(reader)).toHaveAttribute('data-modelo', estado);
}

const cardOf = () => dialogOf(reader).locator('.vocab-card');
const toggle = () => dialogOf(reader).locator('.toggle');
const sense = () => dialogOf(reader).getByRole('radio', { name: /libro de registro/ });
const save = () => dialogOf(reader).getByRole('button', { name: 'Guardar palabra' });
const meaning = () => dialogOf(reader).getByLabel('Significado');
const WRITTEN = 'fulgor <b>tenue</b> & breve';

/** The dictionary view exactly as it is without a model. */
async function expectDictionaryView(): Promise<void> {
  await expect(dialogOf(reader).locator('.sentence')).toBeVisible();
  await expect(sense()).toBeVisible();
  await expect(cardOf()).toHaveCount(0);
  await expect(toggle()).toHaveCount(0);
  await expect(dialogOf(reader)).not.toHaveAttribute('data-vista');
  await expect(dialogOf(reader).locator('.actions').getByRole('button', { name: 'Guardar palabra' })).toBeVisible();
}

test('sends nothing while the model is off, and shows the dictionary view as before', async () => {
  await expect(options.getByLabel('Explicar cada palabra con el modelo')).toBeDisabled();
  await consult('ledger', 'apagado');
  await expect(dialogOf(reader)).toHaveAttribute('data-motivo', 'desactivado');
  await saveKey(KEY);
  await consult('ledger', 'apagado');
  await expect(dialogOf(reader)).toHaveAttribute('data-motivo', 'desactivado');
  await expectDictionaryView();
  await expect(dialogOf(reader).locator('.model')).toBeEmpty();
  expect(await calls()).toEqual([]);
});

test('shows the card of the word with all its sections, as text', async () => {
  await enable();
  await expect(options.getByLabel('Clave de API de Anthropic')).toHaveValue('');
  await expect(options.locator('#key-status')).toHaveText('Clave guardada, termina en 4321.');

  await consult('ledger', 'tarjeta');
  const dialog = dialogOf(reader);
  await expect(dialog.locator('header h2')).toHaveText('ledger');
  await expect(dialog.locator('header .pronunciation')).toHaveText('/feɪk/');
  await expect(dialog.locator('header .chip')).toHaveText(['Verbo', 'Uso técnico']);
  await expect(cardOf().locator('.translation')).toHaveText(WRITTEN);
  await expect(cardOf().locator('b')).toHaveCount(0);
  await expect(cardOf().locator('.definition')).toHaveText('Dar una luz pequeña.');
  await expect(cardOf().locator('h3')).toHaveText(['En esta oración', 'Cómo se usa', 'Ejemplos']);
  await expect(cardOf().locator('.excerpt mark')).toHaveText('ledger');
  await expect(cardOf().locator('.in-context')).toHaveText('Aquí tiene un sentido inventado.');
  await expect(cardOf().locator('.use').nth(1)).toHaveText('ledger + algo · lleva objeto directo.');
  await expect(cardOf().locator('.example strong')).toHaveText(['ledger']);
  await expect(cardOf().locator('.generated')).toHaveText(
    'Explicación generada por el modelo, no viene del diccionario.',
  );
  await expect(dialog.locator('.model')).toContainText('Explicación del modelo: fulgor');
  // Only the card: the dictionary waits behind its button.
  await expect(sense()).toBeHidden();
  await expect(dialog.locator('.sentence')).toBeHidden();
  await expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle()).toHaveText('Ver diccionario');

  const [call, ...more] = await calls();
  expect(more).toEqual([]);
  expect(call).toMatchObject({ method: 'POST', path: '/v1/messages', key: KEY });
  expect(call!.body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 800, thinking: { type: 'disabled' } });
  expect(call!.body!.messages[0]!.content).toContain('Word: "ledger"');
  // The dictionary senses are not sent.
  expect(JSON.stringify(call!.body)).not.toContain('libro');
  expect(JSON.stringify(call!.body)).not.toContain(KEY);
});

test('asks only once per word and sentence', async () => {
  await enable();
  await consult('ledger', 'tarjeta');
  await consult('ledger', 'tarjeta');
  await expect(cardOf().locator('.translation')).toHaveText(WRITTEN);
  expect(await calls()).toHaveLength(1);

  await expect(options.locator('#cache-count')).toHaveText('Respuestas en la caché: 1.');
  await options.getByRole('button', { name: 'Vaciar caché del modelo' }).click();
  await expect(options.locator('#cache-count')).toHaveText('Respuestas en la caché: 0.');
  await consult('ledger', 'tarjeta');
  expect(await calls()).toHaveLength(2);
});

test('sends another model no thinking setting', async () => {
  await enable();
  await options.getByLabel('Modelo', { exact: true }).selectOption('claude-sonnet-5-6');
  await expect(options.locator('#model-message')).toHaveText('Modelo guardado.');
  await consult('ledger', 'tarjeta');
  const [call] = await calls();
  expect(call!.body).toMatchObject({ model: 'claude-sonnet-5-6', max_tokens: 2048 });
  expect(call!.body).not.toHaveProperty('thinking');
});

test('asks about every word: a glossary term, a single sense and one found nowhere', async () => {
  await enable();
  await consult('trade-off', 'tarjeta');
  await consult('harbour', 'tarjeta');
  await consult('zyglow', 'tarjeta');
  expect(await calls()).toHaveLength(3);
});

test('opens and closes the dictionary from the keyboard, and saves a chosen sense', async () => {
  await enable();
  await consult('ledger', 'tarjeta');
  // Close, save, dictionary: the order they are read in.
  await reader.keyboard.press('Tab');
  await expect(dialogOf(reader).getByRole('button', { name: 'Cerrar' })).toBeFocused();
  await reader.keyboard.press('Tab');
  await expect(save()).toBeFocused();
  await reader.keyboard.press('Tab');
  await expect(toggle()).toBeFocused();
  await reader.keyboard.press('Enter');
  await expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle()).toHaveText('Ocultar diccionario');
  await expect(toggle()).toBeFocused();
  await expect(sense()).toBeVisible();
  await expect(cardOf()).toBeVisible();
  await reader.keyboard.press('Space');
  await expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  await expect(sense()).toBeHidden();
  await reader.keyboard.press('Enter');

  await sense().click();
  await save().click();
  await expect(meaning()).toHaveValue('libro de registro');
  await reader.keyboard.press('Escape');
  await reader.keyboard.press('Escape');
  await expect(dialogOf(reader)).toHaveCount(0);
});

test('saves the translation of the card as the meaning, as one of the reader’s own', async () => {
  await enable();
  await consult('zyglow', 'tarjeta');
  await cardOf().getByRole('button', { name: 'Guardar palabra' }).click();
  await expect(meaning()).toHaveValue(WRITTEN);
  await dialogOf(reader).getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogOf(reader).locator('.saved-item .meaning')).toHaveText(WRITTEN);
  await expect(cardOf().getByRole('button', { name: 'Guardar otro significado' })).toBeVisible();

  await options.bringToFront();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(Object.values(file.entradas)).toMatchObject([{ termino: 'zyglow', formaBase: '', origen: 'manual' }]);
});

test('shows a skeleton while it waits, and drops an answer that arrives for another word', async () => {
  await enable('sk-ant-invented-slow-0001');
  await reader.bringToFront();
  await lookUp(reader, 'ledger');
  await expect(dialogOf(reader).getByRole('status').filter({ hasText: 'Consultando al modelo…' })).toBeVisible();
  await expect(dialogOf(reader).locator('.skeleton')).toBeVisible();
  await expect(dialogOf(reader).locator('header h2')).toHaveText('ledger');
  await expect(sense()).toBeHidden();
  // The dictionary is already there for whoever does not want to wait.
  await toggle().click();
  await expect(sense()).toBeVisible();

  await lookUp(reader, 'harbour');
  await expect(dialogOf(reader)).toHaveAttribute('data-modelo', 'tarjeta');
  await reader.waitForTimeout(500);
  await expect(dialogOf(reader).locator('header h2')).toHaveText('harbour');
  await expect(cardOf().locator('.excerpt mark')).toHaveText('harbour');
  await expect(dialogOf(reader).locator('.skeleton')).toHaveCount(0);

  // The late answer was kept, so there is nothing to wait for now.
  await consult('ledger', 'tarjeta');
  expect(await calls()).toHaveLength(2);
});

test('reports a failure with the dictionary open, and asks again on demand', async () => {
  await enable('sk-ant-invented-flaky-0006');
  await consult('ledger', 'error');
  const alert = dialogOf(reader).getByRole('alert').filter({ hasText: 'No se pudo consultar al modelo' });
  await expect(alert).toContainText('Límite de Anthropic alcanzado. Inténtalo más tarde.');
  await expect(sense()).toBeVisible();
  await expect(toggle()).toHaveAttribute('aria-expanded', 'true');

  await dialogOf(reader).getByRole('button', { name: 'Reintentar' }).click();
  await expect(dialogOf(reader)).toHaveAttribute('data-modelo', 'tarjeta');
  await expect(cardOf()).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(sense()).toBeHidden();
  expect(await calls()).toHaveLength(2);
});

test('reports a refused key and leaves the dictionary usable', async () => {
  await enable('sk-ant-invented-bad-0002');
  await options.getByRole('button', { name: 'Probar clave' }).click();
  await expect(options.locator('#model-message')).toHaveText('Clave inválida o sin permiso.');

  await consult('ledger', 'error');
  await expect(dialogOf(reader).locator('.failure-detail')).toHaveText('Clave inválida o sin permiso.');
  await sense().click();
  await save().click();
  await expect(meaning()).toHaveValue('libro de registro');
});

test('says the model does not know the word, with the dictionary open', async () => {
  await enable('sk-ant-invented-mute-0003');
  await consult('ledger', 'sin-tarjeta');
  await expect(dialogOf(reader).locator('.model')).toHaveText('El modelo no reconoce esta palabra.');
  await expect(cardOf()).toHaveCount(0);
  await expect(dialogOf(reader).locator('.sentence')).toBeVisible();
  await expect(sense()).toBeVisible();
  await expect(dialogOf(reader).locator('.actions').getByRole('button', { name: 'Guardar palabra' })).toBeVisible();

  // "No card" is remembered too.
  await consult('ledger', 'sin-tarjeta');
  expect(await calls()).toHaveLength(1);
});

test('takes the colours of a dark page, and stays inside a narrow viewport', async () => {
  await enable();
  await consult('ledger', 'tarjeta');
  const dialog = dialogOf(reader);
  await expect(dialog).toHaveAttribute('data-theme', 'light');
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  expect((await dialog.boundingBox())!.width).toBe(400);

  await reader.keyboard.press('Escape');
  await reader.locator('#toggle-theme').click();
  await consult('ledger', 'tarjeta');
  await expect(dialog).toHaveAttribute('data-theme', 'dark');
  await expect(dialog).toHaveCSS('background-color', 'rgb(28, 31, 38)');
  await expect(dialog.locator('.category-chip')).toHaveCSS('background-color', 'rgb(43, 50, 102)');
  await expect(cardOf().getByRole('button', { name: 'Guardar palabra' })).toHaveCSS(
    'background-color',
    'rgb(183, 192, 255)',
  );

  await reader.setViewportSize({ width: 340, height: 560 });
  await consult('ledger', 'tarjeta');
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(340);
  expect(box.y + box.height).toBeLessThanOrEqual(560);
});

test('tests a good key for free and deletes it', async () => {
  await enable();
  await options.getByRole('button', { name: 'Probar clave' }).click();
  await expect(options.locator('#model-message')).toHaveText('La clave funciona.');
  expect(await calls()).toMatchObject([{ method: 'GET', path: '/v1/models/claude-haiku-5-5', key: KEY }]);

  await options.getByRole('button', { name: 'Borrar clave' }).click();
  await expect(options.locator('#key-status')).toHaveText('No hay ninguna clave guardada.');
  await expect(options.getByLabel('Explicar cada palabra con el modelo')).not.toBeChecked();
  await expect(options.getByLabel('Explicar cada palabra con el modelo')).toBeDisabled();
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
  await consult('ledger', 'tarjeta');
  await options.bringToFront();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await readFile(await (await download).path(), 'utf8');
  expect(file).not.toContain(KEY);
  expect(file).not.toContain('cache');
  expect(JSON.parse(file).ajustes.modelo).toEqual({ activo: true, modelo: 'claude-haiku-5-5' });
});

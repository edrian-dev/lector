// Phrases, the user's glossary, "Copiar nota", manual search and shortcuts.
// All fixture prose is invented.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page, type Worker } from '@playwright/test';
import { formatNote } from '../../src/core/note';
import { launchReaderBrowser, READER_URL } from './extension';
import { charPoint, closeReader, dialogOf, lookUp, openReader, type Reader } from './reader';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let reader: Reader;
let page: Page;
let worker: Worker;
let errors: string[];

const workerOf = async (context: Reader['browser']['context']): Promise<Worker> =>
  context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');

test.beforeEach(async () => {
  reader = await openReader();
  page = reader.page;
  const context = reader.browser.context;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  worker = await workerOf(context);
  errors = [];
  context.on('weberror', (error) => errors.push(error.error().message));
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(async () => {
  expect(errors).toEqual([]);
  reader.requests = reader.requests.filter((url) => !url.startsWith('blob:chrome-extension://'));
  await closeReader(reader);
});

interface StoredShape {
  version: number;
  entradas: Record<string, { termino: string; significado: string; nota: string; origen: string }>;
  apariciones: Record<
    string,
    { tipo: string; exacto: string; prefijo: string; sufijo: string; estado: string; pathname: string }
  >;
  ajustes: { marcasVisibles: boolean; atajos: Record<string, { code: string }> };
  glosarioUsuario: Record<string, { explicacion: string; oculto?: boolean }>;
}

const storedData = (): Promise<StoredShape | undefined> =>
  worker.evaluate(async () => (await chrome.storage.local.get('lector'))['lector'] as never);

const bookHtml = () => page.evaluate(() => document.getElementById('book-content')!.outerHTML);
const painted = () =>
  page.evaluate(() =>
    [...((CSS.highlights.get('lector-guardada') as unknown as Set<Range> | undefined) ?? [])]
      .filter((range) => !range.collapsed)
      .map((range) => range.toString())
      .sort(),
  );

const phraseDialog = () => page.locator('#lector-root [role="dialog"][data-kind="frase"]');
const searchDialog = () => page.locator('#lector-root [role="dialog"][data-kind="busqueda"]');
const menu = () => page.locator('[data-testid="annotatable-add-popup"]');
const pressPhrase = () => page.keyboard.press('Alt+Shift+KeyL');

/** Selects from the start of `from` to the end of `to`, as a mouse would. */
async function select(from: string, to: string, scope = '#book-content p'): Promise<void> {
  await page.keyboard.press('Escape');
  const start = await charPoint(page, from, 0, scope);
  const startScroll = await page.evaluate(() => scrollY);
  const end = await charPoint(page, to, to.length - 1, scope);
  const shift = (await page.evaluate(() => scrollY)) - startScroll;
  const box = await page.evaluate(() => innerHeight);
  expect(start.y - shift).toBeGreaterThan(40);
  expect(end.y).toBeLessThan(box);
  await page.mouse.move(start.x - 4, start.y - shift);
  await page.mouse.down();
  await page.mouse.move(end.x + 4, end.y, { steps: 6 });
  await page.mouse.up();
}

const selectionState = () =>
  page.evaluate(() => {
    const selection = getSelection()!;
    const where = (node: Node | null, offset: number) =>
      `${node?.parentElement?.textContent?.slice(0, 20)}|${node?.textContent}|${offset}`;
    return {
      text: selection.toString(),
      anchor: where(selection.anchorNode, selection.anchorOffset),
      focus: where(selection.focusNode, selection.focusOffset),
    };
  });

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** The tooltip covers neither the selection nor the reader's menu. */
async function expectClear(): Promise<void> {
  const box = (await phraseDialog().boundingBox())!;
  const tooltip = { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
  const others = await page.evaluate(() => {
    const plain = ({ left, top, right, bottom }: DOMRect) => ({ left, top, right, bottom });
    return [
      ...[...getSelection()!.getRangeAt(0).getClientRects()].map(plain),
      plain(document.querySelector('[data-testid="annotatable-add-popup"]')!.getBoundingClientRect()),
    ];
  });
  expect(others.length).toBeGreaterThan(1);
  for (const rect of others) expect(overlaps(tooltip, rect), JSON.stringify({ tooltip, rect })).toBe(false);
  const view = page.viewportSize()!;
  expect(tooltip.left).toBeGreaterThanOrEqual(0);
  expect(tooltip.top).toBeGreaterThanOrEqual(0);
  expect(tooltip.right).toBeLessThanOrEqual(view.width);
  expect(tooltip.bottom).toBeLessThanOrEqual(view.height);
}

async function savePhrase(meaning: string, note = ''): Promise<void> {
  const dialog = phraseDialog();
  await dialog.getByLabel('Mi significado').fill(meaning);
  if (note) await dialog.getByLabel('Nota (opcional)').fill(note);
  await dialog.getByRole('button', { name: 'Guardar frase' }).click();
  await expect(dialog.locator('.saved-item').filter({ hasText: meaning })).toBeVisible();
}

async function openVocabulary(): Promise<Page> {
  const words = await reader.browser.context.newPage();
  words.on('pageerror', (error) => errors.push(error.message));
  await words.goto(worker.url().replace(/background\.js$/, 'vocabulario.html'));
  return words;
}

async function openOptions(): Promise<Page> {
  const options = await reader.browser.context.newPage();
  options.on('pageerror', (error) => errors.push(error.message));
  await options.goto(worker.url().replace(/background\.js$/, 'options.html'));
  return options;
}

const clipboard = (target: Page) => target.evaluate(() => navigator.clipboard.readText());

test('looks up a selected phrase without covering or changing anything', async () => {
  // Twice: the second one wraps across the <em> and <strong> paragraph.
  await page.locator('#simulate-native-highlight').click();
  await page.locator('#simulate-native-highlight').click();
  await expect(page.locator('#book-content span.orm-annotation-highlight')).toHaveCount(2);
  await select('careful', 'twice');
  await expect(menu()).toHaveCount(1);
  const before = await selectionState();
  const html = await bookHtml();
  expect(before.text).toContain('slowly and checks each figure twice');

  await pressPhrase();
  const dialog = phraseDialog();
  await expect(dialog).toHaveAttribute('data-estado', 'listo');
  await expect(dialog.locator('h2')).toHaveText('careful keeper writes slowly and checks each figure twice');
  await expect(dialog).toContainText('Lector no traduce frases automáticamente');
  await expect(dialog.locator('summary').filter({ hasText: 'keeper' })).toContainText('guardián');
  await expect(dialog.locator('summary').filter({ hasText: /^and/ })).toBeHidden();
  await dialog.getByRole('button', { name: /Mostrar palabras comunes/ }).click();
  await expect(dialog.getByText('and', { exact: true })).toBeVisible();
  await dialog.locator('summary').filter({ hasText: 'slowly' }).click();

  expect(await selectionState()).toEqual(before);
  await expect(menu()).toHaveCount(1);
  await expectClear();
  expect(await bookHtml()).toBe(html);

  // Without the menu a band below the selection is still left free.
  await page.keyboard.press('Escape');
  await select('carried', 'plan');
  await page.evaluate(() => document.querySelector('[data-testid="annotatable-add-popup"]')!.remove());
  await pressPhrase();
  await expect(phraseDialog().locator('summary').filter({ hasText: 'carry out' })).toContainText('llevar');
  const bottom = await page.evaluate(() => getSelection()!.getRangeAt(0).getBoundingClientRect().bottom);
  const box = (await phraseDialog().boundingBox())!;
  const beside = box.y >= bottom + 60 || box.y + box.height <= bottom;
  expect(beside, `tooltip ${box.y}..${box.y + box.height}, selection ends ${bottom}`).toBe(true);
});

test('keeps the tooltip clear near the top and in a small viewport', async () => {
  await select('Every', 'tides');
  await page.evaluate(() => scrollBy(0, getSelection()!.getRangeAt(0).getBoundingClientRect().top - 70));
  await pressPhrase();
  await expect(phraseDialog()).toHaveAttribute('data-estado', 'listo');
  await expectClear();

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 700, height: 600 });
  await select('Two crews', 'the plan');
  await pressPhrase();
  await expect(phraseDialog()).toHaveAttribute('data-estado', 'listo');
  await expectClear();
});

test('does nothing without a selection, and moves focus on a second press', async () => {
  const prevented = () =>
    page.evaluate(
      () =>
        new Promise<boolean>((done) => {
          window.addEventListener('keydown', function seen(event) {
            if (event.code !== 'KeyL') return;
            window.removeEventListener('keydown', seen);
            done(event.defaultPrevented);
          });
        }),
    );
  let answer = prevented();
  await page.waitForTimeout(50);
  await pressPhrase();
  expect(await answer).toBe(false);
  await expect(dialogOf(page)).toHaveCount(0);

  await select('Two', 'crews');
  answer = prevented();
  await page.waitForTimeout(50);
  await pressPhrase();
  expect(await answer).toBe(true);
  await expect(phraseDialog()).toBeFocused();
  await page.keyboard.press('Tab');
  await pressPhrase();
  await expect(phraseDialog()).toBeFocused();
  await expect(dialogOf(page)).toHaveCount(1);
});

test('refuses a selection across paragraphs', async () => {
  await select('Two crews', 'At noon');
  await pressPhrase();
  await expect(phraseDialog().getByRole('alert')).toContainText('varios párrafos');
  await expect(phraseDialog().getByLabel('Mi significado')).toHaveCount(0);
  await expect(phraseDialog().getByRole('button', { name: 'Guardar frase' })).toHaveCount(0);
  expect(Object.keys((await storedData())?.apariciones ?? {})).toHaveLength(0);
});

test('saves a phrase that stays marked, with its words still usable', async () => {
  const html = await bookHtml();
  await select('careful', 'twice');
  await pressPhrase();
  await savePhrase('escribe despacio y revisa');
  expect(await painted()).toEqual(['careful keeper writes slowly and checks each figure twice']);
  expect(await bookHtml()).toBe(html);
  const data = (await storedData())!;
  expect(Object.values(data.entradas)[0]).toMatchObject({
    termino: 'careful keeper writes slowly and checks each figure twice',
    origen: 'manual',
  });
  expect(Object.values(data.apariciones)[0]).toMatchObject({ tipo: 'texto', prefijo: 'A ' });

  // A word inside: the phrase first, then the word, which can be saved too.
  await lookUp(page, 'slowly');
  const dialog = dialogOf(page);
  await expect(dialog.locator('.saved-item').first()).toContainText('escribe despacio y revisa');
  await expect(dialog.locator('section[data-origen="diccionario"] h3')).toHaveText('slowly');
  await dialog.getByRole('button', { name: 'Guardar otro significado' }).click();
  await dialog.getByLabel('Significado').fill('con lentitud');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.locator('.saved-item')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect.poll(painted).toHaveLength(2);

  await page.reload();
  await expect.poll(painted).toHaveLength(2);
  await page.locator('#next-chapter').click();
  await expect.poll(painted).toEqual([]);
  await page.locator('#next-chapter').click();
  await page.locator('#next-chapter').click();
  await expect.poll(painted).toEqual([]);
  // Back to the first chapter without loading a document.
  for (let step = 0; step < 3; step += 1) await page.goBack();
  await expect.poll(painted).toHaveLength(2);

  const card = page.locator('#lector-root .card');
  const figure = await charPoint(page, 'figure');
  await page.mouse.move(figure.x, figure.y);
  await expect(card).toContainText('escribe despacio y revisa');
  await expect(card).not.toContainText('con lentitud');
  await page.mouse.move(1, 1);
  await expect(card).toHaveCount(0);
  const slowly = await charPoint(page, 'slowly');
  await page.mouse.move(slowly.x, slowly.y);
  await expect(card).toContainText('con lentitud');
  await expect(card).toContainText('escribe despacio y revisa');
});

test('leaves native highlighting and notes working', async () => {
  await select('Two crews', 'the plan');
  await pressPhrase();
  await savePhrase('dos cuadrillas');
  const phrase = 'Two crews carried out the plan';
  expect(await painted()).toEqual([phrase]);

  await select('carried', 'ried out');
  await expect(menu()).toHaveCount(1);
  await page.locator('[data-testid="add-highlight-button"]').click();
  await expect(page.locator('#book-content span.orm-annotation-highlight')).toHaveText('carried out');
  await expect.poll(painted).toEqual([phrase]);

  await select('before the', 'storm');
  await page.locator('[data-testid="add-note-button"]').click();
  const note = page.getByLabel('Fixture note');
  await note.click();
  await page.keyboard.type('mi nota nativa');
  // Keys of a shortcut typed in the reader's note are left to it.
  await page.keyboard.press('Alt+Shift+KeyB');
  await expect(searchDialog()).toHaveCount(0);
  await expect(note).toHaveValue(/^mi nota nativa/);
  await expect.poll(painted).toEqual([phrase]);
});

/** Opens "Editar en el glosario" of the first glossary section shown. */
async function editGlossary(): Promise<void> {
  await dialogOf(page).getByRole('button', { name: 'Editar en el glosario' }).first().click();
}

const glossaryForm = () => dialogOf(page).locator('form.term');
const firstSection = () => dialogOf(page).locator('section').first();

test('lets the user add, change, hide and restore glossary terms', async () => {
  const html = await bookHtml();
  await lookUp(page, 'zyglow');
  await dialogOf(page).getByRole('button', { name: 'Añadir al glosario' }).click();
  await expect(glossaryForm().getByLabel('Término')).toHaveValue('zyglow');
  await glossaryForm().getByLabel('Explicación').fill('Brillo inventado.');
  await glossaryForm().getByRole('button', { name: 'Guardar en el glosario' }).click();
  await expect(firstSection()).toContainText('Glosario (tuyo)');
  await expect(firstSection()).toContainText('Brillo inventado.');
  await expect(firstSection()).not.toContainText('Pendiente de revisión');

  // A packaged term: the user's text wins over it and over the dictionary.
  await lookUp(page, 'Throughput');
  await editGlossary();
  await expect(glossaryForm().getByLabel('Término')).toHaveValue('throughput');
  await glossaryForm().getByLabel('Explicación').fill('Mi versión del caudal.');
  await glossaryForm().getByRole('button', { name: 'Guardar en el glosario' }).click();
  await expect(firstSection()).toContainText('Mi versión del caudal.');
  await expect(dialogOf(page).locator('section')).toHaveCount(2);
  // Adding a term that is already there edits it.
  await dialogOf(page).getByRole('button', { name: 'Añadir al glosario' }).click();
  await expect(glossaryForm().getByLabel('Explicación')).toHaveValue('Mi versión del caudal.');

  await lookUp(page, 'context');
  await editGlossary();
  await glossaryForm().getByRole('button', { name: 'Ocultar este término' }).click();
  await expect(dialogOf(page).locator('section[data-origen="glosario"]')).toHaveCount(0);
  expect(await bookHtml()).toBe(html);

  const options = await openOptions();
  const items = options.locator('#glossary-list li');
  await expect(items).toHaveCount(3);
  const hidden = items.filter({ hasText: 'bounded context' });
  await expect(hidden).toContainText('Oculto');

  // Export, clear and import bring it all back.
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await (await download).path();
  const exported = JSON.parse(await readFile(file, 'utf8')) as StoredShape;
  expect(exported.version).toBe(3);
  expect(Object.keys(exported.glosarioUsuario).sort()).toEqual(['bounded context', 'throughput', 'zyglow']);
  const stored = (await storedData())!;
  await options.getByRole('button', { name: 'Borrar todo' }).click();
  await options.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expect(options.locator('#glossary-list')).toContainText('Todavía no tienes');
  await options.locator('#import').setInputFiles(file);
  await expect(options.locator('#confirm')).toContainText('3 términos de tu glosario');
  await options.getByRole('button', { name: 'Reemplazar todo' }).click();
  await expect(items).toHaveCount(3);
  expect((await storedData())!.glosarioUsuario).toEqual(stored.glosarioUsuario);

  await options.getByRole('button', { name: 'Añadir término' }).click();
  await options.locator('#glossary-form').getByLabel('Término').fill('Zyglow');
  await options.locator('#glossary-form').getByLabel('Explicación').fill('Otra.');
  await options.locator('#glossary-form').getByRole('button', { name: 'Guardar en el glosario' }).click();
  await expect(options.locator('#glossary-form .problem')).toContainText('Ya tienes ese término');
  await options.locator('#glossary-form').getByRole('button', { name: 'Cancelar' }).click();

  // Edit in the options page, restore the hidden one; the reader tab follows.
  await items.filter({ hasText: 'zyglow' }).getByRole('button', { name: 'Editar' }).click();
  await options.locator('#glossary-form').getByLabel('Explicación').fill('Destello inventado.');
  await options.locator('#glossary-form').getByRole('button', { name: 'Guardar en el glosario' }).click();
  await expect(items.filter({ hasText: 'zyglow' })).toContainText('Destello inventado.');
  await hidden.getByRole('button', { name: 'Restaurar' }).click();
  await expect(items).toHaveCount(2);
  await page.bringToFront();
  await lookUp(page, 'zyglow');
  await expect(firstSection()).toContainText('Destello inventado.');
  await lookUp(page, 'context');
  await expect(firstSection()).toContainText('bounded context');
  await expect(firstSection()).not.toContainText('tuyo');
});

test('copies a note, and pastes nothing anywhere', async () => {
  await select('Two crews', 'the plan');
  await page.locator('[data-testid="add-note-button"]').click();
  await select('Two crews', 'the plan');
  await pressPhrase();
  await savePhrase('dos cuadrillas cumplieron', 'del puerto');
  const data = (await storedData())!;
  const [entrada] = Object.values(data.entradas);
  const [place] = Object.values(data.apariciones);
  const expected = formatNote(entrada!, place as never);
  expect(expected).toBe(
    'two crews carried out the plan — dos cuadrillas cumplieron\nNota: del puerto\n"Two crews carried out the plan before the storm."',
  );
  const html = await bookHtml();
  const item = phraseDialog().locator('.saved-item');
  await item.getByRole('button', { name: 'Copiar nota' }).click();
  await expect(item.locator('.copied')).toHaveText('Nota copiada');
  await expect(item.locator('.copied')).toHaveAttribute('aria-live', 'polite');
  expect(await clipboard(page)).toBe(expected);
  await expect(page.getByLabel('Fixture note')).toHaveValue('');
  expect(await bookHtml()).toBe(html);

  // Without the clipboard API, the old command; without that, by hand.
  await page.evaluate(() => navigator.clipboard.writeText('vacío'));
  const isolated = async (expression: string) => {
    const session = await reader.browser.context.newCDPSession(page);
    const contexts: { id: number; origin: string }[] = [];
    session.on('Runtime.executionContextCreated', ({ context }) => contexts.push(context));
    await session.send('Runtime.enable');
    const own = contexts.find((context) => context.origin.startsWith('chrome-extension://'))!;
    await session.send('Runtime.evaluate', { expression, contextId: own.id });
    await session.detach();
  };
  await isolated('navigator.clipboard.writeText = () => Promise.reject(new Error("no"))');
  await item.getByRole('button', { name: 'Copiar nota' }).click();
  await expect(item.locator('.copied')).toHaveText('Nota copiada');
  expect(await clipboard(page)).toBe(expected);
  await isolated('document.execCommand = () => false');
  await item.getByRole('button', { name: 'Copiar nota' }).click();
  await expect(item.getByLabel('Texto de la nota')).toHaveValue(expected);
  await expect(item.locator('.copied')).toContainText('a mano');
  await expect(page.getByLabel('Fixture note')).toHaveValue('');

  const words = await openVocabulary();
  await words.locator('ul.words > li').getByRole('button', { name: 'Copiar nota' }).click();
  await expect(words.locator('ul.words .copied')).toHaveText('Nota copiada');
  expect(await clipboard(words)).toBe(expected);
});

test('searches for a word that is only in an image', async () => {
  const html = await bookHtml();
  await page.keyboard.press('Alt+Shift+KeyB');
  const dialog = searchDialog();
  const input = dialog.getByLabel('Buscar palabra o expresión');
  await expect(input).toBeFocused();
  const box = (await dialog.boundingBox())!;
  expect(box.y).toBeLessThan(20);
  expect(box.x + box.width).toBeGreaterThan(page.viewportSize()!.width - 30);

  const search = async (term: string) => {
    await input.fill(term);
    await input.press('Enter');
    await expect(dialog.locator('h2')).toHaveText(term);
    await expect(dialog).toHaveAttribute('data-estado', 'listo');
  };
  await search('zzqx');
  await expect(dialog.locator('.empty')).toContainText('Sin resultados para «zzqx»');
  await search('backpressure');
  await expect(dialog.locator('section[data-origen="glosario"] h3')).toHaveText('backpressure');
  await search('lanterns');
  await expect(dialog.locator('section[data-origen="diccionario"] h3')).toHaveText('lantern');

  await dialog.getByRole('radio').first().click();
  await dialog.getByRole('button', { name: 'Guardar palabra' }).click();
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.locator('.saved-item')).toContainText('En una imagen');
  const [place] = Object.values((await storedData())!.apariciones);
  expect(place).toMatchObject({ tipo: 'imagen', exacto: 'lanterns', prefijo: '', sufijo: '', estado: 'sin-ancla' });
  await page.waitForTimeout(1500);
  expect(await painted()).toEqual([]);
  expect((await storedData())!.apariciones).toEqual({ [Object.keys((await storedData())!.apariciones)[0]!]: place });
  expect(await bookHtml()).toBe(html);

  // The same panel from the button of a tooltip.
  await lookUp(page, 'keeper');
  await dialogOf(page).getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(searchDialog().getByLabel('Buscar palabra o expresión')).toBeFocused();
  await expect(dialogOf(page)).toHaveCount(1);

  // Never over the reader's menu.
  await page.keyboard.press('Escape');
  await page.evaluate(() => scrollTo(0, 0));
  await select('Every', 'tides');
  await page.evaluate(() => {
    const popup = document.querySelector<HTMLElement>('[data-testid="annotatable-add-popup"]')!;
    const base = popup.parentElement!.getBoundingClientRect();
    popup.style.left = `${innerWidth - 420 - base.left}px`;
    popup.style.top = `${40 - base.top}px`;
  });
  await page.keyboard.press('Alt+Shift+KeyB');
  const panel = (await searchDialog().boundingBox())!;
  const native = (await menu().boundingBox())!;
  expect(
    overlaps(
      { left: panel.x, top: panel.y, right: panel.x + panel.width, bottom: panel.y + panel.height },
      { left: native.x, top: native.y, right: native.x + native.width, bottom: native.y + native.height },
    ),
  ).toBe(false);

  const words = await openVocabulary();
  const row = words.locator('ul.words > li');
  await expect(row.locator('.where .badge')).toHaveText('En una imagen');
  // The chapter is named by the title of the page.
  await expect(row.locator('.where')).toContainText('Otros · Chapter 1. The Ledger of Tides');
});

test('lets the shortcuts be changed without reloading the reader', async () => {
  const options = await openOptions();
  const record = options.getByRole('button', { name: 'Grabar: Consultar la frase seleccionada' });
  const keys = options.locator('li[data-action="frase"] kbd');
  await expect(keys).toContainText('+ Mayús + L');
  await record.click();
  await options.keyboard.press('Alt+Shift+KeyB');
  await expect(options.locator('#shortcut-error')).toContainText('ya la usa «Buscar»');
  await options.keyboard.press('KeyK');
  await expect(options.locator('#shortcut-error')).toContainText('Alt, Control o Comando');
  await options.keyboard.press('Shift+KeyK');
  await expect(options.locator('#shortcut-error')).toContainText('Alt, Control o Comando');
  await options.keyboard.press('Alt+Shift+KeyK');
  await expect(keys).toContainText('+ Mayús + K');
  await expect(options.locator('#shortcut-error')).toBeHidden();

  await page.bringToFront();
  await select('Two', 'crews');
  await pressPhrase();
  await page.waitForTimeout(300);
  await expect(dialogOf(page)).toHaveCount(0);
  await page.keyboard.press('Alt+Shift+KeyK');
  await expect(phraseDialog()).toHaveCount(1);
  await page.keyboard.press('Escape');

  for (const field of ['#fixture-input', '#fixture-editable']) {
    await select('Two', 'crews');
    await page.locator(field).focus();
    // A selection in the book survives or not; either way nothing opens.
    await page.keyboard.press('Alt+Shift+KeyK');
    await page.keyboard.press('Alt+Shift+KeyB');
    await page.waitForTimeout(300);
    await expect(dialogOf(page)).toHaveCount(0);
  }

  await options.bringToFront();
  await options.getByRole('button', { name: 'Restablecer' }).click();
  await expect(keys).toContainText('+ Mayús + L');
  await page.bringToFront();
  await page.locator('#fixture-editable').blur();
  await select('Two', 'crews');
  await pressPhrase();
  await expect(phraseDialog()).toHaveCount(1);
});

test('upgrades a version 1 store and imports a version 1 file', async () => {
  const v1 = {
    version: 1,
    entradas: {
      e1: {
        id: 'e1',
        termino: 'keeper',
        formaBase: '',
        significado: 'guardián',
        nota: 'vieja',
        origen: 'manual',
        creada: '2026-01-01T00:00:00.000Z',
        actualizada: '2026-01-01T00:00:00.000Z',
      },
    },
    apariciones: {
      a1: {
        id: 'a1',
        entradaId: 'e1',
        pathname: '/reader.html',
        exacto: 'keeper',
        prefijo: 'A careful ',
        sufijo: ' writes slowly and checks each f',
        fecha: '2026-01-01T00:00:00.000Z',
        estado: 'localizada',
      },
    },
    ajustes: { marcasVisibles: true },
  };
  await worker.evaluate((v1) => chrome.storage.local.set({ lector: v1 }), v1);
  await page.reload();
  await expect.poll(painted).toEqual(['keeper']);
  await expect.poll(async () => (await storedData())!.version).toBe(3);
  const upgraded = (await storedData())!;
  expect(upgraded.entradas).toEqual(v1.entradas);
  expect(upgraded.apariciones['a1']).toEqual({ ...v1.apariciones.a1, tipo: 'texto' });
  expect(upgraded.glosarioUsuario).toEqual({});
  expect(upgraded.ajustes.atajos['frase']!.code).toBe('KeyL');

  const options = await openOptions();
  await options.locator('#import').setInputFiles({
    name: 'v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ formato: 'lector-export', exportado: '2026-01-02T00:00:00.000Z', ...v1 }),
    ),
  });
  await options.getByRole('button', { name: 'Reemplazar todo' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  expect((await storedData())!.apariciones['a1']).toMatchObject({ tipo: 'texto', exacto: 'keeper' });
});

test('keeps the user glossary across an update of the packaged one', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'lector-update-'));
  const dir = path.join(temp, 'extension');
  const profileDir = path.join(temp, 'profile');
  const glossary = path.join(temp, 'glosario.json');
  const packaged = JSON.parse(await readFile(path.join(root, 'data/glosario.json'), 'utf8')) as object[];
  const build = (...extra: string[]) =>
    execFileSync('node', ['scripts/build.mjs', '--dev', `--out=${dir}`, ...extra], { cwd: root, stdio: 'pipe' });

  /** Runs the build in `dir` on the same profile, as after restarting Chrome. */
  async function session<T>(run: (page: Page, worker: Worker) => Promise<T>): Promise<T> {
    const browser = await launchReaderBrowser({ extension: true, dir, profileDir });
    try {
      const tab = await browser.context.newPage();
      await tab.goto(READER_URL);
      await tab.locator('#book-content p').first().waitFor();
      return await run(tab, await workerOf(browser.context));
    } finally {
      await browser.close();
    }
  }

  try {
    build();
    const id = await session(async (tab, own) => {
      await lookUp(tab, 'zyglow');
      await dialogOf(tab).getByRole('button', { name: 'Añadir al glosario' }).click();
      await dialogOf(tab).locator('form.term').getByLabel('Explicación').fill('Brillo inventado.');
      await dialogOf(tab).getByRole('button', { name: 'Guardar en el glosario' }).click();
      await expect(dialogOf(tab).locator('section').first()).toContainText('Brillo inventado.');
      return new URL(own.url()).host;
    });

    await writeFile(
      glossary,
      JSON.stringify([
        ...packaged,
        { termino: 'mooring', variantes: [], explicacion: 'Nueva en la actualización.', ejemplo: 'A mooring.', revisado: true },
      ]),
    );
    build(`--glossary=${glossary}`);
    // Chromium keeps the worker script of an extension loaded from the command
    // line; this cache is what a real update replaces. Saved data is elsewhere.
    await rm(path.join(profileDir, 'Default', 'Service Worker'), { recursive: true, force: true });

    await session(async (tab, own) => {
      expect(new URL(own.url()).host).toBe(id);
      await lookUp(tab, 'mooring');
      await expect(dialogOf(tab).locator('section').first()).toContainText('Nueva en la actualización.');
      await lookUp(tab, 'zyglow');
      await expect(dialogOf(tab).locator('section').first()).toContainText('Brillo inventado.');
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

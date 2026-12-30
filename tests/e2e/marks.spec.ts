// Saved words: marks, re-finding, hover, shortcut, options page. All fixture
// prose is invented.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type Worker } from '@playwright/test';
import { altClick, answered, charPoint, closeReader, dialogOf, lookUp, openReader, type Reader } from './reader';

let reader: Reader;
let page: Page;
let worker: Worker;
let errors: string[];

test.beforeEach(async () => {
  reader = await openReader();
  page = reader.page;
  const context = reader.browser.context;
  [worker = await context.waitForEvent('serviceworker')] = context.serviceWorkers();
  errors = [];
  context.on('weberror', (error) => errors.push(error.error().message));
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(async () => {
  expect(errors).toEqual([]);
  // Downloads of the exported file are local blobs.
  reader.requests = reader.requests.filter((url) => !url.startsWith('blob:chrome-extension://'));
  await closeReader(reader);
});

interface StoredShape {
  entradas: Record<string, { id: string; termino: string; significado: string; nota: string }>;
  apariciones: Record<
    string,
    { id: string; entradaId: string; pathname: string; exacto: string; prefijo: string; sufijo: string; estado: string }
  >;
  ajustes: { marcasVisibles: boolean };
}

const storedData = (): Promise<StoredShape> =>
  worker.evaluate(async () => (await chrome.storage.local.get('lector'))['lector'] as never);

/** What is painted, with the text of the block in front of each range. */
const painted = () =>
  page.evaluate(() =>
    // A collapsed range paints nothing: its text was just removed, and the
    // next repaint drops it.
    [...((CSS.highlights.get('lector-guardada') as unknown as Set<Range> | undefined) ?? [])]
      .filter((range) => !range.collapsed)
      .map((range) => {
      const block = range.startContainer.parentElement!.closest('p, li, td, h1, h2')!;
      const head = document.createRange();
      head.setStart(block, 0);
      head.setEnd(range.startContainer, range.startOffset);
      return { text: range.toString(), before: head.toString() };
    }),
  );

// The order of ranges in a highlight means nothing.
const paintedTexts = async () => (await painted()).map((mark) => mark.text).sort();
const markCount = () => page.evaluate(() => CSS.highlights.get('lector-guardada')?.size ?? 0);
const bookHtml = () => page.evaluate(() => document.getElementById('book-content')!.outerHTML);

const debug = () =>
  page.evaluate(
    () =>
      JSON.parse(document.documentElement.dataset['lectorDebug'] ?? '{}') as {
        repaints: number;
        mutationsSeen: number;
        lastRepaintMs: number;
        estadoWrites: number;
      },
  );

/** Saves from the tooltip of an already open lookup. */
async function saveOpen(meaning: string, note = '') {
  const dialog = dialogOf(page);
  await dialog.getByRole('button', { name: /^Guardar (palabra|otro significado)$/ }).click();
  await dialog.getByLabel('Significado').fill(meaning);
  if (note) await dialog.getByLabel('Nota (opcional)').fill(note);
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.locator('.saved-item').filter({ hasText: meaning })).toBeVisible();
}

async function saveWord(needle: string, meaning: string, scope?: string, delta = 1) {
  await lookUp(page, needle, delta, scope);
  await saveOpen(meaning);
  await page.keyboard.press('Escape');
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

const row = (options: Page, term: string) =>
  options.locator('ul.words > li').filter({ has: options.locator('strong', { hasText: term }) });

/** Saves straight into the store, for what no click can produce. */
function seed(words: { exacto: string; prefijo: string; sufijo: string; pathname: string }[]) {
  return worker.evaluate(async (words) => {
    const store = (globalThis as unknown as { lectorStore: { handle(request: unknown): Promise<{ ok: boolean }> } })
      .lectorStore;
    for (const word of words) {
      const input = { ...word, termino: word.exacto, formaBase: '', significado: `es ${word.exacto}`, nota: '', origen: 'manual' };
      const answer = await store.handle({ type: 'store:save', input });
      if (!answer.ok) throw new Error(JSON.stringify(answer));
    }
  }, words);
}

test('saves from the tooltip and paints without touching the book', async () => {
  const before = await bookHtml();
  await lookUp(page, 'keeper');
  const dialog = dialogOf(page);

  // The chosen sense prefills the meaning, which can be edited.
  await dialog.getByRole('button', { name: 'Guardar palabra' }).click();
  await expect(dialog.getByLabel('Significado')).toHaveValue('');
  await dialog.getByRole('radio').first().click();
  await expect(dialog.getByLabel('Significado')).toHaveValue('guardián, encargado');
  await dialog.getByLabel('Nota (opcional)').fill('del libro de mareas');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();

  const item = dialog.locator('.saved-item');
  await expect(item).toContainText('Guardada');
  await expect(item).toContainText('guardián, encargado');
  await expect(item.getByRole('button', { name: 'Editar' })).toBeVisible();
  await expect(item.getByRole('button', { name: 'Borrar' })).toBeVisible();
  expect(await markCount()).toBe(1);
  expect(await paintedTexts()).toEqual(['keeper']);
  expect(await bookHtml()).toBe(before);

  // Reopening shows what was saved before the normal sections.
  await page.keyboard.press('Escape');
  await lookUp(page, 'keeper');
  await expect(dialog.locator('.saved-item')).toContainText('del libro de mareas');
  expect(
    await dialog.evaluate((element) => {
      const saved = element.querySelector('.saved-item')!;
      return Boolean(saved.compareDocumentPosition(element.querySelector('section')!) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  ).toBe(true);
});

test('saves a meaning of my own and an expression as it appears in the book', async () => {
  await saveWord('zyglow', 'palabra inventada');
  await lookUp(page, 'carried out', 9);
  await dialogOf(page).locator('section[data-origen="expresion"]').getByRole('radio').first().click();
  await saveOpen('llevar a cabo');
  expect(await paintedTexts()).toEqual(['carried out', 'zyglow']);
  const data = await storedData();
  expect(Object.values(data.entradas).map((entry) => entry.termino).sort()).toEqual(['carry out', 'zyglow']);
  expect(Object.values(data.apariciones).map((place) => place.exacto).sort()).toEqual(['carried out', 'zyglow']);
});

test('can save with the keyboard alone', async () => {
  await lookUp(page, 'lantern', 1, '#edge');
  const dialog = dialogOf(page);
  const open = dialog.getByRole('button', { name: 'Guardar palabra' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Significado')).toBeFocused();
  await page.keyboard.type('farol');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.saved-item')).toContainText('farol');

  // Esc leaves the form first, and only then the tooltip.
  await dialog.getByRole('button', { name: 'Editar' }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByLabel('Significado')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('keeps the marks after a reload, the next chapter and going back', async () => {
  // The first chapter under the address the cycle comes back to.
  await page.goto(new URL('/library/view/invented-book/ch01.html', page.url()).href);
  await page.locator('#book-content p').first().waitFor();
  await saveWord('slowly', 'despacio');
  await page.reload();
  await expect.poll(paintedTexts).toEqual(['slowly']);

  await page.locator('#next-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 2');
  await expect.poll(markCount).toBe(0);
  await saveWord('breakwater', 'rompeolas');
  expect(await paintedTexts()).toEqual(['breakwater']);

  // Round the cycle back to the first chapter, without any reload.
  await page.locator('#next-chapter').click();
  await page.locator('#next-chapter').click();
  await expect.poll(paintedTexts).toEqual(['slowly']);

  await page.locator('#next-chapter').click();
  await expect.poll(paintedTexts).toEqual(['breakwater']);
  await page.goBack();
  await expect.poll(paintedTexts).toEqual(['slowly']);
});

test('paints when the book shows up late, and follows a URL that changes alone', async () => {
  await saveWord('slowly', 'despacio');
  await page.goto(`${page.url()}?delay=700`);
  await expect.poll(paintedTexts).toEqual(['slowly']);

  const path = await page.evaluate(() => location.pathname);
  await page.evaluate(() => history.pushState({}, '', '/library/view/other/ch09.html'));
  await expect.poll(markCount).toBe(0);
  await page.evaluate((path) => history.pushState({}, '', path), path);
  await expect.poll(markCount).toBe(1);
});

test('marks only the saved one of a repeated word', async () => {
  // The third "ferry" of the paragraph.
  const text = (await page.locator('#ferry').textContent())!;
  const third = text.indexOf('ferry', text.indexOf('ferry', text.indexOf('ferry') + 1) + 1);
  await lookUp(page, 'ferry', third - text.indexOf('ferry') + 1, '#ferry');
  await saveOpen('transbordador');
  expect(await painted()).toEqual([{ text: 'ferry', before: text.slice(0, third) }]);
  await page.reload();
  await expect.poll(painted).toEqual([{ text: 'ferry', before: text.slice(0, third) }]);
});

test('keeps a one-word heading apart from the same text inside other words', async () => {
  await saveWord('Port', 'puerto', '#one-word');
  const mine = [{ text: 'Port', before: '' }];
  expect(await painted()).toEqual(mine);
  expect(await page.evaluate(() => [...CSS.highlights.get('lector-guardada')!].map((range) =>
    (range as Range).startContainer.parentElement!.id))).toEqual(['one-word']);
  await page.reload();
  await expect.poll(painted).toEqual(mine);

  // The heading goes; "Portuguese" and "Portside" stay, and are not painted.
  await page.evaluate(() => (document.getElementById('one-word')!.textContent = 'Harbour'));
  await expect.poll(markCount).toBe(0);
  const words = await openVocabulary();
  await expect(row(words, 'Port').locator('.where .badge')).toHaveText('No localizada');
});

test('does not paint an ambiguous or missing place, and says so', async () => {
  await lookUp(page, 'buoy', 1, '.fixture-twin');
  await saveOpen('boya');
  await expect(dialogOf(page).locator('.saved-item .problem')).toContainText('No se puede marcar');
  expect(await markCount()).toBe(0);
  const pathname = await page.evaluate(() => location.pathname);
  await seed([{ pathname, exacto: 'vanished', prefijo: 'A word that ', sufijo: ' from here.' }]);

  const words = await openVocabulary();
  await expect(row(words, 'buoy').locator('li[data-estado]')).toHaveAttribute('data-estado', 'ambigua');
  await expect(row(words, 'buoy').locator('.where .badge')).toHaveText('Ambigua');
  await expect(row(words, 'vanished').locator('.where .badge')).toHaveText('No localizada');
});

test('does not drift when a native highlight comes and goes', async () => {
  await saveWord('harbour', 'puerto');
  await saveWord('town', 'pueblo');
  const inOrder = async () => (await painted()).sort((a, b) => a.before.length - b.before.length);
  const before = await inOrder();
  expect(before.map((mark) => mark.text)).toEqual(['harbour', 'town']);

  await page.locator('#simulate-native-highlight').click();
  await expect(page.locator('#book-content span.orm-annotation-highlight')).toHaveCount(1);
  await expect.poll(inOrder).toEqual(before);
  await page.locator('#remove-native-highlight').click();
  await expect(page.locator('#book-content span.orm-annotation-highlight')).toHaveCount(0);
  await expect.poll(inOrder).toEqual(before);
  expect(await markCount()).toBe(2);
});

test('loses only the mark of a rewritten paragraph', async () => {
  await saveWord('harbour', 'puerto');
  await saveWord('shutters', 'postigos', '#rewritable');
  expect(await markCount()).toBe(2);

  await page.locator('#rewrite-paragraph').click();
  await expect.poll(paintedTexts).toEqual(['harbour']);
  const words = await openVocabulary();
  await expect(row(words, 'shutters').locator('.where .badge')).toHaveText('No localizada');
  await expect(row(words, 'harbour').locator('.where .badge')).toHaveText('Localizada');
});

test('repaints 300 marks quickly, once per burst, and then stays still', async () => {
  await page.locator('#long-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 4');
  const { words, chars } = await page.evaluate(() => {
    const paragraphs = [...document.querySelectorAll('#book-content p:not(#very-long)')];
    const words = Array.from({ length: 300 }, (_, n) => {
      const text = paragraphs[n]!.textContent!;
      // The day number of the second sentence is unique in the chapter.
      const at = text.indexOf(' on day ', text.indexOf('. ') + 1) + 4;
      return {
        pathname: location.pathname,
        exacto: 'day',
        prefijo: text.slice(Math.max(0, at - 32), at),
        sufijo: text.slice(at + 3, at + 35),
      };
    });
    return { words, chars: document.getElementById('book-content')!.textContent!.length };
  });
  await seed(words);
  await expect.poll(markCount).toBe(300);
  // The states are written once, and writing them repaints nothing.
  await expect.poll(async () => (await debug()).estadoWrites).toBe(1);
  await page.waitForTimeout(500);

  const samples: number[] = [];
  const before = await debug();
  for (let burst = 0; burst < 5; burst += 1) {
    await page.evaluate(async () => {
      const paragraph = document.querySelector('#book-content p')!;
      for (let n = 0; n < 50; n += 1) {
        const node = document.createTextNode(' ');
        paragraph.append(node);
        node.remove();
        await new Promise((done) => setTimeout(done, 2));
      }
    });
    await page.waitForTimeout(500);
    samples.push((await debug()).lastRepaintMs);
  }
  const after = await debug();
  console.log(
    `300 marks, ${chars} characters: repaint ms ${samples.map((ms) => ms.toFixed(1)).join(', ')}; ` +
      `${after.mutationsSeen - before.mutationsSeen} mutations -> ${after.repaints - before.repaints} repaints`,
  );
  expect(await markCount()).toBe(300);
  expect(Math.max(...samples)).toBeLessThan(150);
  // One per burst, with room for one extra if the machine stalls.
  expect(after.repaints - before.repaints).toBeGreaterThanOrEqual(5);
  expect(after.repaints - before.repaints).toBeLessThanOrEqual(10);

  await page.waitForTimeout(2000);
  const idle = await debug();
  expect(idle.repaints).toBe(after.repaints);
  expect(idle.estadoWrites).toBe(1);
});

test('shows a card on hover, only over saved words and after a delay', async () => {
  await lookUp(page, 'keeper');
  await saveOpen('guardián', 'nota de prueba');
  await page.keyboard.press('Escape');
  const card = page.locator('#lector-root .card');
  const saved = await charPoint(page, 'keeper');
  const other = await charPoint(page, 'ledger');
  await charPoint(page, 'keeper');
  const scroll = await page.evaluate(() => scrollY);

  await page.mouse.move(other.x, other.y);
  await page.waitForTimeout(600);
  await expect(card).toHaveCount(0);

  await page.mouse.move(saved.x, saved.y);
  await page.waitForTimeout(150);
  await expect(card).toHaveCount(0);
  await expect(card).toContainText('guardián');
  await expect(card).toContainText('Nota: nota de prueba');
  await expect(card).toContainText('keeper');
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

  await page.mouse.move(saved.x, saved.y + 200);
  await expect(card).toHaveCount(0);

  // Leaving before the delay cancels it.
  await page.mouse.move(saved.x, saved.y);
  await page.waitForTimeout(150);
  await page.mouse.move(saved.x, saved.y + 200);
  await page.waitForTimeout(500);
  await expect(card).toHaveCount(0);

  await page.mouse.move(saved.x, saved.y);
  await expect(card).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  await page.mouse.move(saved.x, saved.y + 200);
  await page.waitForTimeout(150);
  await page.mouse.move(saved.x, saved.y);
  await expect(card).toHaveCount(1);
  await page.evaluate(() => scrollBy(0, 30));
  await expect(card).toHaveCount(0);

  // Never while the tooltip is open.
  await page.evaluate(() => scrollBy(0, -30));
  await altClick(page, saved);
  await answered(page);
  await page.mouse.move(saved.x + 1, saved.y);
  await page.waitForTimeout(600);
  await expect(card).toHaveCount(0);
});

test('edits and deletes from the tooltip and from the vocabulary page', async () => {
  await saveWord('slowly', 'despacio');
  await saveWord('twice', 'dos veces');

  await lookUp(page, 'slowly');
  const dialog = dialogOf(page);
  await dialog.getByRole('button', { name: 'Editar' }).click();
  await dialog.getByLabel('Significado').fill('con calma');
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(dialog.locator('.saved-item .meaning')).toHaveText('con calma');
  await dialog.getByRole('button', { name: 'Borrar' }).click();
  await expect(dialog.locator('.saved-item')).toHaveCount(0);
  await expect.poll(paintedTexts).toEqual(['twice']);
  await page.keyboard.press('Escape');

  const options = await openVocabulary();
  await row(options, 'twice').getByRole('button', { name: 'Editar' }).click();
  await options.getByLabel('Significado').fill('por duplicado');
  await options.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(row(options, 'twice').locator('.meaning')).toHaveText('por duplicado');

  // The open reader tab follows, without reloading.
  await page.bringToFront();
  await lookUp(page, 'twice');
  await expect(dialog.locator('.saved-item .meaning')).toHaveText('por duplicado');
  await page.keyboard.press('Escape');

  await options.bringToFront();
  await row(options, 'twice').getByRole('button', { name: 'Borrar palabra' }).click();
  // The vocabulary page asks before deleting.
  await options.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expect(options.locator('#count')).toContainText('Todavía no has guardado');
  await expect.poll(markCount).toBe(0);
});

test('opens the vocabulary page from the tooltip', async () => {
  await lookUp(page, 'keeper');
  const opened = reader.browser.context.waitForEvent('page');
  await dialogOf(page).getByRole('button', { name: 'Mis palabras' }).click();
  const options = await opened;
  await expect(options.locator('h1')).toHaveText('Mis palabras');
});

test('hides and shows the marks with Alt+Shift+M', async () => {
  await saveWord('slowly', 'despacio');
  const toast = page.locator('#lector-root .toast');
  const toggle = () => page.keyboard.press('Alt+Shift+KeyM');

  await toggle();
  await expect(toast).toHaveText('Marcas ocultas');
  await expect(toast).toHaveAttribute('aria-live', 'polite');
  await expect.poll(markCount).toBe(0);
  await page.reload();
  await page.waitForTimeout(600);
  expect(await markCount()).toBe(0);

  await page.locator('#fixture-input').focus();
  await toggle();
  await page.locator('#fixture-editable').focus();
  await toggle();
  await page.waitForTimeout(400);
  expect((await storedData()).ajustes.marcasVisibles).toBe(false);

  await page.locator('#fixture-editable').blur();
  const second = await reader.browser.context.newPage();
  await second.goto(page.url());
  await second.locator('#book-content p').first().waitFor();
  await page.bringToFront();
  await toggle();
  await expect(toast).toHaveText('Marcas visibles');
  await expect.poll(markCount).toBe(1);
  // Every open tab follows.
  await expect.poll(() => second.evaluate(() => CSS.highlights.get('lector-guardada')?.size ?? 0)).toBe(1);
});

test('exports, clears and imports the same data', async () => {
  await saveWord('slowly', 'despacio');
  await saveWord('twice', 'dos veces');
  await expect
    .poll(async () => Object.values((await storedData()).apariciones).map((place) => place.estado))
    .toEqual(['localizada', 'localizada']);
  const original = await storedData();

  const options = await openOptions();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await (await download).path();
  expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ formato: 'lector-export', version: 3 });

  await options.getByRole('button', { name: 'Borrar todo' }).click();
  await options.getByRole('button', { name: 'Cancelar' }).click();
  expect(await storedData()).toEqual(original);
  await options.getByRole('button', { name: 'Borrar todo' }).click();
  await options.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  expect((await storedData()).entradas).toEqual({});

  const picker = options.locator('#import');
  const offer = (body: string) =>
    picker.setInputFiles({ name: 'mal.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  const empty = await storedData();
  await offer('{ not json');
  await expect(options.locator('#confirm')).toContainText('no es JSON válido');
  await expect(options.locator('#confirm-yes')).toBeHidden();
  await options.getByRole('button', { name: 'Cancelar' }).click();
  await offer(JSON.stringify({ formato: 'lector-export', version: 1, exportado: '2026-01-01', entradas: { a: {} }, apariciones: {}, ajustes: {} }));
  await expect(options.locator('#confirm li').first()).toContainText('entradas.a');
  await expect(options.locator('#confirm-yes')).toBeHidden();
  await options.getByRole('button', { name: 'Cancelar' }).click();
  expect(await storedData()).toEqual(empty);

  await picker.setInputFiles(file);
  await expect(options.locator('#confirm')).toContainText('2 palabras en 2 lugares');
  // Nothing changes before the confirmation.
  expect(await storedData()).toEqual(empty);
  await options.getByRole('button', { name: 'Reemplazar todo' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  expect(await storedData()).toEqual(original);
  await expect((await openVocabulary()).locator('ul.words > li')).toHaveCount(2);
  await page.bringToFront();
  await expect.poll(markCount).toBe(2);
});

test('never stores more than 32 characters of context', async () => {
  await page.locator('#long-chapter').click();
  await expect(page.locator('#very-long')).toHaveCount(1);
  expect((await page.locator('#very-long').textContent())!.length).toBeGreaterThan(2000);
  await saveWord('cormorant', 'cormorán', '#very-long');
  const [place] = Object.values((await storedData()).apariciones);
  expect(place!.prefijo).toHaveLength(32);
  expect(place!.sufijo).toHaveLength(32);
  expect(place!.exacto).toBe('cormorant');
  expect(JSON.stringify(place).length).toBeLessThan(400);
  expect(place!.pathname).toBe('/library/view/invented-book/ch04.html');
});

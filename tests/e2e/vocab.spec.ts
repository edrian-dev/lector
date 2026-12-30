// Vocabulary review: list, filters, Leitner sessions with a faked page clock,
// persistence, export/import and deletion. All fixture prose is invented.
//
// The page sends its own `now` with every review question and answer, so
// faking the clock of vocabulario.html is enough to move through days. The
// worker keeps its real clock (it only dates what is saved), which is why the
// faked days start tomorrow.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { launchReaderBrowser, type LaunchedContext } from './extension';
import { dialogOf, lookUp } from './reader';

const ORIGIN = 'http://localhost:5179';
const TIDES = '/library/view/invented-book/1000000000001/ch01.html';
const LAMPS = '/library/view/invented-book/1000000000001/ch02.html';
const PILOTS = '/library/view/second-book/2000000000002/ch03.html';

let profile: string;
let browser: LaunchedContext;
let context: BrowserContext;
let worker: Worker;
let base: string;
let reader: Page;
let errors: string[];
let requests: string[];

async function start(): Promise<void> {
  browser = await launchReaderBrowser({ extension: true, profileDir: profile });
  context = browser.context;
  context.on('request', (request) => requests.push(request.url()));
  context.on('weberror', (error) => errors.push(error.error().message));
  [worker = await context.waitForEvent('serviceworker')] = context.serviceWorkers();
  base = worker.url().replace(/background\.js$/, '');
  reader = await context.newPage();
}

test.beforeEach(async () => {
  profile = await mkdtemp(path.join(tmpdir(), 'lector-vocab-'));
  errors = [];
  requests = [];
  await start();
});

test.afterEach(async () => {
  await browser.close();
  await rm(profile, { recursive: true, force: true });
  expect(errors).toEqual([]);
  // Nothing leaves the machine. Downloads of the export are local blobs.
  expect(requests.filter((url) => !/^(http:\/\/localhost:5179\/|(blob:)?chrome-extension:\/\/)/.test(url))).toEqual([]);
});

interface Stored {
  version: number;
  entradas: Record<string, { id: string; termino: string }>;
  apariciones: Record<string, { entradaId: string; pathname: string }>;
  repaso: Record<string, { caja: number; proximo: string; aciertos: number; fallos: number; aprendida: boolean }>;
  capitulos: Record<string, { libro: string; capitulo: string }>;
  glosarioUsuario: Record<string, unknown>;
}

const stored = (): Promise<Stored> =>
  worker.evaluate(async () => (await chrome.storage.local.get('lector'))['lector'] as never);

/** The message a page would send, sent from inside the worker. */
const handle = (request: object): Promise<{ ok: boolean }> =>
  worker.evaluate(
    (request) =>
      (globalThis as unknown as { lectorStore: { handle(r: unknown): Promise<{ ok: boolean }> } }).lectorStore.handle(request),
    request,
  );

async function progressOf(term: string) {
  const data = await stored();
  const id = Object.values(data.entradas).find((entry) => entry.termino === term)!.id;
  return data.repaso[id]!;
}

/** No progress without its word, and no word without progress. */
async function expectNoOrphans(words: number): Promise<void> {
  await expect.poll(async () => Object.keys((await stored()).entradas).length).toBe(words);
  const data = await stored();
  expect(Object.keys(data.repaso).sort()).toEqual(Object.keys(data.entradas).sort());
}

async function openChapter(pathname: string): Promise<void> {
  await reader.goto(ORIGIN + pathname);
  await reader.bringToFront();
  await reader.locator('#book-content p').first().waitFor();
}

async function saveWord(needle: string, meaning: string, note = ''): Promise<void> {
  await lookUp(reader, needle);
  const dialog = dialogOf(reader);
  await dialog.getByRole('button', { name: /^Guardar (palabra|otro significado)$/ }).click();
  await dialog.getByLabel('Significado').fill(meaning);
  if (note) await dialog.getByLabel('Nota (opcional)').fill(note);
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.locator('.saved-item').filter({ hasText: meaning })).toBeVisible();
  await reader.keyboard.press('Escape');
}

/** Three words in two chapters of one book. */
async function threeWords(): Promise<void> {
  await openChapter(TIDES);
  await saveWord('sandbar', 'banco de arena', 'cerca del muelle');
  await saveWord('fleet', 'flota');
  await openChapter(LAMPS);
  await saveWord('wick', 'mecha');
}

/** A local moment, `days` after tomorrow-at-ten's date. */
function day(days: number, hour = 10, minute = 0): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 + days, hour, minute);
}

const dateOf = (days: number) => {
  const date = day(days);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

async function openVocabulary(time?: Date): Promise<Page> {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  if (time) await page.clock.install({ time });
  await page.goto(`${base}vocabulario.html`);
  await expect(page.locator('#count')).not.toBeEmpty();
  return page;
}

async function openOptions(): Promise<Page> {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${base}options.html`);
  return page;
}

const rows = (page: Page) => page.locator('ul.words > li');
const row = (page: Page, term: string) =>
  rows(page).filter({ has: page.locator(':scope > p > strong', { hasText: term }) });
const terms = (page: Page) => rows(page).locator(':scope > p > strong');
const view = (page: Page, name: 'Lista' | 'Repaso' | 'Estadísticas') =>
  page.getByRole('navigation').getByRole('button', { name });

async function figures(page: Page): Promise<string[]> {
  await view(page, 'Estadísticas').click();
  await expect(page.locator('#figures dd')).toHaveCount(3);
  return page.locator('#figures dd').allTextContents();
}

const boxes = (page: Page) => page.locator('#boxes tbody td:last-child').allTextContents();

/** Answers every due card with the keyboard only; returns the terms shown. */
async function reviewAll(page: Page, knows: (term: string) => boolean = () => true): Promise<string[]> {
  await view(page, 'Repaso').focus();
  await page.keyboard.press('Enter');
  const card = page.locator('#card');
  await expect(card.locator('h2')).toBeVisible();
  const seen: string[] = [];
  while (await card.locator('.reveal').isVisible()) {
    const position = (await card.locator('.progress').textContent())!;
    const term = (await card.locator('h2').textContent())!;
    seen.push(term);
    await expect(card.locator('.reveal')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(card.locator('.answer')).toBeFocused();
    await page.keyboard.press(knows(term) ? '2' : '1');
    // The next card, or the end.
    await expect(card.locator('.answer')).toHaveCount(0);
    await expect(card.locator('.progress').filter({ hasText: position })).toHaveCount(0);
  }
  return seen.sort();
}

test('lists words with book and chapter, searches, filters and links back to the chapter', async () => {
  await threeWords();
  await openChapter(PILOTS);
  await saveWord('channels', 'canales');

  const page = await openVocabulary();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator('#count')).toHaveText('4 de 4 palabras.');
  await expect(row(page, 'sandbar').locator('.where')).toContainText(
    'The Harbour Handbook · Chapter 1. The Ledger of Tides',
  );
  await expect(row(page, 'wick').locator('.where')).toContainText('Chapter 2. Lanterns on the Breakwater');
  await expect(row(page, 'channels').locator('.where')).toContainText('Notes From the Quay');
  await expect(row(page, 'sandbar')).toContainText('Caja 1 de 5 · Pendiente hoy');
  await expect(row(page, 'sandbar').locator('mark')).toHaveText('sandbar');
  await expect(terms(page)).toHaveText(['channels', 'wick', 'fleet', 'sandbar']);
  await page.getByLabel('Orden').selectOption('termino');
  await expect(terms(page)).toHaveText(['channels', 'fleet', 'sandbar', 'wick']);

  const search = page.getByLabel('Buscar');
  await search.fill('MÉCHA');
  await expect(terms(page)).toHaveText(['wick']);
  await search.fill('muelle');
  await expect(terms(page)).toHaveText(['sandbar']);
  await search.fill('nada');
  await expect(page.locator('#count')).toHaveText('Ninguna palabra coincide con los filtros.');
  await search.fill('');

  const chapter = page.getByLabel('Capítulo');
  await expect(chapter).toBeDisabled();
  await page.getByLabel('Libro').selectOption({ label: 'The Harbour Handbook' });
  await expect(terms(page)).toHaveText(['fleet', 'sandbar', 'wick']);
  await chapter.selectOption({ label: 'Chapter 2. Lanterns on the Breakwater' });
  await expect(terms(page)).toHaveText(['wick']);
  await page.getByLabel('Libro').selectOption({ label: 'Notes From the Quay' });
  await expect(terms(page)).toHaveText(['channels']);
  await page.getByLabel('Libro').selectOption('');
  await page.getByLabel('Estado').selectOption('aprendidas');
  await expect(rows(page)).toHaveCount(0);
  await page.getByLabel('Estado').selectOption('pendientes');
  await expect(rows(page)).toHaveCount(4);

  const link = row(page, 'wick').getByRole('link', { name: 'Volver al capítulo' });
  await expect(link).toHaveAttribute('href', ORIGIN + LAMPS);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  const opening = context.waitForEvent('page');
  await link.click();
  const chapterTab = await opening;
  await expect(chapterTab).toHaveURL(ORIGIN + LAMPS);
  await expect
    .poll(() =>
      chapterTab.evaluate(() => [...(CSS.highlights.get('lector-guardada') ?? [])].map((range) => String(range))),
    )
    .toEqual(['wick']);
});

test('reviews with the keyboard and follows the intervals up to learned', async () => {
  await threeWords();
  const page = await openVocabulary(day(0));
  await view(page, 'Repaso').click();
  const card = page.locator('#card');

  // Front: term and short context. The answer is not in the page yet.
  await expect(card.locator('.progress')).toHaveText('1 de 3');
  await expect(card.locator('mark')).toHaveText((await card.locator('h2').textContent())!);
  await expect(card.locator('.context')).toContainText('…');
  await expect(card.locator('.meaning')).toHaveCount(0);
  await expect(page.locator('#announce')).toContainText('Tarjeta 1 de 3');
  await page.keyboard.press('1');
  await expect(card.locator('.progress')).toHaveText('1 de 3');
  // Enter shows the answer too, and does not grade it.
  await page.keyboard.press('Enter');
  await expect(card.getByRole('group', { name: 'Respuesta' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(card.locator('.progress')).toHaveText('1 de 3');
  const term = (await card.locator('h2').textContent())!;
  const meanings: Record<string, string> = { sandbar: 'banco de arena', fleet: 'flota', wick: 'mecha' };
  await expect(card.locator('.meaning')).toHaveText(meanings[term]!);
  if (term === 'sandbar') await expect(card.locator('.note')).toHaveText('Nota: cerca del muelle');

  expect(await figures(page)).toEqual(['3', '3', '0']);
  expect(await boxes(page)).toEqual(['3', '0', '0', '0', '0']);

  // Day 0: two known, "wick" missed.
  expect(await reviewAll(page, (shown) => shown !== 'wick')).toEqual(['fleet', 'sandbar', 'wick']);
  await expect(card.locator('.summary')).toHaveText('Repasadas: 3. La sabías: 2. No la sabías: 1.');
  expect(await progressOf('fleet')).toMatchObject({ caja: 2, proximo: dateOf(2), aciertos: 1 });
  expect(await progressOf('wick')).toMatchObject({ caja: 1, proximo: dateOf(1), fallos: 1 });
  expect(await figures(page)).toEqual(['3', '0', '0']);
  expect(await boxes(page)).toEqual(['1', '2', '0', '0', '0']);

  // Not due again the same day.
  expect(await reviewAll(page)).toEqual([]);
  await expect(card).toContainText('No hay tarjetas pendientes hoy');
  await expect(card.locator('.next time')).toHaveAttribute('datetime', dateOf(1));

  // Day 1: only the missed one; the box 2 cards are not due yet.
  await page.clock.setSystemTime(day(1));
  expect(await reviewAll(page)).toEqual(['wick']);
  expect(await progressOf('wick')).toMatchObject({ caja: 2, proximo: dateOf(3) });

  // "fleet": boxes 3, 4 and 5 after 4, 8 and 16 days, then learned.
  const steps = [
    { today: 2, caja: 3, next: 6, aprendida: false },
    { today: 6, caja: 4, next: 14, aprendida: false },
    { today: 14, caja: 5, next: 30, aprendida: false },
    { today: 30, caja: 5, next: 46, aprendida: true },
  ];
  for (const { today, caja, next, aprendida } of steps) {
    await page.clock.setSystemTime(day(today - 1, 23, 0));
    expect(await reviewAll(page, (shown) => shown !== 'wick')).not.toContain('fleet');
    await page.clock.setSystemTime(day(today));
    expect(await reviewAll(page)).toContain('fleet');
    expect(await progressOf('fleet')).toMatchObject({ caja, proximo: dateOf(next), aprendida });
  }
  expect((await figures(page))[2]).toBe('2');
  await view(page, 'Lista').click();
  await page.getByLabel('Estado').selectOption('aprendidas');
  await expect(row(page, 'fleet').locator('.badge').first()).toHaveText('Aprendida');
});

test('a missed card comes back at local midnight, with the page left open', async () => {
  await threeWords();
  const page = await openVocabulary(day(0, 23, 59));
  expect(await reviewAll(page, (shown) => shown !== 'wick')).toHaveLength(3);
  expect(await reviewAll(page)).toEqual([]);
  await expect(page.locator('#card')).toContainText('No hay tarjetas pendientes hoy');
  expect((await progressOf('wick')).proximo).toBe(dateOf(1));

  // 00:01: the timer of the open page notices the new day by itself.
  await page.clock.fastForward('02:00');
  await expect(page.locator('#card h2')).toHaveText('wick');
});

test('keeps the progress after the browser is closed', async () => {
  await threeWords();
  const first = await openVocabulary(day(0));
  await reviewAll(first, (shown) => shown !== 'wick');
  const before = await stored();
  const shownFigures = await figures(first);
  const shownBoxes = await boxes(first);

  await browser.close();
  await start();

  const page = await openVocabulary(day(0, 11));
  expect(await figures(page)).toEqual(shownFigures);
  expect(await boxes(page)).toEqual(shownBoxes);
  expect(await stored()).toEqual(before);
});

test('exports, clears and imports words, places, glossary and progress', async () => {
  await threeWords();
  await handle({
    type: 'store:save-term',
    term: { termino: 'zyglow', variantes: [], explicacion: 'Brillo inventado.', ejemplo: '', nota: '' },
  });
  await reviewAll(await openVocabulary(day(0)), (shown) => shown !== 'wick');
  // The reader tab writes the state of each place a moment after painting.
  await reader.waitForTimeout(1500);
  const before = await stored();
  expect(Object.values(before.repaso).map((item) => item.caja).sort()).toEqual([1, 2, 2]);

  const options = await openOptions();
  const download = options.waitForEvent('download');
  await options.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await (await download).path();
  expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ version: 4, repaso: before.repaso });
  await options.getByRole('button', { name: 'Borrar todo' }).click();
  await options.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  expect(await stored()).toMatchObject({ entradas: {}, apariciones: {}, repaso: {}, capitulos: {}, glosarioUsuario: {} });

  await options.locator('#import').setInputFiles(file);
  await options.getByRole('button', { name: 'Reemplazar todo' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  expect(await stored()).toEqual(before);
});

test('deleting a word removes its progress, wherever it is deleted from', async () => {
  await threeWords();
  await expectNoOrphans(3);
  const page = await openVocabulary();

  // From the tooltip.
  await openChapter(LAMPS);
  await lookUp(reader, 'wick');
  await dialogOf(reader).getByRole('button', { name: 'Borrar' }).click();
  await expectNoOrphans(2);

  // From the vocabulary page: cancelling keeps it.
  await page.bringToFront();
  await expect(rows(page)).toHaveCount(2);
  await row(page, 'fleet').getByRole('button', { name: 'Borrar palabra' }).click();
  await expect(row(page, 'fleet').getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await row(page, 'fleet').getByRole('button', { name: 'Cancelar' }).click();
  await expectNoOrphans(2);
  await row(page, 'fleet').getByRole('button', { name: 'Borrar palabra' }).click();
  await page.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expectNoOrphans(1);

  // By deleting its last place.
  await row(page, 'sandbar').getByRole('button', { name: 'Borrar este lugar' }).click();
  await expect(row(page, 'sandbar')).toContainText('Es el único');
  await page.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expectNoOrphans(0);
  expect((await stored()).capitulos).toEqual({});
  await expect(page.locator('#count')).toContainText('Todavía no has guardado');
});

test('imports a version 2 export and rejects a broken progress block', async () => {
  const place = (id: string, pathname: string) => ({
    id: `a${id}`,
    entradaId: `e${id}`,
    tipo: 'texto',
    pathname,
    exacto: 'keeper',
    prefijo: 'A careful ',
    sufijo: ' writes slowly and checks each f',
    fecha: '2026-01-01T12:00:00.000Z',
    estado: 'sin-comprobar',
  });
  const entry = (id: string) => ({
    id: `e${id}`,
    termino: `word ${id}`,
    formaBase: '',
    significado: 'guardián',
    nota: '',
    origen: 'manual',
    creada: '2026-01-01T12:00:00.000Z',
    actualizada: '2026-01-01T12:00:00.000Z',
  });
  const key = (code: string) => ({ code, alt: true, shift: true, ctrl: false, meta: false });
  const v2 = {
    formato: 'lector-export',
    version: 2,
    exportado: '2026-01-02T00:00:00.000Z',
    entradas: { e1: entry('1'), e2: entry('2') },
    // The second path comes from a file: it must not turn into a link.
    apariciones: { a1: place('1', TIDES), a2: place('2', '/\\example.invalid/x') },
    ajustes: { marcasVisibles: true, atajos: { frase: key('KeyL'), buscar: key('KeyB'), marcas: key('KeyM') } },
    glosarioUsuario: {},
  };
  const options = await openOptions();
  const offer = (value: object) =>
    options.locator('#import').setInputFiles({
      name: 'copia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(value)),
    });
  await offer(v2);
  await options.getByRole('button', { name: 'Reemplazar todo' }).click();
  await expect(options.locator('#status')).toHaveText('Hecho.');
  const imported = await stored();
  const fresh = { caja: 1, proximo: '2026-01-01', ultima: null, aciertos: 0, fallos: 0, aprendida: false };
  expect(imported).toMatchObject({ version: 4, repaso: { e1: fresh, e2: fresh }, capitulos: {} });

  const broken = {
    ...v2,
    version: 3,
    capitulos: {},
    repaso: { e1: { ...fresh, caja: 9 }, e9: fresh },
  };
  await offer(broken);
  const problems = options.locator('#confirm li');
  await expect(problems.filter({ hasText: 'repaso.e1: «caja» debe ser un número del 1 al 5.' })).toBeVisible();
  await expect(problems.filter({ hasText: 'repaso.e9: la palabra no existe.' })).toBeVisible();
  await expect(problems.filter({ hasText: 'entradas.e2: no tiene progreso de repaso.' })).toBeVisible();
  await expect(options.locator('#confirm-yes')).toBeHidden();
  expect(await stored()).toEqual(imported);

  const page = await openVocabulary();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Volver al capítulo' })).toHaveCount(1);
  // Without a stored title the path identifies the chapter.
  await expect(row(page, 'word 1').locator('.where')).toContainText('invented-book · ch01.html');
});

test('stays quick with 1,000 words', async () => {
  const count = 1000;
  const entradas: Record<string, object> = {};
  const apariciones: Record<string, object> = {};
  const repaso: Record<string, object> = {};
  const capitulos: Record<string, object> = {};
  for (let n = 0; n < count; n += 1) {
    const pathname = `/library/view/book-${n % 5}/300000000000${n % 5}/ch${n % 20}.html`;
    const creada = new Date(Date.UTC(2026, 0, 1, 12, n)).toISOString();
    entradas[`e${n}`] = {
      id: `e${n}`,
      termino: `invented ${n}`,
      formaBase: '',
      significado: `significado inventado número ${n}`,
      nota: n % 3 === 0 ? 'una nota' : '',
      origen: 'manual',
      creada,
      actualizada: creada,
    };
    apariciones[`a${n}`] = {
      id: `a${n}`,
      entradaId: `e${n}`,
      tipo: 'texto',
      pathname,
      exacto: `invented ${n}`,
      prefijo: 'Some words before the ',
      sufijo: ' and some words after it.',
      fecha: creada,
      estado: 'sin-comprobar',
    };
    repaso[`e${n}`] = { caja: (n % 5) + 1, proximo: '2026-01-01', ultima: null, aciertos: 0, fallos: 0, aprendida: false };
    capitulos[pathname] = { libro: `Book ${n % 5}`, capitulo: `Chapter ${n % 20}` };
  }
  const options = await openOptions();
  const atajos = await options.evaluate(async () => (await chrome.runtime.sendMessage({ type: 'store:get-settings' })).atajos);
  const data = {
    formato: 'lector-export',
    version: 3,
    exportado: '2026-01-02T00:00:00.000Z',
    entradas,
    apariciones,
    repaso,
    capitulos,
    ajustes: { marcasVisibles: true, atajos },
    glosarioUsuario: {},
  };
  expect(await handle({ type: 'store:import', data })).toMatchObject({ ok: true });

  const bytes = await worker.evaluate(() => chrome.storage.local.getBytesInUse());
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  let started = performance.now();
  await page.goto(`${base}vocabulario.html`);
  await expect(rows(page)).toHaveCount(100);
  const load = performance.now() - started;
  await expect(page.locator('#count')).toHaveText('1000 de 1000 palabras; se muestran 100.');

  /** Time of a change of a control, its handler and the layout after it. */
  const change = (selector: string, value: string, event: string) =>
    page.evaluate(
      ({ selector, value, event }) => {
        const control = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
        const from = performance.now();
        control.value = value;
        control.dispatchEvent(new Event(event, { bubbles: true }));
        document.body.getBoundingClientRect();
        return performance.now() - from;
      },
      { selector, value, event },
    );

  const search = await change('#search', 'número 99', 'input');
  await expect(page.locator('#count')).toHaveText('11 de 1000 palabras.');
  const clear = await change('#search', '', 'input');
  const sort = await change('#order', 'termino', 'change');
  const book = await change('#book', 'book-1/3000000000001', 'change');
  await expect(page.locator('#count')).toContainText('200 de 1000 palabras');
  await change('#book', '', 'change');
  started = performance.now();
  await page.getByRole('button', { name: 'Mostrar más' }).click();
  await expect(rows(page)).toHaveCount(200);
  const more = performance.now() - started;
  started = performance.now();
  await view(page, 'Repaso').click();
  await expect(page.locator('#card .progress')).toHaveText('1 de 1000');
  const review = performance.now() - started;
  await page.keyboard.press('Space');
  started = performance.now();
  await page.keyboard.press('2');
  await expect(page.locator('#card .progress')).toHaveText('2 de 1000');
  const answered = performance.now() - started;

  const ms = (value: number) => `${value.toFixed(0)} ms`;
  console.log(
    `1,000 words: load ${ms(load)}, search ${ms(search)}, clear ${ms(clear)}, sort ${ms(sort)}, ` +
      `book filter ${ms(book)}, show more ${ms(more)}, start review ${ms(review)}, answer ${ms(answered)}, ` +
      `stored ${(bytes / 1000).toFixed(0)} kB`,
  );
  // Generous: these only catch something becoming quadratic.
  expect(load).toBeLessThan(5000);
  for (const time of [search, clear, sort, book]) expect(time).toBeLessThan(1000);
  for (const time of [more, review, answered]) expect(time).toBeLessThan(3000);
});

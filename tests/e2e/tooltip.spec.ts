// The tooltip: content, placement, closing, keyboard, theme and isolation.
// All fixture prose is invented.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import {
  altClick,
  answered,
  charPoint,
  closeReader,
  dialogOf,
  lookUp,
  openReader,
  type Reader,
} from './reader';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist-dev');

let reader: Reader;
let page: Page;
let errors: string[];

test.beforeEach(async () => {
  reader = await openReader();
  page = reader.page;
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(async () => {
  expect(errors).toEqual([]);
  await closeReader(reader);
});

/** "origin:term" of every section, in order. */
const sections = () =>
  dialogOf(page)
    .locator('section')
    .evaluateAll((all) =>
      all.map((section) => `${section.getAttribute('data-origen')}:${section.querySelector('h3')!.textContent}`),
    );

const highlights = () => page.evaluate(() => CSS.highlights.size);

test('shows the glossary before the dictionary for a term in both', async () => {
  await lookUp(page, 'Throughput');
  expect(await sections()).toEqual(['glosario:throughput', 'diccionario:throughput']);
  const dialog = dialogOf(page);
  await expect(dialog.locator('.origin').first()).toHaveText('Glosario');
  await expect(dialog.locator('.badge')).toHaveText('Pendiente de revisión');
  await expect(dialog.locator('footer')).toContainText('Datos de prueba');
});

test('finds a multiword glossary term', async () => {
  await lookUp(page, 'context', 1);
  expect((await sections())[0]).toBe('glosario:bounded context');
});

test('offers the base form', async () => {
  await lookUp(page, 'decides which');
  expect(await sections()).toEqual(['diccionario:decide']);
  await expect(dialogOf(page)).toContainText('Forma base: decide');

  await lookUp(page, 'systems are');
  expect(await sections()).toEqual(['diccionario:system']);
});

test('offers the expression before the single word', async () => {
  await lookUp(page, 'carried out');
  expect(await sections()).toEqual(['expresion:carry out', 'diccionario:carry']);
  await lookUp(page, 'carried out', 9);
  expect(await sections()).toEqual(['expresion:carry out']);
});

test('offers a separated phrasal verb', async () => {
  await lookUp(page, 'set the signal');
  expect(await sections()).toEqual(['expresion:set up', 'diccionario:set']);
});

test('says clearly when there is no result', async () => {
  await lookUp(page, 'zyglow');
  await expect(dialogOf(page).locator('.empty')).toHaveText(
    'Sin resultados para «zyglow». No hay entrada en el glosario ni en el diccionario.',
  );
  await expect(dialogOf(page).locator('section')).toHaveCount(0);
});

/** Scrolls so the word sits at `where`, opens it and checks the geometry. */
async function expectClearOfWord(needle: string, where: 'top' | 'middle' | 'bottom', scope = '#book-content p') {
  await page.keyboard.press('Escape');
  await charPoint(page, needle, 1, scope);
  const rects = () =>
    page.evaluate(
      ({ needle, scope }) => {
        const element = [...document.querySelectorAll(scope)].find((c) => c.textContent?.includes(needle))!;
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode() as Text;
        while (!node.data.includes(needle)) node = walker.nextNode() as Text;
        const range = document.createRange();
        range.setStart(node, node.data.indexOf(needle));
        range.setEnd(node, node.data.indexOf(needle) + needle.length);
        return [...range.getClientRects()].map(({ left, top, right, bottom }) => ({ left, top, right, bottom }));
      },
      { needle, scope },
    );

  if (where !== 'middle') {
    const [first] = await rects();
    // "top" means right under the sticky fixture bar, which must not hide the word.
    const target = await page.evaluate((where) => {
      const bar = document.getElementById('fixture-controls')!.getBoundingClientRect();
      return where === 'top' ? bar.bottom + 4 : innerHeight - 34;
    }, where);
    await page.evaluate((delta) => scrollBy(0, delta), first!.top - target);
  }
  const word = await rects();
  const last = word.at(-1)!;
  await altClick(page, { x: (last.left + last.right) / 2, y: (last.top + last.bottom) / 2 });
  await answered(page);

  const box = (await dialogOf(page).boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  for (const rect of word) {
    const overlaps =
      box.x < rect.right && box.x + box.width > rect.left && box.y < rect.bottom && box.y + box.height > rect.top;
    expect(overlaps, `${needle} (${where}) is covered`).toBe(false);
  }
  return { word, box, side: await dialogOf(page).getAttribute('data-lado') };
}

test('stays inside the viewport without covering the word', async () => {
  expect((await expectClearOfWord('faster', 'middle')).side).toBe('top');
  expect((await expectClearOfWord('faster', 'top')).side).toBe('bottom');
  expect((await expectClearOfWord('faster', 'bottom')).side).toBe('top');

  const edge = await expectClearOfWord('lantern', 'middle', '#edge');
  expect(edge.word[0]!.right).toBeGreaterThan(page.viewportSize()!.width - 8);

  const wrapped = await expectClearOfWord('weather-beaten', 'middle', '#wrapped');
  expect(wrapped.word).toHaveLength(2);
});

test('fits a small viewport', async () => {
  await page.setViewportSize({ width: 480, height: 400 });
  for (const where of ['top', 'middle', 'bottom'] as const) {
    await expectClearOfWord('Throughput', where);
  }
});

test('changes neither scroll, layout nor the book', async () => {
  const point = await charPoint(page, 'carried out');
  const measure = () =>
    page.evaluate(() => {
      const book = document.getElementById('book-content')!;
      const paragraph = [...book.querySelectorAll('p')].find((p) => p.textContent!.includes('carried out'))!;
      return {
        scrollY,
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
        book: book.getBoundingClientRect().toJSON(),
        paragraph: paragraph.getBoundingClientRect().toJSON(),
        html: book.outerHTML,
      };
    });
  const before = await measure();

  await altClick(page, point);
  await answered(page);
  expect(await measure()).toEqual(before);
  expect(await highlights()).toBe(1);
  expect(
    await page.evaluate(() => {
      const host = document.getElementById('lector-root')!;
      return host.parentElement === document.body && !document.getElementById('book-content')!.contains(host);
    }),
  ).toBe(true);

  await page.keyboard.press('Escape');
  expect(await measure()).toEqual(before);
  expect(await highlights()).toBe(0);
});

test('closes with Esc, outside click, button and chapter change', async () => {
  const expectClosed = async () => {
    await expect(dialogOf(page)).toHaveCount(0);
    expect(await highlights()).toBe(0);
  };
  const open = async (needle = 'ledger') => {
    await lookUp(page, needle);
    expect(await highlights()).toBe(1);
  };

  await open();
  await page.keyboard.press('Escape');
  await expectClosed();

  await open();
  await page.mouse.click(8, 500);
  await expectClosed();

  await open();
  await dialogOf(page).locator('h2').click();
  await expect(dialogOf(page)).toHaveCount(1);
  await dialogOf(page).getByRole('button', { name: 'Cerrar' }).click();
  await expectClosed();

  await open();
  await page.locator('#next-chapter').click();
  await expectClosed();

  // Without any click: the chapter is replaced under an open tooltip.
  await open('breakwater');
  await page.evaluate(() => document.getElementById('next-chapter')!.click());
  await expectClosed();

  await open('channels');
  await page.goBack();
  await expectClosed();
});

test('replaces the tooltip on a new lookup, follows scrolling and survives host removal', async () => {
  await lookUp(page, 'keeper');
  const second = await charPoint(page, 'Throughput');
  await altClick(page, second);
  expect((await answered(page)).palabra).toBe('Throughput');
  await expect(dialogOf(page)).toHaveCount(1);
  expect(await highlights()).toBe(1);

  const before = (await dialogOf(page).boundingBox())!;
  await page.evaluate(() => scrollBy(0, 40));
  await expect.poll(async () => (await dialogOf(page).boundingBox())!.y).toBeCloseTo(before.y - 40, 0);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(dialogOf(page)).toHaveCount(0);
  expect(await highlights()).toBe(0);

  await page.evaluate(() => document.getElementById('lector-root')!.remove());
  expect((await lookUp(page, 'keeper')).palabra).toBe('keeper');
});

test('is usable with the keyboard', async () => {
  await lookUp(page, 'Spring', 1, '#book-content td');
  const dialog = dialogOf(page);
  const senses = dialog.getByRole('radio');
  await expect(dialog).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(senses.nth(0)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(senses.nth(1)).toBeFocused();
  await expect(senses.nth(1)).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Space');
  await expect(senses.nth(1)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(senses.nth(2)).toHaveAttribute('aria-checked', 'true');
  await expect(senses.nth(1)).toHaveAttribute('aria-checked', 'false');

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
});

test('shows the full attribution inside the tooltip, from the keyboard', async () => {
  await lookUp(page, 'keeper');
  const dialog = dialogOf(page);
  const credit = dialog.getByText('Datos de prueba escritos a mano');
  await expect(dialog.locator('footer')).toContainText('Diccionario de prueba (Uso interno de desarrollo)');
  await expect(dialog.locator('.source .note')).toHaveText('Fuente: Diccionario de prueba');
  await expect(credit).toBeHidden();

  await dialog.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(credit).toBeVisible();
  await expect(dialog).toHaveCount(1);
  expect(page.url()).toContain('reader.html');
});

test('follows the theme of the reader', async () => {
  const colours = async () => {
    await lookUp(page, 'keeper');
    return dialogOf(page).evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color };
    });
  };
  expect(await colours()).toEqual({ background: 'rgb(255, 255, 255)', color: 'rgb(29, 33, 39)' });

  await page.keyboard.press('Escape');
  await page.locator('#toggle-theme').click();
  expect(await colours()).toEqual({ background: 'rgb(33, 37, 44)', color: 'rgb(236, 239, 244)' });
});

test('keeps the dictionary in the worker and reads only the needed shard', async () => {
  const content = await readFile(path.join(dist, 'content.js'), 'utf8');
  expect(content.length).toBeLessThan(40_000);
  expect(content).not.toContain('rompeolas');
  expect(content).not.toContain('breakwater');

  const [worker = await reader.browser.context.waitForEvent('serviceworker')] =
    reader.browser.context.serviceWorkers();
  await worker.evaluate(() => {
    const scope = globalThis as unknown as { fetched: string[]; fetch: typeof fetch };
    const original = scope.fetch;
    scope.fetched = [];
    scope.fetch = (input, init) => {
      scope.fetched.push(String(input));
      return original(input, init);
    };
  });

  await lookUp(page, 'Systems');
  const fetched = await worker.evaluate(() => (globalThis as unknown as { fetched: string[] }).fetched);
  const root = worker.url().replace(/background\.js$/, '');
  expect(fetched.sort()).toEqual(
    ['ATTRIBUTION.json', 'INDEX.json', 's_sy.json'].map((name) => `${root}dict/${name}`),
  );
});

test('asks for a reload when the extension context is gone', async () => {
  const [worker = await reader.browser.context.waitForEvent('serviceworker')] =
    reader.browser.context.serviceWorkers();
  await worker.evaluate(() => setTimeout(() => chrome.runtime.reload(), 0));
  await page.waitForTimeout(1500);

  await altClick(page, await charPoint(page, 'keeper'));
  await expect(dialogOf(page)).toHaveAttribute('data-estado', 'error');
  await expect(dialogOf(page).locator('.status')).toHaveText('Recarga la página para seguir usando Lector.');
});

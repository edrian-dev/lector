// Option/Alt + click against the local fixture, with the extension loaded and
// a real mouse. All fixture prose is invented.
import { expect, test, type Page } from '@playwright/test';
import {
  altClick,
  answered,
  charPoint,
  closeReader,
  dialogOf,
  lookUp,
  openReader,
  type Point,
  type Reader,
} from './reader';

let reader: Reader;
let page: Page;

test.beforeEach(async () => {
  reader = await openReader();
  page = reader.page;
});

test.afterEach(async () => {
  await closeReader(reader);
});

const selectionState = () =>
  page.evaluate(() => ({
    text: getSelection()!.toString(),
    collapsed: getSelection()!.isCollapsed,
  }));

const snapshotBook = () =>
  page.evaluate(() => {
    const root = document.getElementById('book-content')!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const lengths: number[] = [];
    while (walker.nextNode()) lengths.push((walker.currentNode as Text).length);
    return { html: root.outerHTML, textNodes: lengths.length, lengths };
  });

test('finds words inside em and strong', async () => {
  expect(await lookUp(page, 'slowly')).toEqual({
    palabra: 'slowly',
    oracion:
      'A careful keeper writes slowly and checks each figure twice, because a single wrong line can send a whole fleet onto the sandbar before dawn.',
  });
  expect((await lookUp(page, 'twice')).palabra).toBe('twice');
});

test('rebuilds a word split between text nodes', async () => {
  const expected = {
    palabra: 'architect',
    oracion: 'The architect decides where the sea wall ends, but the keeper decides when the gates may open.',
  };
  // Once on each side of the em boundary.
  expect(await lookUp(page, 'architect', 1)).toEqual(expected);
  expect(await lookUp(page, 'architect', 6)).toEqual(expected);
});

test('keeps apostrophes and hyphens inside one word', async () => {
  expect((await lookUp(page, "don't", 1)).palabra).toBe("don't");
  expect((await lookUp(page, 'don\u2019t', 4)).palabra).toBe('don\u2019t');
  expect((await lookUp(page, 'trade-off', 1)).palabra).toBe('trade-off');
  expect((await lookUp(page, 'trade-off', 7)).palabra).toBe('trade-off');
});

test('returns the whole word after a native-style highlight splits it', async () => {
  await page.locator('#simulate-native-highlight').click();
  const span = page.locator('#book-content span.orm-annotation-highlight');
  await expect(span).toHaveCount(1);
  // The fixture split "harbour" right after its third letter.
  expect(
    await span.evaluate((node) => [
      (node.previousSibling as Text).data.slice(-3),
      node.textContent!.slice(0, 4),
    ]),
  ).toEqual(['har', 'bour']);

  expect((await lookUp(page, 'harbour', 1)).palabra).toBe('harbour');
  expect((await lookUp(page, 'harbour', 5)).palabra).toBe('harbour');
});

test('keeps working after the chapter is replaced without a reload', async () => {
  const container = await page.evaluateHandle(() => document.getElementById('book-content'));
  expect((await lookUp(page, 'ledger')).palabra).toBe('ledger');

  await page.locator('#next-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 2');
  expect((await lookUp(page, 'breakwater')).palabra).toBe('breakwater');
  expect((await lookUp(page, 'long-term')).palabra).toBe('long-term');

  await page.locator('#next-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 3');
  expect((await lookUp(page, 'channels')).palabra).toBe('channels');
  expect((await lookUp(page, 'Shallow', 1, '#book-content td')).palabra).toBe('Shallow');

  expect(await container.evaluate((node) => node === document.getElementById('book-content'))).toBe(true);
});

test('stays silent away from book words and without Alt', async () => {
  const centreOf = async (selector: string): Promise<Point> => {
    const locator = page.locator(selector).first();
    await locator.scrollIntoViewIfNeeded();
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  // Interface paragraph outside the book.
  await altClick(page, await charPoint(page, 'book', 1, '#ui-progress'));
  // Block figure and inline image.
  await altClick(page, await centreOf('#book-content .figure img'));
  await altClick(page, await centreOf('#book-content .inlineimage img'));

  // Margin below a paragraph, then right of its short last line.
  const blank = (spot: 'margin' | 'line-end') =>
    page.evaluate((spot) => {
      const paragraph = [...document.querySelectorAll('#book-content p')].find((candidate) => {
        const range = document.createRange();
        range.selectNodeContents(candidate);
        const last = [...range.getClientRects()].at(-1)!;
        return candidate.getBoundingClientRect().right - last.right > 80;
      })!;
      paragraph.scrollIntoView({ block: 'center' });
      const box = paragraph.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      const last = [...range.getClientRects()].at(-1)!;
      return spot === 'margin'
        ? { x: box.left + 40, y: box.bottom + 12 }
        : { x: last.right + 40, y: last.top + last.height / 2 };
    }, spot);
  await altClick(page, await blank('margin'));
  await altClick(page, await blank('line-end'));

  // A word, without Alt.
  const word = await charPoint(page, 'slowly');
  await page.mouse.click(word.x, word.y);

  // The host is created on the first lookup, so nothing above opened anything.
  await expect(page.locator('#lector-root')).toHaveCount(0);

  // Sentinel: proves the script is listening.
  await altClick(page, await charPoint(page, 'slowly'));
  expect((await answered(page)).palabra).toBe('slowly');
});

test('never creates a selection', async () => {
  await lookUp(page, 'keeper');
  expect(await selectionState()).toEqual({ text: '', collapsed: true });

  // A double click would select the word if mousedown were not prevented.
  await altClick(page, await charPoint(page, 'slowly'), { clickCount: 2 });
  expect(await selectionState()).toEqual({ text: '', collapsed: true });

  // So would a drag.
  const from = await charPoint(page, 'careful');
  await page.keyboard.down('Alt');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 150, from.y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  expect(await selectionState()).toEqual({ text: '', collapsed: true });
});

test('looks up a link word without following or downloading the link', async () => {
  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.url()));
  const url = page.url();

  expect((await lookUp(page, 'appendix')).palabra).toBe('appendix');
  await page.waitForTimeout(1000);

  expect(page.url()).toBe(url);
  expect(downloads).toEqual([]);
  expect(reader.browser.context.pages().filter((open) => open.url().includes('reader'))).toHaveLength(1);
});

test('leaves the book DOM identical and no paint behind', async () => {
  const before = await snapshotBook();
  for (const needle of ['slowly', 'architect', "don't", 'trade-off', 'appendix']) {
    await lookUp(page, needle);
  }
  await lookUp(page, 'Spring', 1, '#book-content td');
  await page.keyboard.press('Escape');
  await expect(dialogOf(page)).toHaveCount(0);
  expect(await snapshotBook()).toEqual(before);
  expect(await page.evaluate(() => CSS.highlights.size)).toBe(0);
});

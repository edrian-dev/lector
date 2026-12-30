// Option/Alt + click against the local fixture, with the extension loaded and
// a real mouse. All fixture prose is invented.
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { launchReaderBrowser, READER_URL, type LaunchedContext } from './extension';

interface Point {
  x: number;
  y: number;
}

interface Entry {
  palabra: string;
  oracion: string;
}

let browser: LaunchedContext;
let page: Page;
let logged: Promise<unknown>[];

test.beforeEach(async () => {
  browser = await launchReaderBrowser({ extension: true });
  page = await browser.context.newPage();
  logged = [];
  page.on('console', (message: ConsoleMessage) => {
    // Everything but resource errors, so stray logging would be noticed.
    if (message.type() === 'error') return;
    const [tag, payload] = message.args();
    logged.push(
      (async () => {
        const first: unknown = await tag?.jsonValue();
        return first === '[lector]' && payload ? await payload.jsonValue() : message.text();
      })(),
    );
  });
  await page.goto(READER_URL);
  await page.locator('#book-content p').first().waitFor();
});

test.afterEach(async () => {
  await browser.close();
});

const entries = async (): Promise<Entry[]> => (await Promise.all(logged)) as Entry[];
const words = async (): Promise<string[]> => (await entries()).map((entry) => entry.palabra);

/**
 * Viewport centre of the character `delta` positions into the first occurrence
 * of `needle` within the text of the first `scope` element that contains it.
 */
function charPoint(needle: string, delta = 1, scope = '#book-content p'): Promise<Point> {
  return page.evaluate(
    ({ needle, delta, scope }) => {
      const element = [...document.querySelectorAll(scope)].find((candidate) =>
        candidate.textContent?.includes(needle),
      );
      if (!element) throw new Error(`No ${scope} contains ${needle}`);
      element.scrollIntoView({ block: 'center' });
      let remaining = element.textContent!.indexOf(needle) + delta;
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (remaining < node.length) {
          const range = document.createRange();
          range.setStart(node, remaining);
          range.setEnd(node, remaining + 1);
          const rect = range.getBoundingClientRect();
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
        remaining -= node.length;
      }
      throw new Error('Offset beyond the text');
    },
    { needle, delta, scope },
  );
}

async function altClick(point: Point, options: { clickCount?: number } = {}): Promise<void> {
  await page.keyboard.down('Alt');
  await page.mouse.click(point.x, point.y, options);
  await page.keyboard.up('Alt');
}

async function lookUp(needle: string, delta = 1, scope?: string): Promise<Entry> {
  const count = logged.length;
  await altClick(await charPoint(needle, delta, scope));
  await expect.poll(() => logged.length, { message: `lookup of ${needle}` }).toBe(count + 1);
  return (await entries())[count]!;
}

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
  expect(await lookUp('slowly')).toEqual({
    palabra: 'slowly',
    oracion:
      'A careful keeper writes slowly and checks each figure twice, because a single wrong line can send a whole fleet onto the sandbar before dawn.',
  });
  expect((await lookUp('twice')).palabra).toBe('twice');
});

test('rebuilds a word split between text nodes', async () => {
  const expected = {
    palabra: 'architect',
    oracion: 'The architect decides where the sea wall ends, but the keeper decides when the gates may open.',
  };
  // Once on each side of the em boundary.
  expect(await lookUp('architect', 1)).toEqual(expected);
  expect(await lookUp('architect', 6)).toEqual(expected);
});

test('keeps apostrophes and hyphens inside one word', async () => {
  expect((await lookUp("don't", 1)).palabra).toBe("don't");
  expect((await lookUp('don\u2019t', 4)).palabra).toBe('don\u2019t');
  expect((await lookUp('trade-off', 1)).palabra).toBe('trade-off');
  expect((await lookUp('trade-off', 7)).palabra).toBe('trade-off');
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

  expect((await lookUp('harbour', 1)).palabra).toBe('harbour');
  expect((await lookUp('harbour', 5)).palabra).toBe('harbour');
});

test('keeps working after the chapter is replaced without a reload', async () => {
  const container = await page.evaluateHandle(() => document.getElementById('book-content'));
  expect((await lookUp('ledger')).palabra).toBe('ledger');

  await page.locator('#next-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 2');
  expect((await lookUp('breakwater')).palabra).toBe('breakwater');
  expect((await lookUp('long-term')).palabra).toBe('long-term');

  await page.locator('#next-chapter').click();
  await expect(page.locator('#book-content h1')).toContainText('Chapter 3');
  expect((await lookUp('channels')).palabra).toBe('channels');
  expect((await lookUp('Shallow', 1, '#book-content td')).palabra).toBe('Shallow');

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
  await altClick(await charPoint('book', 1, '#ui-progress'));
  // Block figure and inline image.
  await altClick(await centreOf('#book-content .figure img'));
  await altClick(await centreOf('#book-content .inlineimage img'));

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
  await altClick(await blank('margin'));
  await altClick(await blank('line-end'));

  // A word, without Alt.
  const word = await charPoint('slowly');
  await page.mouse.click(word.x, word.y);

  // Sentinel: proves the script is listening and nothing above was logged.
  await altClick(await charPoint('slowly'));
  await expect.poll(words).toEqual(['slowly']);
});

test('never creates a selection', async () => {
  await lookUp('keeper');
  expect(await selectionState()).toEqual({ text: '', collapsed: true });

  // A double click would select the word if mousedown were not prevented.
  await altClick(await charPoint('slowly'), { clickCount: 2 });
  expect(await selectionState()).toEqual({ text: '', collapsed: true });

  // So would a drag.
  const from = await charPoint('careful');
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

  expect((await lookUp('appendix')).palabra).toBe('appendix');
  await page.waitForTimeout(1000);

  expect(page.url()).toBe(url);
  expect(downloads).toEqual([]);
  expect(browser.context.pages().filter((open) => open.url().includes('reader'))).toHaveLength(1);
});

test('leaves the book DOM identical and paints nothing', async () => {
  const before = await snapshotBook();
  for (const needle of ['slowly', 'architect', "don't", 'trade-off', 'appendix']) {
    await lookUp(needle);
  }
  await lookUp('Spring', 1, '#book-content td');
  expect(await snapshotBook()).toEqual(before);
  expect(await page.evaluate(() => CSS.highlights.size)).toBe(0);
});

// Shared helpers for driving the fixture with a real mouse.
import { expect, type Page } from '@playwright/test';
import { launchReaderBrowser, READER_URL, type LaunchedContext } from './extension';

export interface Point {
  x: number;
  y: number;
}

export interface Reader {
  browser: LaunchedContext;
  page: Page;
  /** Every request seen, to prove that nothing leaves the machine. */
  requests: string[];
}

export async function openReader(): Promise<Reader> {
  const browser = await launchReaderBrowser({ extension: true });
  const requests: string[] = [];
  browser.context.on('request', (request) => requests.push(request.url()));
  const page = await browser.context.newPage();
  await page.goto(READER_URL);
  await page.locator('#book-content p').first().waitFor();
  return { browser, page, requests };
}

export async function closeReader({ browser, requests }: Reader): Promise<void> {
  await browser.close();
  expect(requests.filter((url) => !/^(http:\/\/localhost:5179\/|chrome-extension:\/\/)/.test(url))).toEqual([]);
}

export const dialogOf = (page: Page) => page.locator('#lector-root [role="dialog"]');

/**
 * Viewport centre of the character `delta` positions into the first occurrence
 * of `needle` within the text of the first `scope` element that contains it.
 */
export function charPoint(page: Page, needle: string, delta = 1, scope = '#book-content p'): Promise<Point> {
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
          const rect = range.getClientRects()[0]!;
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
        remaining -= node.length;
      }
      throw new Error('Offset beyond the text');
    },
    { needle, delta, scope },
  );
}

export async function altClick(page: Page, point: Point, options: { clickCount?: number } = {}): Promise<void> {
  await page.keyboard.down('Alt');
  await page.mouse.click(point.x, point.y, options);
  await page.keyboard.up('Alt');
}

/** Waits for the answer and returns what the tooltip says about the word. */
export async function answered(page: Page): Promise<{ palabra: string; oracion: string }> {
  const dialog = dialogOf(page);
  await expect(dialog).toHaveAttribute('data-estado', 'listo');
  const palabra = (await dialog.locator('h2').textContent())!;
  await expect(dialog.locator('.sentence mark')).toHaveText(palabra);
  return { palabra, oracion: (await dialog.locator('.sentence').textContent())! };
}

/** Closes any open tooltip, so it cannot cover the next word, and looks one up. */
export async function lookUp(page: Page, needle: string, delta = 1, scope?: string) {
  await page.keyboard.press('Escape');
  await altClick(page, await charPoint(page, needle, delta, scope));
  return answered(page);
}

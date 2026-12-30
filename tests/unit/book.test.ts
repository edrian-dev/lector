import { describe, expect, it } from 'vitest';
import { chapterUrl, parsePath, parseTitle } from '../../src/core/book';

describe('parsePath', () => {
  it('splits a chapter path into book and chapter', () => {
    expect(parsePath('/library/view/invented-book/9990001/ch01.html')).toEqual({
      libroId: 'invented-book/9990001',
      capituloId: 'ch01.html',
    });
  });

  it.each([
    '/reader.html',
    '/library/view/invented-book/ch01.html',
    '/library/view/a/b/c/d.html',
    '/library/view/a//d.html',
    '/library/view/a/b/',
    '/other/view/a/b/c.html',
    '',
    '%%%',
  ])('files %j under other books', (pathname) => {
    expect(parsePath(pathname)).toEqual({ libroId: 'otros', capituloId: pathname });
  });
});

describe('parseTitle', () => {
  it.each([
    ['Chapter 1. Tides | The Harbour Handbook', 'Chapter 1. Tides', 'The Harbour Handbook'],
    ['  Pipes | Filters | The Book  ', 'Pipes | Filters', 'The Book'],
    ['Only a title', 'Only a title', ''],
    ['A|B', 'A|B', ''],
    ['', '', ''],
  ])('reads %j', (title, capitulo, libro) => {
    expect(parseTitle(title)).toEqual({ capitulo, libro });
  });

  it('caps both parts', () => {
    const { capitulo, libro } = parseTitle(`${'a'.repeat(300)} | ${'b'.repeat(300)}`);
    expect([capitulo.length, libro.length]).toEqual([200, 200]);
  });
});

describe('chapterUrl', () => {
  const origin = 'https://learning.oreilly.com';

  it('joins the reader origin and the path', () => {
    expect(chapterUrl(origin, '/library/view/invented-book/9990001/ch01.html')).toBe(
      `${origin}/library/view/invented-book/9990001/ch01.html`,
    );
    expect(chapterUrl('http://localhost:5179', '/reader.html')).toBe('http://localhost:5179/reader.html');
  });

  // An imported file can hold any string that starts with a slash, or not.
  it.each([
    'javascript:alert(1)',
    'https://example.invalid/x',
    '//example.invalid/x',
    '/\\example.invalid/x',
    '\\\\example.invalid',
    '/\t/example.invalid',
    '/\n/example.invalid',
    '/a\u0000b',
    'data:text/html,x',
    'ch01.html',
    '',
    ' /a',
  ])('gives no link for %j', (pathname) => {
    expect(chapterUrl(origin, pathname)).toBeNull();
  });

  it.each(['/@example.invalid', '/.evil', '/:443@x', '/%2F%2Fx', '/a?b=javascript:1#c'])(
    'stays on the reader origin for %j',
    (pathname) => {
      expect(new URL(chapterUrl(origin, pathname)!).origin).toBe(origin);
    },
  );
});

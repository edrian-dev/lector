// Which book and chapter a saved place belongs to, and the link back to it.

export const TITLE_LIMIT = 200;
/** Files anything that is not a chapter of a book. */
export const OTHER_BOOK = 'otros';

export interface ChapterRef {
  libroId: string;
  capituloId: string;
}

export interface Titles {
  libro: string;
  capitulo: string;
}

const CHAPTER_PATH = /^\/library\/view\/([^/]+\/[^/]+)\/([^/]+)$/;

export function parsePath(pathname: string): ChapterRef {
  const match = CHAPTER_PATH.exec(pathname);
  return match ? { libroId: match[1]!, capituloId: match[2]! } : { libroId: OTHER_BOOK, capituloId: pathname };
}

const cap = (text: string) => text.trim().slice(0, TITLE_LIMIT);

/** "<chapter> | <book>": the last separator wins. */
export function parseTitle(title: string): Titles {
  const whole = title.trim();
  const at = whole.lastIndexOf(' | ');
  if (at < 0) return { capitulo: cap(whole), libro: '' };
  return { capitulo: cap(whole.slice(0, at)), libro: cap(whole.slice(at + 3)) };
}

/**
 * The address of a saved chapter, or null. The path may come from an imported
 * file, so only a plain absolute path of the reader is accepted: URL parsing
 * reads "\" as "/" and drops tabs and newlines, which would change the host.
 */
export function chapterUrl(origin: string, pathname: string): string | null {
  // eslint-disable-next-line no-control-regex
  if (!pathname.startsWith('/') || pathname.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(pathname)) return null;
  const url = new URL(origin + pathname);
  return url.origin === origin ? url.href : null;
}

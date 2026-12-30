// Text clean-up shared by the dictionary converters.

/** Longest definition or list of equivalents kept, in characters. */
export const MAX_TEXT = 300;
/** Longest English sense gloss kept, in characters. */
export const MAX_GLOSS = 160;

/** Removes wiki markup, the few entities that survive extraction and invisible characters. */
export function cleanText(text: string): string {
  return text
    .replace(/\[\[(?:[^\][|]*\|)?([^\][|]*)\]\]/g, '$1')
    .replace(/''+/g, '')
    .replaceAll('&nbsp;', ' ')
    .replace(/[\u00ad\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cuts absurdly long text at a word boundary, marking the cut. */
export function cap(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 0 ? space : max).replace(/[\s,;:]+$/, '')}…`;
}

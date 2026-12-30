// Finds saved words again in the text of a chapter. Read-only, exact matching
// only: a context that is missing or repeated is not painted, never guessed.
import { tokenize, type WordMatch } from './segment';
import { CONTEXT_LENGTH, type Aparicion } from './store/types';
import { BLOCK_SELECTOR, buildTextMap, closestBlock, type TextMap } from './text-map';

export { CONTEXT_LENGTH };

export interface Context {
  exacto: string;
  prefijo: string;
  sufijo: string;
}

/** The text of one block with whitespace runs collapsed, and a word in it. */
export interface Snapshot {
  text: string;
  start: number;
  end: number;
}

export type Anchor =
  | { estado: 'localizada'; range: Range }
  | { estado: 'no-localizada' | 'ambigua' };

// Never part of a context, so no match runs from one block into the next.
const BLOCK_END = '\u0000';
const SPACE = /\s/;

/** Collapses whitespace runs; `origin[i]` is where character i came from. */
function collapse(raw: string): { text: string; origin: number[] } {
  let text = '';
  const origin: number[] = [];
  let spaced = false;
  for (let at = 0; at < raw.length; at += 1) {
    const space = SPACE.test(raw[at]!);
    if (space && spaced) continue;
    spaced = space;
    text += space ? ' ' : raw[at];
    origin.push(at);
  }
  return { text, origin };
}

const flat = (value: string): string => collapse(value).text;

/** Where `range` sits in its block, or null when it is not inside one block. */
export function snapshot(root: Element, range: Range): Snapshot | null {
  const block = closestBlock(range.startContainer, root);
  if (!block) return null;
  const map = buildTextMap(block);
  const from = map.offsetOf(range.startContainer, range.startOffset);
  const to = map.offsetOf(range.endContainer, range.endOffset);
  if (from === null || to === null) return null;
  const { text, origin } = collapse(map.text);
  const at = (offset: number) => {
    const found = origin.findIndex((original) => original >= offset);
    return found < 0 ? text.length : found;
  };
  return { text, start: at(from), end: at(to) };
}

/** The exact text and at most CONTEXT_LENGTH characters of the block around it. */
export function contextAt(text: string, start: number, end: number): Context {
  let prefijo = text.slice(Math.max(0, start - CONTEXT_LENGTH), start);
  let sufijo = text.slice(end, end + CONTEXT_LENGTH);
  // Blank space at the edges of a block is layout, not content.
  if (start <= CONTEXT_LENGTH) prefijo = prefijo.trimStart();
  if (text.length - end <= CONTEXT_LENGTH) sufijo = sufijo.trimEnd();
  // Half of a surrogate pair is not text.
  prefijo = prefijo.replace(/^[\udc00-\udfff]/, '');
  sufijo = sufijo.replace(/[\ud800-\udbff]$/, '');
  return { exacto: text.slice(start, end), prefijo, sufijo };
}

export function contextOf(root: Element, range: Range): Context | null {
  const found = snapshot(root, range);
  return found && contextAt(found.text, found.start, found.end);
}

interface Block {
  start: number;
  text: string;
  /** Split into words only when a place in this block is a candidate. */
  words?: WordMatch[];
  map: TextMap;
  origin: number[];
}

/** The last block that starts at or before `position`. */
function blockAt(blocks: readonly Block[], position: number): Block {
  let low = 0;
  let high = blocks.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (blocks[middle]!.start <= position) low = middle;
    else high = middle - 1;
  }
  return blocks[low]!;
}

/** Whether `position` falls inside a word, as `segment.ts` tells words apart. */
function splitsWord(block: Block, position: number): boolean {
  block.words ??= tokenize(block.text);
  return block.words.some(({ start, end }) => start < position && position < end);
}

/**
 * One result per appearance, by id. Null while the chapter has no text, so
 * that nothing is concluded from content that has not arrived.
 */
export function anchorAll(root: Element, apariciones: readonly Aparicion[]): Map<string, Anchor> | null {
  const blocks: Block[] = [];
  let chapter = '';
  for (const element of root.querySelectorAll(BLOCK_SELECTOR)) {
    const map = buildTextMap(element);
    const { text, origin } = collapse(map.text);
    if (!text.trim()) continue;
    blocks.push({ start: chapter.length, text, map, origin });
    chapter += text + BLOCK_END;
  }
  if (blocks.length === 0) return null;

  const locate = (saved: Aparicion): Anchor => {
    const exacto = flat(saved.exacto);
    const prefijo = flat(saved.prefijo);
    const sufijo = flat(saved.sufijo);
    const needle = prefijo + exacto + sufijo;
    let match: { block: Block; start: number } | null = null;

    for (let at = chapter.indexOf(needle); exacto && at >= 0; at = chapter.indexOf(needle, at + 1)) {
      const block = blockAt(blocks, at);
      const start = at - block.start + prefijo.length;
      const end = start + exacto.length;
      // It counts only if saving it would store this very context: a context
      // shorter than the cap therefore has to reach the edge of its block.
      const here = contextAt(block.text, start, end);
      if (here.prefijo !== prefijo || here.sufijo !== sufijo) continue;
      if (splitsWord(block, start) || splitsWord(block, end)) continue;
      if (match) return { estado: 'ambigua' };
      match = { block, start };
    }
    if (!match) return { estado: 'no-localizada' };

    const { block, start } = match;
    const from = block.origin[start];
    const last = block.origin[start + exacto.length - 1];
    const range = from === undefined || last === undefined ? null : block.map.rangeFor(from, last + 1);
    return range ? { estado: 'localizada', range } : { estado: 'no-localizada' };
  };
  // A word read in an image has no place in the text.
  const written = apariciones.filter((item) => item.tipo !== 'imagen');
  return new Map(written.map((item) => [item.id, locate(item)]));
}

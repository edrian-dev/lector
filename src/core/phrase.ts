// Turns a selection of the book into a phrase of whole words. Read-only: the
// selection itself is never changed.
import { sentenceAt, tokenize } from './segment';
import { buildTextMap, closestBlock } from './text-map';

export const PHRASE_LIMIT = 300;

export interface Phrase {
  /** The phrase, with whitespace runs collapsed. */
  exacto: string;
  /** Where it sits in `text`, the collapsed text of its block. */
  start: number;
  end: number;
  text: string;
  /** The sentence or sentences around it. */
  oracion: string;
  offsetInSentence: number;
  /** A range of our own over the whole words. */
  range: Range;
}

export type PhraseResult = Phrase | { error: 'varios-bloques' | 'demasiado-larga' };

interface Selected {
  node: Text;
  from: number;
  to: number;
}

/** The first and last selected characters that are not blank, by text node. */
function selectedText(range: Range): Selected[] {
  const common = range.commonAncestorContainer;
  const walker = common.ownerDocument!.createTreeWalker(common, NodeFilter.SHOW_TEXT);
  const found: Selected[] = [];
  let node = common.nodeType === Node.TEXT_NODE ? (common as Text) : (walker.nextNode() as Text | null);
  for (; node; node = walker.nextNode() as Text | null) {
    if (!range.intersectsNode(node)) continue;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    const piece = node.data.slice(start, end);
    if (!piece.trim()) continue;
    found.push({
      node,
      from: start + piece.length - piece.trimStart().length,
      to: start + piece.trimEnd().length,
    });
  }
  return found;
}

const collapse = (value: string): string => value.replace(/\s+/g, ' ');

/** Null when there is no word of the book selected. */
export function selectionToPhrase(root: Element, range: Range): PhraseResult | null {
  if (range.collapsed || !root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const selected = selectedText(range);
  const first = selected[0];
  const last = selected.at(-1);
  if (!first || !last) return null;

  const block = closestBlock(first.node, root);
  if (selected.some(({ node }) => closestBlock(node, root) !== block)) return { error: 'varios-bloques' };
  if (!block) return null;

  const map = buildTextMap(block);
  const from = map.offsetOf(first.node, first.from);
  const to = map.offsetOf(last.node, last.to);
  if (from === null || to === null) return null;
  const words = tokenize(map.text).filter((word) => word.end > from && word.start < to);
  if (words.length === 0) return null;
  const start = words[0]!.start;
  const end = words.at(-1)!.end;

  const exacto = collapse(map.text.slice(start, end));
  if (exacto.length > PHRASE_LIMIT) return { error: 'demasiado-larga' };
  const whole = map.rangeFor(start, end);
  const opening = sentenceAt(map.text, start);
  const closing = sentenceAt(map.text, end - 1);
  if (!whole || !opening || !closing) return null;

  const text = collapse(map.text);
  const at = collapse(map.text.slice(0, start)).length;
  return {
    exacto,
    start: at,
    end: at + exacto.length,
    text,
    oracion: collapse(map.text.slice(opening.start, closing.end)),
    offsetInSentence: collapse(map.text.slice(opening.start, start)).length,
    range: whole,
  };
}

// Flattens one block element into plain text, with a two-way map between text
// offsets and (text node, offset) pairs. Read-only: never mutates the tree.

export const BLOCK_SELECTOR =
  'p, li, td, th, h1, h2, h3, h4, h5, h6, dt, dd, figcaption, caption, pre';

const SKIPPED_SELECTOR = 'script, style, template';

export interface TextPosition {
  node: Text;
  offset: number;
}

/** Which node wins at a boundary: the one starting there or the one ending there. */
export type Bias = 'start' | 'end';

export interface TextMap {
  text: string;
  offsetOf(node: Node, offset: number): number | null;
  positionAt(offset: number, bias?: Bias): TextPosition | null;
  rangeFor(start: number, end: number): Range | null;
}

interface Piece {
  node: Text;
  start: number;
  end: number;
}

/** Moves the walker past the current node and its whole subtree. */
function skipSubtree(walker: TreeWalker): Node | null {
  do {
    const sibling = walker.nextSibling();
    if (sibling) return sibling;
  } while (walker.parentNode());
  return null;
}

export function buildTextMap(block: Element): TextMap {
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const starts = new Map<Node, number>();
  const pieces: Piece[] = [];
  let text = '';

  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      starts.set(textNode, text.length);
      if (textNode.length > 0) {
        pieces.push({ node: textNode, start: text.length, end: text.length + textNode.length });
        text += textNode.data;
      }
    } else {
      const element = node as Element;
      // A line break or a nested block separates words but maps to no node.
      // The nested block's own text belongs to that block, not to this one.
      const separates = element.matches(`br, ${BLOCK_SELECTOR}`);
      if (separates) text += '\n';
      if (separates || element.matches(SKIPPED_SELECTOR)) {
        node = skipSubtree(walker);
        continue;
      }
    }
    node = walker.nextNode();
  }

  function offsetOf(target: Node, offset: number): number | null {
    const start = starts.get(target);
    if (start === undefined || offset < 0 || offset > (target as Text).length) return null;
    return start + offset;
  }

  function positionAt(offset: number, bias: Bias = 'start'): TextPosition | null {
    const inside = pieces.find(({ start, end }) =>
      bias === 'start' ? start <= offset && offset < end : start < offset && offset <= end,
    );
    const piece =
      inside ??
      pieces.find(({ start, end }) => (bias === 'start' ? end === offset : start === offset));
    return piece ? { node: piece.node, offset: offset - piece.start } : null;
  }

  function rangeFor(start: number, end: number): Range | null {
    if (start > end) return null;
    const from = positionAt(start, 'start');
    const to = start === end ? from : positionAt(end, 'end');
    if (!from || !to) return null;
    const range = doc.createRange();
    range.setStart(from.node, from.offset);
    range.setEnd(to.node, to.offset);
    return range;
  }

  return { text, offsetOf, positionAt, rangeFor };
}

/** Nearest block around `node` that lies strictly inside `root`. */
export function closestBlock(node: Node, root: Element): Element | null {
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const block = element?.closest(BLOCK_SELECTOR);
  return block && block !== root && root.contains(block) ? block : null;
}

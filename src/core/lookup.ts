import { sentenceAt, wordAt } from './segment';
import { buildTextMap, closestBlock } from './text-map';

export interface Lookup {
  /** The word. */
  palabra: string;
  /** The sentence that contains it. */
  oracion: string;
  /** Where the word sits in the original text nodes. */
  range: Range;
}

/** Word and sentence at a caret position inside `root`, or null. */
export function lookupAt(root: Element, node: Node, offset: number): Lookup | null {
  if (node.nodeType !== Node.TEXT_NODE || !root.contains(node)) return null;
  const block = closestBlock(node, root);
  if (!block) return null;

  const map = buildTextMap(block);
  const position = map.offsetOf(node, offset);
  if (position === null) return null;

  const word = wordAt(map.text, position);
  if (!word) return null;
  const sentence = sentenceAt(map.text, word.start);
  const range = map.rangeFor(word.start, word.end);
  if (!sentence || !range) return null;

  return { palabra: word.word, oracion: sentence.sentence, range };
}

export interface Caret {
  node: Node;
  offset: number;
}

/**
 * Caret closest to a viewport point. The browser answers with the nearest
 * caret even far from any text, so callers must hit-test the result.
 */
export function caretAt(x: number, y: number): Caret | null {
  if (typeof document.caretPositionFromPoint === 'function') {
    const position = document.caretPositionFromPoint(x, y);
    return position ? { node: position.offsetNode, offset: position.offset } : null;
  }
  const range = document.caretRangeFromPoint(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

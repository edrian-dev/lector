// Where to put the tooltip so that it never covers the word it explains.

export const VIEWPORT_MARGIN = 8;
// Below this height a scrolling tooltip is no longer usable.
const MIN_HEIGHT = 96;

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Side = 'top' | 'bottom' | 'right' | 'left';

export interface Placement {
  left: number;
  top: number;
  side: Side;
  /** Set when the tooltip must scroll inside a shorter box to fit. */
  maxHeight?: number;
}

export interface PlacementInput {
  /** One box per line fragment of the word. */
  anchorRects: readonly Box[];
  size: Size;
  viewport: Size;
  gap: number;
  /**
   * Boxes that must stay uncovered too, such as the reader's own menu. When
   * given, below is the last choice and nothing is ever covered if possible.
   */
  avoid?: readonly Box[];
}

const union = (rects: readonly Box[]): Box => ({
  left: Math.min(...rects.map((rect) => rect.left)),
  top: Math.min(...rects.map((rect) => rect.top)),
  right: Math.max(...rects.map((rect) => rect.right)),
  bottom: Math.max(...rects.map((rect) => rect.bottom)),
});

/**
 * The top right corner of the viewport, for a panel that belongs to no text;
 * below or left of anything it would cover there.
 */
export function placeCorner(
  size: Size,
  viewport: Size,
  avoid: readonly Box[],
): { left: number; top: number } {
  const corner = { left: Math.max(VIEWPORT_MARGIN, viewport.width - size.width - VIEWPORT_MARGIN), top: VIEWPORT_MARGIN };
  const hit = avoid.filter(
    (box) =>
      corner.left < box.right &&
      corner.left + size.width > box.left &&
      corner.top < box.bottom &&
      corner.top + size.height > box.top,
  );
  if (hit.length === 0) return corner;
  const { left, bottom } = union(hit);
  if (bottom + VIEWPORT_MARGIN + size.height <= viewport.height - VIEWPORT_MARGIN) {
    return { left: corner.left, top: bottom + VIEWPORT_MARGIN };
  }
  return { left: Math.max(VIEWPORT_MARGIN, left - size.width - VIEWPORT_MARGIN), top: corner.top };
}

const clamp = (value: number, size: number, limit: number): number =>
  Math.max(VIEWPORT_MARGIN, Math.min(value, limit - size - VIEWPORT_MARGIN));

/**
 * Tries above, below, right and left of the union of the boxes. If the full
 * size fits nowhere, it shrinks into the taller of the rooms above and below.
 * If even that is unusable, it takes the side with most room and clamps to the
 * viewport: only then may it overlap the word.
 */
export function placeTooltip({ anchorRects, size, viewport, gap, avoid }: PlacementInput): Placement {
  // Beside the union of everything, nothing of it can be covered.
  const word = union([...anchorRects, ...(avoid ?? [])]);
  const [first, second] = avoid ? (['right', 'left'] as const) : (['bottom', undefined] as const);
  const room: Record<Side, number> = {
    top: word.top - gap - VIEWPORT_MARGIN,
    bottom: viewport.height - word.bottom - gap - VIEWPORT_MARGIN,
    right: viewport.width - word.right - gap - VIEWPORT_MARGIN,
    left: word.left - gap - VIEWPORT_MARGIN,
  };
  const centredLeft = clamp((word.left + word.right - size.width) / 2, size.width, viewport.width);
  const centredTop = clamp((word.top + word.bottom - size.height) / 2, size.height, viewport.height);

  const at = (side: Side, height: number): Placement => {
    switch (side) {
      case 'top':
        return { side, left: centredLeft, top: word.top - gap - height };
      case 'bottom':
        return { side, left: centredLeft, top: word.bottom + gap };
      case 'right':
        return { side, left: word.right + gap, top: centredTop };
      case 'left':
        return { side, left: word.left - gap - size.width, top: centredTop };
    }
  };

  const fitsWidth = size.width <= viewport.width - 2 * VIEWPORT_MARGIN;
  const fitsHeight = size.height <= viewport.height - 2 * VIEWPORT_MARGIN;
  const fits = (side: Side) =>
    side === 'top' || side === 'bottom'
      ? fitsWidth && size.height <= room[side]
      : fitsHeight && size.width <= room[side];
  const order: Side[] = second
    ? ['top', first, second, 'bottom']
    : ['top', 'bottom', 'right', 'left'];
  for (const side of order) {
    if (fits(side)) return at(side, size.height);
  }

  const vertical = room.top >= room.bottom ? 'top' : 'bottom';
  if (fitsWidth && room[vertical] >= Math.min(MIN_HEIGHT, size.height)) {
    return { ...at(vertical, room[vertical]), maxHeight: room[vertical] };
  }

  // Too tall for any place, but narrow enough to sit beside the selection.
  if (avoid) {
    const side = (['right', 'left'] as const).find((name) => size.width <= room[name]);
    const height = viewport.height - 2 * VIEWPORT_MARGIN;
    if (side) return { side, left: at(side, height).left, top: VIEWPORT_MARGIN, maxHeight: height };
  }

  const widest = (Object.keys(room) as Side[]).reduce((best, side) =>
    room[side] > room[best] ? side : best,
  );
  const fallback = at(widest, size.height);
  const height = Math.min(size.height, viewport.height - 2 * VIEWPORT_MARGIN);
  return {
    side: widest,
    left: clamp(fallback.left, size.width, viewport.width),
    top: clamp(fallback.top, height, viewport.height),
    maxHeight: height,
  };
}

/**
 * Where a scrolling area must be to show an item, or null when it already
 * does. Positions are measured from the top of the content of the area.
 */
export function revealScroll(
  view: { scrollTop: number; height: number },
  item: { top: number; bottom: number },
  margin = VIEWPORT_MARGIN,
): number | null {
  if (item.top >= view.scrollTop && item.bottom <= view.scrollTop + view.height) return null;
  // Its start matters most: of an item that does not fit, show the beginning.
  const fits = item.bottom - item.top + margin <= view.height;
  const below = item.top >= view.scrollTop;
  const target = below && fits ? item.bottom + margin - view.height : item.top - margin;
  return Math.max(0, target);
}

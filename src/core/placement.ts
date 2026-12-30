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
}

const clamp = (value: number, size: number, limit: number): number =>
  Math.max(VIEWPORT_MARGIN, Math.min(value, limit - size - VIEWPORT_MARGIN));

/**
 * Tries above, below, right and left of the union of the boxes. If the full
 * size fits nowhere, it shrinks into the taller of the rooms above and below.
 * If even that is unusable, it takes the side with most room and clamps to the
 * viewport: only then may it overlap the word.
 */
export function placeTooltip({ anchorRects, size, viewport, gap }: PlacementInput): Placement {
  const word: Box = {
    left: Math.min(...anchorRects.map((rect) => rect.left)),
    top: Math.min(...anchorRects.map((rect) => rect.top)),
    right: Math.max(...anchorRects.map((rect) => rect.right)),
    bottom: Math.max(...anchorRects.map((rect) => rect.bottom)),
  };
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
  for (const side of ['top', 'bottom'] as const) {
    if (fitsWidth && size.height <= room[side]) return at(side, size.height);
  }
  for (const side of ['right', 'left'] as const) {
    if (fitsHeight && size.width <= room[side]) return at(side, size.height);
  }

  const vertical = room.top >= room.bottom ? 'top' : 'bottom';
  if (fitsWidth && room[vertical] >= Math.min(MIN_HEIGHT, size.height)) {
    return { ...at(vertical, room[vertical]), maxHeight: room[vertical] };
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

import { describe, expect, it } from 'vitest';
import { placeCorner, placeTooltip, VIEWPORT_MARGIN, type Box } from '../../src/core/placement';

const viewport = { width: 1000, height: 800 };
const size = { width: 300, height: 200 };
const gap = 8;
const word = (left: number, top: number, width = 60, height = 20): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

function place(anchorRects: Box[], over: Partial<typeof viewport> = {}, box = size) {
  const view = { ...viewport, ...over };
  const result = placeTooltip({ anchorRects, size: box, viewport: view, gap });
  const height = Math.min(box.height, result.maxHeight ?? box.height);
  const tooltip = {
    left: result.left,
    top: result.top,
    right: result.left + box.width,
    bottom: result.top + height,
  };
  const overlaps = anchorRects.some(
    (rect) =>
      tooltip.left < rect.right &&
      tooltip.right > rect.left &&
      tooltip.top < rect.bottom &&
      tooltip.bottom > rect.top,
  );
  const inside =
    tooltip.left >= 0 && tooltip.top >= 0 && tooltip.right <= view.width && tooltip.bottom <= view.height;
  return { ...result, overlaps, inside };
}

describe('placeTooltip', () => {
  it('goes above the word, centred on it', () => {
    expect(place([word(400, 500)])).toMatchObject({
      side: 'top',
      left: 280,
      top: 292,
      overlaps: false,
      inside: true,
    });
  });

  it('goes below near the top', () => {
    expect(place([word(400, 40)])).toMatchObject({ side: 'bottom', top: 68, overlaps: false, inside: true });
  });

  it('is clamped near the edges', () => {
    expect(place([word(940, 500)])).toMatchObject({
      side: 'top',
      left: 1000 - 300 - VIEWPORT_MARGIN,
      overlaps: false,
      inside: true,
    });
    expect(place([word(0, 500)])).toMatchObject({ left: VIEWPORT_MARGIN, overlaps: false, inside: true });
  });

  it('avoids both lines of a wrapped word', () => {
    const rects = [word(800, 300, 150), word(20, 334, 90)];
    const result = place(rects);
    expect(result).toMatchObject({ side: 'top', top: 92, overlaps: false, inside: true });
    expect(place([word(800, 100, 150), word(20, 134, 90)])).toMatchObject({
      side: 'bottom',
      top: 162,
      overlaps: false,
    });
  });

  it('uses a side when there is no room above or below', () => {
    expect(place([word(100, 100)], { height: 230 })).toMatchObject({ side: 'right', overlaps: false, inside: true });
    expect(place([word(900, 100)], { height: 230 })).toMatchObject({ side: 'left', overlaps: false, inside: true });
  });

  it('shrinks into the larger vertical room before covering the word', () => {
    const result = place([word(120, 220)], { width: 480, height: 400 }, { width: 420, height: 360 });
    expect(result).toMatchObject({ side: 'top', maxHeight: 220 - gap - VIEWPORT_MARGIN, overlaps: false, inside: true });
  });

  it('clamps inside a viewport where nothing fits', () => {
    const result = place([word(20, 40, 40)], { width: 90, height: 100 }, { width: 80, height: 90 });
    expect(result.inside).toBe(true);
    expect(result.left).toBeGreaterThanOrEqual(0);
    expect(result.top).toBeGreaterThanOrEqual(0);
  });
});

describe('placeTooltip avoiding the native menu', () => {
  // The menu of the reader: 408 x 43, 10 px below the selection.
  const menu = (selection: Box): Box => word((selection.left + selection.right) / 2 - 204, selection.bottom + 10, 408, 43);
  const big = { width: 420, height: 360 };

  function avoiding(selection: Box, box = big, over: Partial<typeof viewport> = {}) {
    const view = { ...viewport, ...over };
    const avoid = [menu(selection)];
    const result = placeTooltip({ anchorRects: [selection], size: box, viewport: view, gap, avoid });
    const height = Math.min(box.height, result.maxHeight ?? box.height);
    const tooltip = { left: result.left, top: result.top, right: result.left + box.width, bottom: result.top + height };
    const hits = [selection, ...avoid].filter(
      (r) => tooltip.left < r.right && tooltip.right > r.left && tooltip.top < r.bottom && tooltip.bottom > r.top,
    );
    const inside = tooltip.left >= 0 && tooltip.top >= 0 && tooltip.right <= view.width && tooltip.bottom <= view.height;
    return { ...result, hits: hits.length, inside };
  }

  it('goes above when it fits', () => {
    expect(avoiding(word(400, 500, 200))).toMatchObject({ side: 'top', hits: 0, inside: true });
  });

  it('goes to a side, not below the selection, when above does not fit', () => {
    expect(avoiding(word(150, 100, 100), big, { width: 1100 })).toMatchObject({ side: 'right', hits: 0, inside: true });
    expect(avoiding(word(850, 100, 100), big, { width: 1100 })).toMatchObject({ side: 'left', hits: 0, inside: true });
  });

  it('goes below the menu when neither above nor a side has room', () => {
    const result = avoiding(word(200, 100, 600));
    expect(result).toMatchObject({ side: 'bottom', top: 100 + 20 + 10 + 43 + gap, hits: 0, inside: true });
  });

  it('shrinks rather than cover anything', () => {
    const result = avoiding(word(300, 280, 400), big, { height: 500 });
    expect(result).toMatchObject({ side: 'top', maxHeight: 280 - gap - VIEWPORT_MARGIN, hits: 0, inside: true });
  });

  it('leaves the placement of a word as it was when there is nothing to avoid', () => {
    expect(place([word(100, 100)])).toMatchObject({ side: 'bottom', top: 128 });
  });
});

describe('placeCorner', () => {
  const box = { width: 420, height: 200 };

  it('uses the top right corner', () => {
    expect(placeCorner(box, viewport, [])).toEqual({ left: 1000 - 420 - VIEWPORT_MARGIN, top: VIEWPORT_MARGIN });
  });

  it('moves below, or else left of, what it must not cover', () => {
    expect(placeCorner(box, viewport, [word(500, 20, 408, 43)])).toMatchObject({ top: 63 + VIEWPORT_MARGIN });
    expect(placeCorner({ width: 300, height: 700 }, viewport, [word(590, 150, 408, 43)])).toEqual({
      left: 590 - 300 - VIEWPORT_MARGIN,
      top: VIEWPORT_MARGIN,
    });
  });
});

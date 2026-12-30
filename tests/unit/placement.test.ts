import { describe, expect, it } from 'vitest';
import { placeTooltip, VIEWPORT_MARGIN, type Box } from '../../src/core/placement';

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

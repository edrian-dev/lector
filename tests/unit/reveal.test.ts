import { describe, expect, it } from 'vitest';
import { revealScroll } from '../../src/core/placement';

// A scrolling area 100 high. Positions are measured from the top of its content.
const view = { scrollTop: 0, height: 100 };

describe('revealScroll', () => {
  it('leaves an item that is already in view where it is', () => {
    expect(revealScroll(view, { top: 20, bottom: 60 })).toBeNull();
  });

  it('scrolls just enough to show an item below, with a margin', () => {
    expect(revealScroll(view, { top: 240, bottom: 270 }, 8)).toBe(178);
  });

  it('scrolls up to an item above', () => {
    expect(revealScroll({ scrollTop: 300, height: 100 }, { top: 240, bottom: 270 }, 8)).toBe(232);
  });

  it('shows the start of an item taller than the area', () => {
    expect(revealScroll(view, { top: 150, bottom: 400 }, 8)).toBe(142);
  });

  it('never scrolls before the start', () => {
    expect(revealScroll({ scrollTop: 50, height: 100 }, { top: 2, bottom: 20 }, 8)).toBe(0);
  });
});

// Shows the saved meaning while the pointer rests on a marked word. Nothing is
// added to the book: the word under the pointer is found through the caret.
import { hideCard, showCard } from '../ui/card';
import { isTooltipOpen } from '../ui/tooltip';
import { caretAt } from './caret';
import { BOOK_CONTENT_ID, type Mark, type Marks } from './marks';

const DELAY_MS = 350;
const THROTTLE_MS = 60;

const keyOf = (mark: Mark) => mark.items.map((item) => item.aparicion.id).join();

function markAt(marks: readonly Mark[], x: number, y: number): Mark | null {
  const caret = caretAt(x, y);
  if (!caret) return null;
  for (const mark of marks) {
    // The caret is the nearest one, however far: the boxes decide.
    if (!mark.range.isPointInRange(caret.node, caret.offset)) continue;
    const hit = [...mark.range.getClientRects()].some(
      (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
    );
    if (hit) return mark;
  }
  return null;
}

export function startHover(marks: Marks): { hide(): void } {
  let current = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let throttle: ReturnType<typeof setTimeout> | undefined;
  let pointer: MouseEvent | null = null;

  function hide(): void {
    clearTimeout(timer);
    hideCard();
  }

  function leave(): void {
    pointer = null;
    current = '';
    hide();
  }

  function examine(): void {
    const event = pointer;
    if (!event) return;
    const painted = marks.painted();
    const root = document.getElementById(BOOK_CONTENT_ID);
    const inside = root && event.target instanceof Node && root.contains(event.target);
    const found =
      inside && painted.length > 0 && event.buttons === 0 && !isTooltipOpen()
        ? markAt(painted, event.clientX, event.clientY)
        : null;
    const key = found ? keyOf(found) : '';
    if (key === current) return;
    current = key;
    hide();
    if (!found) return;
    timer = setTimeout(() => {
      // Read again: a repaint may have rebuilt the ranges meanwhile.
      const mark = marks.painted().find((item) => keyOf(item) === key);
      if (mark && !isTooltipOpen()) showCard(mark.items.map((item) => item.entrada), mark.range, root!);
    }, DELAY_MS);
  }

  document.addEventListener(
    'mousemove',
    (event) => {
      pointer = event;
      throttle ??= setTimeout(() => {
        throttle = undefined;
        examine();
      }, THROTTLE_MS);
    },
    { capture: true, passive: true },
  );
  document.documentElement.addEventListener('mouseleave', leave);
  // `current` is kept, so the card does not come back until the word is left.
  document.addEventListener('scroll', hide, { capture: true, passive: true });
  document.addEventListener('mousedown', hide, { capture: true });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') hide();
    },
    { capture: true },
  );
  marks.onRepaint(() => {
    if (current && !marks.painted().some((mark) => keyOf(mark) === current)) {
      current = '';
      hide();
    }
  });

  return { hide };
}

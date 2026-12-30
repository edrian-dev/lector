// Shows the saved meaning while the pointer rests on a marked word. Nothing is
// added to the book: the word under the pointer is found through the caret.
import { hideCard, showCard } from '../ui/card';
import { isTooltipOpen } from '../ui/tooltip';
import { caretAt } from './caret';
import { BOOK_CONTENT_ID, type Mark, type Marks } from './marks';

const DELAY_MS = 350;
const THROTTLE_MS = 60;

const keyOf = (found: readonly Mark[]) =>
  found.flatMap((mark) => mark.items.map((item) => item.aparicion.id)).join();

/** Every mark under the pointer, the longest first: a phrase over its words. */
function marksAt(marks: readonly Mark[], x: number, y: number): Mark[] {
  const caret = caretAt(x, y);
  if (!caret) return [];
  return marks
    .filter(
      (mark) =>
        // The caret is the nearest one, however far: the boxes decide.
        mark.range.isPointInRange(caret.node, caret.offset) &&
        [...mark.range.getClientRects()].some(
          (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
        ),
    )
    .sort((a, b) => b.range.toString().length - a.range.toString().length);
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
        ? marksAt(painted, event.clientX, event.clientY)
        : [];
    const key = keyOf(found);
    if (key === current) return;
    current = key;
    hide();
    if (!key) return;
    timer = setTimeout(() => {
      // Read again: a repaint may have rebuilt the ranges meanwhile.
      const now = marksAt(marks.painted(), event.clientX, event.clientY);
      if (keyOf(now) !== key || isTooltipOpen()) return;
      const items = now.flatMap((mark) => mark.items);
      // Placed by the shortest one: the word the pointer is really on.
      showCard(items.map((item) => item.entrada), now.at(-1)!.range, root!);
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
    const still = new Set(marks.painted().flatMap((mark) => mark.items.map((item) => item.aparicion.id)));
    if (current && !current.split(',').every((id) => still.has(id))) {
      current = '';
      hide();
    }
  });

  return { hide };
}

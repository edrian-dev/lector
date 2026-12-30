// The read-only card over a saved word, and the short confirmation message.
import { placeTooltip } from '../core/placement';
import type { Entrada } from '../core/store/types';
import { ensureShadow, readerTheme } from './host';
import { el } from './render';

const GAP = 8;
const TOAST_MS = 1800;

let card: HTMLElement | undefined;
let toast: HTMLElement | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function hideCard(): void {
  card?.remove();
  card = undefined;
}

/** Never takes focus or pointer events: it only informs. */
export function showCard(entradas: readonly Entrada[], range: Range, bookContent: Element): void {
  hideCard();
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
  if (rects.length === 0) return;
  card = el(
    'div',
    { class: 'card', role: 'tooltip', 'data-theme': readerTheme(bookContent) },
    ...entradas.map(({ termino, significado, nota }) => {
      const item = el('div', {}, el('strong', { lang: 'en' }, termino), el('p', {}, significado));
      if (nota) item.append(el('p', { class: 'note' }, `Nota: ${nota}`));
      return item;
    }),
  );
  ensureShadow().append(card);
  const placement = placeTooltip({
    anchorRects: rects,
    size: { width: card.offsetWidth, height: card.offsetHeight },
    viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
    gap: GAP,
  });
  card.style.left = `${placement.left}px`;
  card.style.top = `${placement.top}px`;
  if (placement.maxHeight !== undefined) card.style.maxHeight = `${placement.maxHeight}px`;
}

export function showToast(message: string, bookContent: Element): void {
  const root = ensureShadow();
  if (!toast || toast.getRootNode() !== root) {
    toast = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    root.append(toast);
  }
  const region = toast;
  region.dataset['theme'] = readerTheme(bookContent);
  clearTimeout(toastTimer);
  region.textContent = '';
  // A live region announces changes, so it must exist before its text does.
  requestAnimationFrame(() => (region.textContent = message));
  toastTimer = setTimeout(() => (region.textContent = ''), TOAST_MS);
}

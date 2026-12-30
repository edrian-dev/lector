// The single shadow host on <body> that holds all the extension's interface.
import { themeOfBackground, type Theme } from '../core/theme';
import { el } from './render';
import { STYLES } from './styles';

const HOST_ID = 'lector-root';

let shadow: ShadowRoot | undefined;

export function ensureShadow(): ShadowRoot {
  if (shadow?.host.isConnected) return shadow;
  document.getElementById(HOST_ID)?.remove();
  const host = el('div', { id: HOST_ID });
  host.style.cssText = [
    'all: initial',
    'position: fixed',
    'top: 0',
    'left: 0',
    'width: 0',
    'height: 0',
    'z-index: 2147483647',
  ]
    .map((rule) => `${rule} !important`)
    .join(';');
  shadow = host.attachShadow({ mode: 'open' });
  shadow.append(el('style', {}, STYLES));
  // Keys typed inside the interface are not meant for the reader's shortcuts.
  for (const type of ['keydown', 'keypress', 'keyup']) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  document.body.append(host);
  return shadow;
}

/** Light or dark, judged from what is actually behind the book text. */
export function readerTheme(bookContent: Element): Theme {
  let element: Element | null = bookContent.firstElementChild ?? bookContent;
  while (element) {
    const theme = themeOfBackground(getComputedStyle(element).backgroundColor);
    if (theme) return theme;
    element = element.parentElement;
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// The "Atajos" section: records the next key combination for an action.
import {
  ACTION_LABELS,
  ACTIONS,
  describeShortcut,
  shortcutFromEvent,
  validateShortcut,
  type Action,
  type Shortcuts,
} from '../core/shortcuts';
import { STORAGE_KEY } from '../core/store/types';
import { send } from '../shared/store-messages';
import { el } from '../ui/render';
import type { Section } from './glossary';

export function startShortcutSettings({ read, attempt }: Section): void {
  const list = document.getElementById('shortcut-list')!;
  const error = document.getElementById('shortcut-error')!;
  const mac = /mac/i.test(navigator.platform);
  let shortcuts: Shortcuts | undefined;
  let recording: Action | null = null;

  function draw(): void {
    if (!shortcuts) return;
    list.replaceChildren(
      ...ACTIONS.map((action) => {
        const keys = recording === action ? 'Pulsa la combinación…' : describeShortcut(shortcuts![action], mac);
        const record = el(
          'button',
          { type: 'button', 'aria-label': `Grabar: ${ACTION_LABELS[action]}` },
          'Grabar',
        );
        record.addEventListener('click', () => {
          recording = action;
          error.textContent = '';
          draw();
          list.querySelector<HTMLElement>(`[data-action="${action}"] button`)!.focus();
        });
        return el(
          'li',
          { 'data-action': action },
          el('span', {}, ACTION_LABELS[action]),
          el('kbd', {}, keys),
          record,
        );
      }),
    );
  }

  async function load(): Promise<void> {
    shortcuts = (await read()).ajustes.atajos;
    draw();
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (!recording || !shortcuts) return;
      // Tab keeps moving the focus, so nobody gets stuck recording.
      if (event.code === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const action = recording;
      if (event.code === 'Escape') {
        recording = null;
        error.textContent = '';
        return draw();
      }
      const spec = shortcutFromEvent(event);
      if (!spec) return;
      const problem = validateShortcut(action, spec, shortcuts);
      // Still recording: the next combination may be fine.
      error.textContent = problem ?? '';
      if (problem) return;
      recording = null;
      draw();
      void attempt(() => send({ type: 'store:set-atajo', action, atajo: spec }), 'Atajo guardado.');
    },
    { capture: true },
  );
  document.getElementById('shortcuts-reset')!.addEventListener('click', () => {
    recording = null;
    error.textContent = '';
    draw();
    void attempt(() => send({ type: 'store:reset-atajos' }), 'Atajos restablecidos.');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) void load().catch(() => {});
  });
  void load().catch(() => {});
}

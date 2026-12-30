import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SHORTCUTS,
  describeShortcut,
  matchShortcut,
  readShortcuts,
  shortcutFromEvent,
  validateShortcut,
  type Shortcut,
} from '../../src/core/shortcuts';

const spec = (over: Partial<Shortcut> = {}): Shortcut => ({
  code: 'KeyL',
  alt: true,
  shift: true,
  ctrl: false,
  meta: false,
  ...over,
});

const event = (over: object = {}) => ({
  code: 'KeyL',
  altKey: true,
  shiftKey: true,
  ctrlKey: false,
  metaKey: false,
  ...over,
});

describe('matchShortcut', () => {
  it('matches on the physical key and the exact modifiers', () => {
    expect(matchShortcut(event(), spec())).toBe(true);
    for (const other of [{ code: 'KeyB' }, { altKey: false }, { shiftKey: false }, { ctrlKey: true }, { metaKey: true }]) {
      expect(matchShortcut(event(other), spec())).toBe(false);
    }
  });
});

describe('shortcutFromEvent', () => {
  it('reads the combination, ignoring a modifier pressed alone', () => {
    expect(shortcutFromEvent(event())).toEqual(spec());
    expect(shortcutFromEvent(event({ code: 'AltLeft' }))).toBeNull();
    expect(shortcutFromEvent(event({ code: 'ShiftRight' }))).toBeNull();
    expect(shortcutFromEvent(event({ code: '' }))).toBeNull();
  });
});

describe('describeShortcut', () => {
  it('writes it in Spanish, with the macOS names on a Mac', () => {
    expect(describeShortcut(spec(), false)).toBe('Alt + Mayús + L');
    expect(describeShortcut(spec(), true)).toBe('Opción + Mayús + L');
    expect(describeShortcut(spec({ code: 'Digit4', ctrl: true, alt: false, shift: false }), false)).toBe('Control + 4');
    expect(describeShortcut(spec({ code: 'F6', alt: false, shift: false, meta: true }), true)).toBe('Comando + F6');
  });
});

describe('validateShortcut', () => {
  it('accepts the defaults', () => {
    for (const action of ['frase', 'buscar', 'marcas'] as const) {
      expect(validateShortcut(action, DEFAULT_SHORTCUTS[action], DEFAULT_SHORTCUTS)).toBeNull();
    }
    expect(DEFAULT_SHORTCUTS).toEqual({
      frase: spec(),
      buscar: spec({ code: 'KeyB' }),
      marcas: spec({ code: 'KeyM' }),
    });
  });

  it('rejects a bare key, also with Shift alone', () => {
    expect(validateShortcut('frase', spec({ alt: false, shift: false }), DEFAULT_SHORTCUTS)).toMatch(/Alt, Control o Comando/);
    expect(validateShortcut('frase', spec({ alt: false }), DEFAULT_SHORTCUTS)).toMatch(/Alt, Control o Comando/);
  });

  it('rejects the combination of another action, naming it', () => {
    expect(validateShortcut('frase', DEFAULT_SHORTCUTS.buscar, DEFAULT_SHORTCUTS)).toMatch(/Buscar/);
  });
});

describe('readShortcuts', () => {
  it('falls back to the default for anything that is not a shortcut', () => {
    expect(readShortcuts(undefined)).toEqual(DEFAULT_SHORTCUTS);
    expect(readShortcuts({ frase: spec({ code: 'KeyK' }), buscar: 3 })).toEqual({
      ...DEFAULT_SHORTCUTS,
      frase: spec({ code: 'KeyK' }),
    });
  });
});

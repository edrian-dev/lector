// The configurable keyboard shortcuts, by physical key: with Option, macOS
// types a different character.

export const ACTIONS = ['frase', 'buscar', 'marcas'] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  frase: 'Consultar la frase seleccionada',
  buscar: 'Buscar',
  marcas: 'Mostrar u ocultar marcas',
};

export interface Shortcut {
  code: string;
  alt: boolean;
  shift: boolean;
  ctrl: boolean;
  meta: boolean;
}

export type Shortcuts = Record<Action, Shortcut>;

export type KeyInput = Pick<KeyboardEvent, 'code' | 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey'>;

const altShift = (code: string): Shortcut => ({ code, alt: true, shift: true, ctrl: false, meta: false });

export const DEFAULT_SHORTCUTS: Shortcuts = {
  frase: altShift('KeyL'),
  buscar: altShift('KeyB'),
  marcas: altShift('KeyM'),
};

const MODIFIER_CODE = /^(Alt|Shift|Control|Meta|OS)(Left|Right)?$|^(AltGraph|CapsLock|Fn)$/;
const CODE = /^[A-Za-z0-9]{1,30}$/;

export function matchShortcut(event: KeyInput, spec: Shortcut): boolean {
  return (
    event.code === spec.code &&
    event.altKey === spec.alt &&
    event.shiftKey === spec.shift &&
    event.ctrlKey === spec.ctrl &&
    event.metaKey === spec.meta
  );
}

/** Null while only modifiers are held. */
export function shortcutFromEvent(event: KeyInput): Shortcut | null {
  const { code, altKey: alt, shiftKey: shift, ctrlKey: ctrl, metaKey: meta } = event;
  return CODE.test(code) && !MODIFIER_CODE.test(code) ? { code, alt, shift, ctrl, meta } : null;
}

export function describeShortcut({ code, alt, shift, ctrl, meta }: Shortcut, mac: boolean): string {
  const keys = [
    ctrl && 'Control',
    alt && (mac ? 'Opción' : 'Alt'),
    shift && 'Mayús',
    meta && (mac ? 'Comando' : 'Meta'),
    code.replace(/^(Key|Digit)/, ''),
  ];
  return keys.filter(Boolean).join(' + ');
}

export const sameShortcut = (a: Shortcut, b: Shortcut): boolean =>
  matchShortcut({ code: a.code, altKey: a.alt, shiftKey: a.shift, ctrlKey: a.ctrl, metaKey: a.meta }, b);

export function isShortcut(value: unknown): value is Shortcut {
  const spec = value as Partial<Shortcut> | null;
  return (
    typeof spec === 'object' &&
    spec !== null &&
    Object.keys(spec).length === 5 &&
    typeof spec.code === 'string' &&
    CODE.test(spec.code) &&
    !MODIFIER_CODE.test(spec.code) &&
    [spec.alt, spec.shift, spec.ctrl, spec.meta].every((held) => typeof held === 'boolean')
  );
}

/** What is wrong with giving `spec` to `action`, or null. */
export function validateShortcut(action: Action, spec: Shortcut, all: Shortcuts): string | null {
  if (!isShortcut(spec)) return 'No es una combinación de teclas válida.';
  // Shift alone only types a capital letter.
  if (!spec.alt && !spec.ctrl && !spec.meta) return 'Usa al menos Alt, Control o Comando junto con la tecla.';
  const other = ACTIONS.find((name) => name !== action && sameShortcut(all[name], spec));
  return other ? `Esa combinación ya la usa «${ACTION_LABELS[other]}».` : null;
}

/** Stored settings as usable shortcuts; anything odd falls back to the default. */
export function readShortcuts(value: unknown): Shortcuts {
  const stored = (value ?? {}) as Partial<Record<Action, unknown>>;
  const read = (action: Action) => {
    const spec = stored[action];
    return isShortcut(spec) ? spec : DEFAULT_SHORTCUTS[action];
  };
  return { frase: read('frase'), buscar: read('buscar'), marcas: read('marcas') };
}

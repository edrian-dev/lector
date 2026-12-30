// Rules about the API key, which is stored apart from everything else.

export const SECRET_KEY = 'lector:clave-api';
export const MAX_KEY_LENGTH = 300;

/**
 * Whether a message comes from our own options page. The content script and any
 * other page of the extension are refused.
 */
export function isOptionsSender(
  sender: { id?: string | undefined; url?: string | undefined },
  extensionId: string,
  optionsUrl: string,
): boolean {
  return sender.id === extensionId && sender.url?.split(/[?#]/, 1)[0] === optionsUrl;
}

/** The message never repeats the value. Expects it already trimmed. */
export function keyProblem(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return 'Escribe la clave.';
  if (/\s/.test(value)) return 'La clave no puede contener espacios.';
  return value.length > MAX_KEY_LENGTH ? 'La clave es demasiado larga.' : null;
}

/** What may be shown of a key: nothing when it is too short to hide the rest. */
export const lastFour = (key: string): string => (key.length >= 8 ? key.slice(-4) : '');

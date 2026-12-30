export type Theme = 'light' | 'dark';

/** Theme suggested by a computed background colour, or null if it says nothing. */
export function themeOfBackground(color: string): Theme | null {
  const match = /^rgba?\(([^)]+)\)$/.exec(color.trim());
  if (!match) return null;
  const [red, green, blue, alpha = 1] = match[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  if (red === undefined || green === undefined || blue === undefined || alpha < 0.5) return null;
  // Perceived brightness is enough to tell a light page from a dark one.
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.45 ? 'dark' : 'light';
}

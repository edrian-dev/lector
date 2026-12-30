import { describe, expect, it } from 'vitest';
import { themeOfBackground } from '../../src/core/theme';

describe('themeOfBackground', () => {
  it.each([
    ['rgb(255, 255, 255)', 'light'],
    ['rgb(20, 22, 26)', 'dark'],
    ['rgba(0, 0, 0, 0.9)', 'dark'],
    ['rgb(251 241 215)', 'light'],
  ])('%s is %s', (color, theme) => {
    expect(themeOfBackground(color)).toBe(theme);
  });

  it.each(['rgba(0, 0, 0, 0)', 'transparent', '', 'oklch(0.2 0 0)'])('cannot tell from %j', (color) => {
    expect(themeOfBackground(color)).toBeNull();
  });
});

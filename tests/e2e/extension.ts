import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from '@playwright/test';

export const READER_URL = 'http://localhost:5179/reader.html';

const extensionDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'dist-dev',
);

export interface LaunchedContext {
  context: BrowserContext;
  close: () => Promise<void>;
}

/**
 * Launches Playwright's bundled Chromium on a throwaway profile. Extensions
 * only load in a persistent context, and only the `chromium` channel (new
 * headless mode) supports them without a visible window.
 */
export async function launchReaderBrowser(options: {
  extension: boolean;
  /** Another unpacked build than dist-dev. */
  dir?: string;
  /** A profile to reuse; it is then left in place on close. */
  profileDir?: string;
}): Promise<LaunchedContext> {
  const profileDir = options.profileDir ?? (await mkdtemp(path.join(tmpdir(), 'lector-e2e-')));
  const dir = options.dir ?? extensionDir;
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1100, height: 900 },
    args: options.extension
      ? [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`]
      : [],
  });
  return {
    context,
    close: async () => {
      await context.close();
      if (!options.profileDir) await rm(profileDir, { recursive: true, force: true });
    },
  };
}

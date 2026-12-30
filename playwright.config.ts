import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  // Each test launches its own browser profile with the extension loaded.
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  timeout: 30_000,
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:5179/reader.html',
    reuseExistingServer: true,
    timeout: 10_000,
  },
});

import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './test', testMatch: 'website.browser.mjs',
  workers: 1, retries: 0, timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'retain-on-failure',
    launchOptions: process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {},
  },
  webServer: { command: 'node build.mjs && python3 -m http.server 4175 --bind 127.0.0.1 --directory ../website-dist', url: 'http://127.0.0.1:4175', reuseExistingServer: false },
  outputDir: './browser-results',
});

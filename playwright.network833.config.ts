import { defineConfig, devices } from '@playwright/test'

/**
 * Acceptance of the learning network (#833) in the design preview, with the
 * fixture network (`networkData=1`): WebKit as a Safari stand-in, phone
 * emulation with touch, keyboard and screen-reader structure, and frame times
 * under CPU throttling. Not in CI and not a gate: run by hand before the
 * switch-over (#835), and read the numbers it prints.
 *
 *   npx playwright test -c playwright.network833.config.ts
 *
 * `STOA_833_SHOTS=<dir>` saves screenshots there. `STOA_833_AXE=<path to axe.min.js>`
 * adds an axe scan (axe-core is not a dependency of this repo).
 */
const PORT = 5833
// A production build of the preview instead (vite.network833.config.ts), already served there.
const BASE = process.env.STOA_833_BASE

export default defineConfig({
  testDir: './tests/acceptance',
  testMatch: /learningNetwork833.*\.spec\.ts/,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: BASE ?? `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: BASE
    ? undefined
    : {
        command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}/src/dev/preview.html`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'pixel-chromium', use: { ...devices['Pixel 7'] } },
  ],
})

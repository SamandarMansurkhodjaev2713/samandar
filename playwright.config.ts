import { defineConfig, devices } from '@playwright/test';

const gpu = { launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }, channel: 'chromium' };

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: process.env.CI ? 2 : 3,
  fullyParallel: true,
  reporter: [['line']],
  use: { baseURL: 'http://127.0.0.1:4873', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --host 127.0.0.1 --port 4873 --strictPort', url: 'http://127.0.0.1:4873', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...gpu, viewport: { width: 1512, height: 830 } } },
    { name: 'phone', use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium', ...gpu, deviceScaleFactor: 2 } },
  ],
});

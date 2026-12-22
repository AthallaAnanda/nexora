import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:54173';

export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: url },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'pnpm exec vite --host 127.0.0.1 --port 54173 --strictPort',
    url,
    reuseExistingServer: false,
  },
});

import { defineConfig } from '@playwright/test';
export const FE = process.env.FE_URL ?? 'http://localhost:3001';
export const ROLES = ['sysadmin', 'bizadmin', 'manager', 'employee', 'guard', 'teacher', 'student'];
export default defineConfig({
  testDir: './e2e',
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }], ['html', { open: 'never' }]],
  use: { baseURL: FE, viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure', trace: 'retain-on-failure', locale: 'vi-VN' },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.mjs/ },
    { name: 'e2e', dependencies: ['setup'], testIgnore: /auth\.setup\.mjs/ },
  ],
});

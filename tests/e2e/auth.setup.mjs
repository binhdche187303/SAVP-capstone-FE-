// Đăng nhập qua UI 1 lần mỗi role → lưu storageState (.auth/<role>.json)
import { test as setup, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { ROLES } from '../playwright.config.mjs';
setup.beforeAll(() => execFileSync('docker', ['exec', 'capstone-redis', 'sh', '-c',
  "redis-cli --scan --pattern '*rate_limit:login:*' | xargs -r redis-cli del"], { stdio: 'ignore' }));
for (const role of ROLES) {
  setup(`đăng nhập ${role}`, async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Email hoặc Tên đăng nhập').fill(`mock.${role}@mock.local`);
    await page.getByPlaceholder('Mật khẩu').fill('Mock@12345');
    await page.locator('button[type=submit]').click();
    await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20_000 });
    expect(await page.evaluate(() => localStorage.getItem('accessToken'))).toBeTruthy();
    await page.context().storageState({ path: `.auth/${role}.json` });
  });
}

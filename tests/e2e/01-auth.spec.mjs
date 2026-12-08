import { test, expect, PREFIX, asRole, expectPageHealthy, expectForbidden } from './fixtures.mjs';

test.describe('1. Đăng nhập / phân quyền', () => {
  test('trang đăng nhập hiển thị form @smoke', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByPlaceholder('Email hoặc Tên đăng nhập')).toBeVisible();
    await expect(page.getByPlaceholder('Mật khẩu')).toBeVisible();
  });

  test('sai mật khẩu → báo lỗi, ở lại /login', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Email hoặc Tên đăng nhập').fill('mock.nv030@mock.local');
    await page.getByPlaceholder('Mật khẩu').fill('SaiMatKhau!1');
    await page.locator('button[type=submit]').click();
    await expect(page.getByText(/không chính xác|không đúng|sai|không hợp lệ|incorrect|invalid/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('chưa đăng nhập vào trang quản trị → về /login', async ({ page }) => {
    await page.goto('/system-admin/users');
    await expect(page).toHaveURL(/\/login/);
  });

  for (const [role, prefix] of Object.entries(PREFIX)) {
    test.describe(role, () => {
      test.use(asRole(role));
      test(`${role} vào trang chủ không lỗi @smoke`, async ({ page, pageErrors }) => {
        await page.goto(prefix);
        await expect(page).toHaveURL(new RegExp(prefix));
        await expectPageHealthy(page);
        expect(pageErrors).toEqual([]);
      });
    });
  }

  const probes = [
    ['student', '/system-admin/users'],
    ['student', '/guard/live'],
    ['teacher', '/manager/meeting-approvals'],
    ['guard', '/business-admin/calendar-roles'],
    ['employee', '/system-admin/vehicle-registrations'],
  ];
  for (const [role, url] of probes) {
    test.describe(`${role} trái quyền`, () => {
      test.use(asRole(role));
      test(`${role} mở ${url} → bị chặn`, async ({ page }) => {
        await page.goto(url);
        await expectForbidden(page, url);
      });
    });
  }
});

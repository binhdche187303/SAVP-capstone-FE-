import { test, expect, asRole, expectPageHealthy, mockApi } from './fixtures.mjs';

test.describe('5. Xe / biển số', () => {
  test.describe('SV', () => {
    test.use(asRole('student'));
    test('trang phương tiện cá nhân @smoke', async ({ page }) => {
      await page.goto('/student/my-vehicles');
      await expect(page.getByRole('heading', { name: 'Phương tiện cá nhân' })).toBeVisible();
    });
    test('chưa có xe → trạng thái rỗng', async ({ page }) => {
      await mockApi(page, 'anpr/vehicle-registrations**', { json: { success: true, data: [], meta: { total: 0 } } });
      await page.goto('/student/my-vehicles');
      await expect(page.getByText('Chưa có phương tiện nào được đăng ký.')).toBeVisible();
    });
    test('API lỗi 500 → không sập', async ({ page, pageErrors }) => {
      await mockApi(page, 'anpr/vehicle-registrations**', { status: 500, json: { success: false, message: 'Lỗi máy chủ' } });
      await page.goto('/student/my-vehicles');
      await expectPageHealthy(page);
      expect(pageErrors).toEqual([]);
    });
  });

  test.describe('Admin', () => {
    test.use(asRole('sysadmin'));
    test('giám sát xe đăng ký @smoke', async ({ page }) => {
      await page.goto('/system-admin/vehicle-registrations');
      await expectPageHealthy(page);
    });
    test('danh sách kiểm soát biển số', async ({ page }) => {
      await page.goto('/system-admin/vehicle-control-list');
      await expectPageHealthy(page);
    });
  });
});

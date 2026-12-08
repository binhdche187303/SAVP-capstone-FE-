import { test, expect, asRole, expectPageHealthy, mockApi, expectForbidden } from './fixtures.mjs';

test.describe('4. Mẫu báo cáo', () => {
  test.describe('sysadmin', () => {
    test.use(asRole('sysadmin'));
    test('danh sách mẫu có mẫu VISMA NĐ30 @smoke', async ({ page }) => {
      await page.goto('/system-admin/report-templates');
      await expect(page.getByText(/VISMA/).first()).toBeVisible();
    });
    test('không có mẫu → trạng thái rỗng', async ({ page }) => {
      await mockApi(page, 'report-templates', { json: { success: true, data: [] } });
      await page.goto('/system-admin/report-templates');
      await expectPageHealthy(page);
      await expect(page.getByText(/Chưa có|Không có/i).first()).toBeVisible();
    });
    test('API lỗi 500 → không sập', async ({ page, pageErrors }) => {
      await mockApi(page, 'report-templates', { status: 500, json: { success: false, message: 'Lỗi máy chủ' } });
      await page.goto('/system-admin/report-templates');
      await expectPageHealthy(page);
      expect(pageErrors).toEqual([]);
    });
  });

  test.describe('GV', () => {
    test.use(asRole('teacher'));
    test('GV không vào được trang mẫu báo cáo', async ({ page }) => {
      await page.goto('/system-admin/report-templates');
      await expectForbidden(page, '/system-admin/report-templates');
    });
  });
});

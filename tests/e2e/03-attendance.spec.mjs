import { test, expect, asRole, expectPageHealthy, mockApi } from './fixtures.mjs';

test.describe('3. Điểm danh + chuyên cần', () => {
  test.describe('SV', () => {
    test.use(asRole('student'));
    test('SV xem chuyên cần của mình @smoke', async ({ page }) => {
      await page.goto('/student/attendance');
      await expectPageHealthy(page);
      await expect(page.getByText(/MOCK|chuyên cần|điểm danh/i).first()).toBeVisible();
    });
    test('đang tải → có chỉ báo tải', async ({ page }) => {
      await page.route('**/api/v1/class-attendance/**', async r => { await new Promise(res => setTimeout(res, 5000)); await r.continue().catch(() => {}); });
      await page.goto('/student/attendance');
      await expect(page.locator('[class*=animate-spin], [class*=animate-pulse], [class*=skeleton], [class*=Skeleton], [role=progressbar], .ant-spin').or(page.getByText(/Đang tải/i)).first()).toBeVisible();
    });
    test('API lỗi 500 → không sập', async ({ page, pageErrors }) => {
      await mockApi(page, 'class-attendance/**', { status: 500, json: { success: false, message: 'Lỗi máy chủ' } });
      await page.goto('/student/attendance');
      await expectPageHealthy(page);
      expect(pageErrors).toEqual([]);
    });
  });

  test.describe('GV', () => {
    test.use(asRole('teacher'));
    test('GV thấy lớp mock và mở được lớp @smoke', async ({ page }) => {
      await page.goto('/teacher/attendance');
      await expect(page.getByRole('heading', { name: 'Điểm danh lớp' })).toBeVisible();
      await page.getByText(/\[MOCK\]/).first().click();
      await expectPageHealthy(page);
    });
    test('GV không có lớp → trạng thái rỗng', async ({ page }) => {
      await mockApi(page, 'class-attendance/sessions**', { json: { success: true, data: [] } });
      await page.goto('/teacher/attendance');
      await expect(page.getByText(/Chưa có|Không có/i).first()).toBeVisible();
    });
    test('báo cáo chuyên cần GV hiển thị', async ({ page }) => {
      await page.goto('/teacher/attendance-report');
      await expectPageHealthy(page);
    });
  });

  test.describe('Admin', () => {
    test.use(asRole('bizadmin'));
    test('admin xem chuyên cần lớp toàn trường', async ({ page }) => {
      await page.goto('/business-admin/class-attendance');
      await expectPageHealthy(page);
    });
  });
});

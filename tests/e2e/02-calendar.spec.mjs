import { test, expect, asRole, expectPageHealthy, mockApi } from './fixtures.mjs';

test.describe('2. Lịch', () => {
  test.describe('văn thư', () => {
    test.use(asRole('employee'));
    test('mở form đăng ký họp, có chọn loại lịch @smoke', async ({ page }) => {
      await page.goto('/employee/book');
      await expectPageHealthy(page);
      await expect(page.getByRole('heading', { name: /Đặt lịch & Đăng ký phòng họp/ })).toBeVisible();
    });
    test('lịch cá nhân hiển thị', async ({ page }) => {
      await page.goto('/employee/schedule');
      await expectPageHealthy(page);
    });
  });

  test.describe('GV (không phải văn thư)', () => {
    test.use(asRole('teacher'));
    test('form đăng ký họp không cho chọn lịch trường', async ({ page }) => {
      await page.goto('/teacher/book');
      await expectPageHealthy(page);
      await expect(page.getByText(/Lịch lãnh đạo trường|Lịch hoạt động khác/)).toHaveCount(0);
    });
  });

  test.describe('P.HC', () => {
    test.use(asRole('manager'));
    test('trang duyệt lịch hiển thị @smoke', async ({ page }) => {
      await page.goto('/manager/meeting-approvals');
      await expectPageHealthy(page);
      await expect(page.getByRole('heading', { name: 'Phê duyệt cuộc họp' })).toBeVisible();
    });
    test('trạng thái rỗng khi không có yêu cầu', async ({ page }) => {
      await mockApi(page, 'meeting-requests**', { json: { success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } });
      await page.goto('/manager/meeting-approvals');
      await expectPageHealthy(page);
      await expect(page.getByText('CHỜ PHÊ DUYỆT', { exact: false }).first()).toBeVisible();
      await expect(page.getByText('Tất cả yêu cầu')).toBeVisible();
    });
    test('API lỗi 500 → không sập trang', async ({ page, pageErrors }) => {
      await mockApi(page, 'meeting-requests**', { status: 500, json: { success: false, message: 'Lỗi máy chủ' } });
      await page.goto('/manager/meeting-approvals');
      await expectPageHealthy(page);
      expect(pageErrors).toEqual([]);
    });
  });
});

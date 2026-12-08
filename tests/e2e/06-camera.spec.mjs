import { test, expect, asRole, expectPageHealthy } from './fixtures.mjs';

// HGVision luôn bị mock 503 trong fixtures → không có call thật
test.describe('6. Camera / guard live', () => {
  test.use(asRole('guard'));
  test('guard mở Camera trực tiếp @smoke', async ({ page }) => {
    await page.goto('/guard/live');
    await expect(page.getByRole('heading', { name: 'Camera trực tiếp' })).toBeVisible();
  });
  test('HGVision chưa cấu hình → báo lỗi rõ, không sập', async ({ page, pageErrors }) => {
    await page.goto('/guard/live');
    await expect(page.getByText(/HGVision|Không tải được|chưa cấu hình/i).first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
  test('danh sách camera rỗng → trạng thái rỗng', async ({ page }) => {
    await page.route('**/api/v1/hgvision/cameras**', r =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }));
    await page.goto('/guard/live');
    await expectPageHealthy(page);
    await expect(page.getByText(/Chưa có|Không có/i).first()).toBeVisible();
  });
  test('xem lại (playback) không sập', async ({ page }) => {
    await page.goto('/guard/playback');
    await expectPageHealthy(page);
  });
});

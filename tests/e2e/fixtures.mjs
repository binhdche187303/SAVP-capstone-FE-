import { test as base, expect } from '@playwright/test';
export { expect };
export const PREFIX = { sysadmin: '/system-admin', bizadmin: '/business-admin', manager: '/manager',
  employee: '/employee', guard: '/guard', teacher: '/teacher', student: '/student' };
/** Mặc định: chặn mọi request ra ngoài localhost (HGVision/UEL/server cũ) + gom lỗi trang. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort());
    // HGVision: không bao giờ gọi thật – trả 503 như khi chưa cấu hình
    await context.route('**/api/v1/hgvision/**', r => r.fulfill({ status: 503, contentType: 'application/json',
      body: JSON.stringify({ success: false, message: 'HGVision chưa cấu hình', error: { code: 'HGVISION_NOT_CONFIGURED' } }) }));
    await use(context);
  },
  page: async ({ page }, use) => {
    // Modal FaceID bật ở mọi lần đăng nhập → bấm "Để tôi thực hiện sau" nếu xuất hiện
    await page.addLocatorHandler(page.getByText('Để tôi thực hiện sau'), async () => {
      await page.getByText('Để tôi thực hiện sau').click();
    });
    await use(page);
  },
  pageErrors: async ({ page }, use) => {
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await use(errs);
  },
});
export const asRole = role => ({ storageState: `.auth/${role}.json` });
/** Trang không sập (không error boundary/trắng trang) */
export async function expectPageHealthy(page) {
  await expect(page.locator('body')).not.toContainText(/Something went wrong|Đã xảy ra lỗi không mong muốn|Unexpected Application Error/i);
  await expect(page.locator('main, #root').first()).not.toBeEmpty();
}
/** Mock 1 API (glob sau /api/v1/) */
export const mockApi = (page, glob, { status = 200, json, delay = 0 } = {}) =>
  page.route(`**/api/v1/${glob}`, async r => {
    if (r.request().method() !== 'GET') return r.fallback();
    if (delay) await new Promise(res => setTimeout(res, delay));
    await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json ?? {}) });
  });
/** Trái quyền: hoặc bị chuyển trang, hoặc hiện trang 403 */
export async function expectForbidden(page, url) {
  await expect.poll(async () => new URL(page.url()).pathname !== url ||
    await page.getByText('Không có quyền truy cập').first().isVisible(), { timeout: 15000 }).toBe(true);
}

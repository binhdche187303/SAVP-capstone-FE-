// Giai đoạn 1 – test khám phá: đăng nhập từng role, đi hết trang, ghi lỗi console / request lỗi / truy cập trái quyền.
// Chạy: node tests/explore/crawl.mjs   (FE :3001, BE :3000, mock.sh on all)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const FE = process.env.FE_URL || 'http://localhost:3001';
const OUT = path.resolve('tests/explore/out');
fs.mkdirSync(OUT, { recursive: true });
const routes = JSON.parse(fs.readFileSync('tests/explore/routes.json', 'utf8'));
const ROLES = {
  sysadmin: '/system-admin', bizadmin: '/business-admin', manager: '/manager',
  employee: '/employee', guard: '/guard', teacher: '/teacher', student: '/student',
};
// Trang của role khác dùng để thử truy cập trái quyền
const FORBIDDEN_PROBES = ['/system-admin/users', '/business-admin/calendar-roles', '/manager/meeting-approvals',
  '/guard/live', '/teacher/attendance', '/student/attendance', '/system-admin/vehicle-registrations'];

const findings = [];
const browser = await chromium.launch();

for (const [role, prefix] of Object.entries(ROLES)) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  // An toàn: chặn mọi request ra ngoài localhost (HGVision/UEL/server cũ)
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort());
  const page = await ctx.newPage();
  let cur = '';
  page.on('console', m => { if (m.type() === 'error') findings.push({ role, page: cur, kind: 'console', detail: m.text().slice(0, 300) }); });
  page.on('pageerror', e => findings.push({ role, page: cur, kind: 'pageerror', detail: String(e).slice(0, 300) }));
  page.on('response', r => {
    const u = r.url();
    if (r.status() >= 400 && u.includes('/api/')) findings.push({ role, page: cur, kind: `http ${r.status()}`, detail: `${r.request().method()} ${u.replace(/^.*\/api\/v1/, '')}` });
  });

  cur = '/login';
  await page.goto(`${FE}/login`);
  await page.getByPlaceholder('Email hoặc Tên đăng nhập').fill(`mock.${role}@mock.local`);
  await page.getByPlaceholder('Mật khẩu').fill('Mock@12345');
  await page.locator('button[type=submit]').click();
  try { await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 }); }
  catch { findings.push({ role, page: '/login', kind: 'login-fail', detail: page.url() }); await page.screenshot({ path: `${OUT}/${role}-login.png` }); await ctx.close(); continue; }

  for (const sub of routes[prefix] || []) {
    const url = sub ? `${prefix}/${sub}` : prefix;
    cur = url;
    const before = findings.length;
    await page.goto(FE + url, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    const landed = new URL(page.url()).pathname;
    if (landed !== url) findings.push({ role, page: url, kind: 'redirect', detail: `-> ${landed}` });
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 4000);
    if (/Something went wrong|Unexpected Application Error|Cannot read propert|undefined is not|NaN/.test(body))
      findings.push({ role, page: url, kind: 'ui-error', detail: body.match(/(Something went wrong|Unexpected Application Error|Cannot read propert[^\n]*|undefined is not[^\n]*|NaN)/)[0] });
    if (findings.length > before)
      await page.screenshot({ path: `${OUT}/${role}${url.replace(/\//g, '_')}.png`, fullPage: false });
  }

  for (const probe of FORBIDDEN_PROBES) {
    if (probe.startsWith(prefix)) continue;
    cur = `PROBE ${probe}`;
    await page.goto(FE + probe, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const landed = new URL(page.url()).pathname;
    if (landed === probe) {
      findings.push({ role, page: probe, kind: 'FORBIDDEN-ACCESSIBLE', detail: 'vào được trang của role khác' });
      await page.screenshot({ path: `${OUT}/${role}-forbidden${probe.replace(/\//g, '_')}.png` });
    }
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/findings.json`, JSON.stringify(findings, null, 1));
console.log('findings:', findings.length);

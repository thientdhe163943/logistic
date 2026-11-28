import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const { AXE_SCRIPT, CHROMIUM_EXECUTABLE, DEV_ADMIN_PASSWORD, SMOKE_SCREENSHOT_DIR } = process.env;
if (!AXE_SCRIPT || !DEV_ADMIN_PASSWORD) throw new Error('AXE_SCRIPT and DEV_ADMIN_PASSWORD are required');
const directory = SMOKE_SCREENSHOT_DIR ?? 'test-results/phase47/closure';
const browser = await chromium.launch({ executablePath: CHROMIUM_EXECUTABLE });
const baseURL = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const results = [];

async function scan(screen) {
  await page.locator('.ant-spin-spinning').first().waitFor({ state: 'hidden' });
  await page.addScriptTag({ path: AXE_SCRIPT });
  const report = await page.evaluate(() => window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  }));
  results.push({ screen, passedRules: report.passes.length,
    violations: report.violations.map(({ id, impact, nodes }) => ({ id, impact,
      targets: nodes.map(({ target }) => target) })),
    manualReview: report.incomplete.map(({ id }) => id) });
}

try {
  await page.goto('/');
  await page.getByRole('heading', { name: 'Đăng nhập' }).waitFor();
  await scan('vi/login');
  await page.getByLabel('Tên đăng nhập').fill('dev-admin');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(DEV_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  const paths = ['overview', 'import', 'dispatch', 'loading', 'locations', 'actuals', 'inventory',
    'billing', 'masters', 'schedules', 'bookings', 'incidents', 'resources'];
  for (const language of ['vi', 'ja']) {
    if (language === 'ja') {
      const languageSwitch = page.getByRole('combobox', { name: 'Ngôn ngữ' });
      await languageSwitch.press('ArrowDown');
      await languageSwitch.press('ArrowDown');
      await languageSwitch.press('Enter');
      await page.locator('html[lang="ja"]').waitFor();
    }
    for (const path of paths) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/' + path);
      await page.locator('main h1').waitFor();
      await scan(`${language}/${path}`);
      await page.screenshot({ path: `${directory}/${language}-desktop-${path}.png` });
      for (const [width, height] of [[1920, 1080], [1280, 800], [820, 1180], [390, 844]]) {
        await page.setViewportSize({ width, height });
        if (await page.evaluate(() => document.documentElement.scrollWidth) > width) {
          throw new Error(`${language}/${path} overflows at ${width}x${height}`);
        }
        if (width <= 820) await page.screenshot({ path: `${directory}/${language}-${path}-${width}.png` });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/bookings');
  await page.getByRole('button', { name: '新規登録', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'キャンセル', exact: true }).waitFor();
  for (const key of ['Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    if (!await page.getByRole('dialog').evaluate(dialog => dialog.contains(document.activeElement))) {
      throw new Error('Booking dialog lost keyboard focus');
    }
  }
  await scan('ja/booking-dialog');
  await page.screenshot({ path: `${directory}/ja-booking-dialog.png` });
  const mobile = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, storageState: await page.context().storageState() });
  await mobile.goto('/bookings');
  await mobile.getByRole('button', { name: '業務メニュー' }).tap();
  const navigation = mobile.getByRole('navigation', { name: '業務メニュー' });
  await navigation.getByRole('link', { name: '乗務員勤務管理' }).tap();
  await mobile.getByRole('heading', { name: '乗務員勤務管理' }).waitFor();
  await navigation.waitFor({ state: 'hidden' });
  await mobile.screenshot({ path: `${directory}/ja-touch-schedules.png` });
  if (results.some(({ violations }) => violations.length)) process.exitCode = 1;
} finally {
  await mkdir(directory, { recursive: true });
  await writeFile(`${directory}/accessibility.json`, JSON.stringify(results, null, 2));
  await browser.close();
  console.log(JSON.stringify(results.map(({ screen, violations }) => ({ screen,
    violations: violations.map(({ id, targets }) => [id, targets.length]) }))));
}

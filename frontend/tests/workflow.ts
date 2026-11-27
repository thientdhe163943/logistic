import { expect, type Page } from '@playwright/test';
import { runShipmentLifecycle } from './shipment-lifecycle.ts';

export async function runWorkflow(page: Page, screenshotPath: (name: string) => string) {
  const password = process.env.DEV_ADMIN_PASSWORD;
  if (!password) throw new Error('DEV_ADMIN_PASSWORD is required for this development test');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/status of (401|409)\b/.test(message.text())) errors.push(message.text());
  });
  const suffix = Date.now().toString();
  const dispatchDay = new Date(Date.UTC(2030, 0, 1 + (Number(suffix) % 3650))).toISOString().slice(0, 10);
  const vehicle = `Xe kiểm thử ${suffix}`;
  const destination = `Điểm giao kiểm thử ${suffix}`;
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).press('ArrowDown');
  await page.getByText('日本語', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ログイン' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await page.getByRole('combobox', { name: '言語' }).press('ArrowDown');
  await page.getByText('Tiếng Việt', { exact: true }).click();
  await page.getByLabel('Tên đăng nhập').fill('dev-admin');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Menu nghiệp vụ' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).press('ArrowDown');
  await page.getByText('日本語', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'マスタ・設定' })).toBeVisible();
  await page.getByRole('combobox', { name: '言語' }).press('ArrowDown');
  await page.getByText('Tiếng Việt', { exact: true }).click();
  await page.getByRole('link', { name: 'Danh mục và cài đặt' }).click();
  await page.getByRole('combobox', { name: 'Loại danh mục' }).press('ArrowDown');
  await page.getByText('Xe', { exact: true }).click();
  await page.getByRole('button', { name: /Thêm mới/ }).click();
  await page.getByLabel('Mã', { exact: true }).fill(`DEV-${suffix}`);
  await page.getByLabel('Tên', { exact: true }).fill(vehicle);
  await page.getByRole('button', { name: /Lưu/ }).click();
  await page.getByRole('link', { name: 'Nhập dữ liệu', exact: true }).click();
  await page.getByLabel('Ngày giao').fill(dispatchDay);
  const row = Array<string>(64).fill('');
  row[7] = '0012';
  row[8] = destination;
  row[23] = '00034';
  row[25] = '2';
  await page.locator('input[type=file]').setInputFiles({
    name: `sanko-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`header\n${row.join(',')}`),
  });
  await page.getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.getByRole('cell', { name: destination })).toBeVisible();
  await page.getByRole('button', { name: 'Nhập dữ liệu' }).click();
  const append = page.getByRole('button', { name: 'Nhập bổ sung' });
  const saved = page.getByText('Đã nhập 1 dòng.');
  await expect(saved.or(append)).toBeVisible();
  if (await append.isVisible()) await append.click();
  await expect(saved).toBeVisible();
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  const firstLane = page.locator('.vehicle-lane').nth(1);
  await page.getByRole('region', { name: 'Chưa phân xe', exact: true }).getByText(destination).dragTo(firstLane);
  await expect(firstLane.getByText(destination, { exact: true })).toBeVisible();
  const firstVehicle = await firstLane.getAttribute('aria-label');
  if (!firstVehicle) throw new Error('First vehicle lane has no label');
  const shipment = page.getByRole('row', { name: new RegExp(destination) });
  await expect(shipment.getByText(firstVehicle)).toBeVisible();
  await expect(page.getByRole('button', { name: 'So sánh shadow' })).toBeEnabled();
  await page.getByRole('link', { name: 'Chi tiết chất hàng', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Phân bổ dự kiến' })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(destination) }).getByText(firstVehicle)).toBeVisible();
  await expect(page.getByRole('button', { name: 'In hoặc lưu PDF' })).toBeEnabled();
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.reload();
  await page.getByLabel('Ngày giao').fill(dispatchDay);
  await expect(shipment.getByText(firstVehicle)).toBeVisible();
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('heading', { name: 'Điều xe', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: screenshotPath(`dispatch-${width}.png`) });
  }
  await page.getByRole('combobox', { name: 'Đơn vị' }).press('ArrowDown');
  await page.getByText('Dược phẩm (phát triển)', { exact: true }).click();
  await expect(shipment).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).press('ArrowDown');
  await page.getByText('日本語', { exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, name] of [
    ['import', '取込'], ['dispatch', '配車'], ['loading', '積込明細'], ['locations', '番地在庫'],
    ['actuals', '出荷実績'], ['inventory', '在庫'], ['billing', '請求'], ['masters', 'マスタ・設定'],
    ['schedules', '乗務員勤務管理'], ['bookings', '納品予約管理'],
  ]) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    await page.screenshot({ path: screenshotPath(`phase3-${path}.png`) });
  }
  await page.getByRole('combobox', { name: '言語' }).press('ArrowDown');
  await page.getByText('Tiếng Việt', { exact: true }).click();
  await runShipmentLifecycle(page);
  const driver = `E2E-driver-${suffix}`;
  const store = `E2E-booking-store-${suffix}`;
  for (const [kind, code, attributes] of [
    ['driver', driver, {}], ['store', store, { owner: 'sanko' }],
  ] as const) {
    const result = await page.request.post(`/api/masters/${kind}`, {
      headers: { 'X-Tenant': 'dev-food' }, data: { code, name: code, attributes },
    });
    expect(result.status()).toBe(201);
  }
  await page.getByRole('link', { name: 'Lịch tài xế' }).click();
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('combobox', { name: 'Tài xế' }).fill(driver);
  await page.locator('.ant-select-item-option-content').getByText(`${driver} · ${driver}`, { exact: true }).click();
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(driver) })).toContainText('540 / 0 / 540');
  await page.getByRole('link', { name: 'Đặt hẹn giao hàng' }).click();
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  await form.getByRole('combobox', { name: 'Điểm giao' }).fill(store);
  await page.locator('.ant-select-item-option-content').getByText(`${store} · ${store}`, { exact: true }).click();
  await form.getByLabel('Mã đặt hẹn').fill(`E2E booking ${suffix}`);
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(store) })).toContainText(`E2E booking ${suffix}`);
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByRole('button', { name: 'Học điều xe' }).click();
  await expect(page.getByRole('dialog').getByText('Lịch sử điều xe thủ công')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Mẫu tuyến đã xác nhận')).toBeVisible();
  await page.getByRole('dialog').locator('.ant-modal-close').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
  expect(errors).toEqual([]);
}

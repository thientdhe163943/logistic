import { expect, type Page, type Route } from '@playwright/test';
import { runShipmentLifecycle } from './shipment-lifecycle.ts';
import { runSharedResources } from './shared-resources.ts';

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
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dispatch');
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
  const wrongPassword = await page.request.post('/api/session', { data: {
    username: 'dev-admin', password: 'intentionally-invalid-qa-password',
  } });
  expect(wrongPassword.status()).toBe(401);
  expect(wrongPassword.headers()['set-cookie']).toBeUndefined();
  await page.screenshot({ path: screenshotPath('login-1440.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: screenshotPath('login-390.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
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
  await page.getByRole('link', { name: 'Tổng quan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await expect(page.getByText('Tiến độ điều xe')).toBeVisible();
  await page.screenshot({ path: screenshotPath('overview-1440.png') });
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
  await expect(page.getByRole('button', { name: 'Mở rộng thanh điều hướng' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Danh mục và cài đặt', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mở rộng thanh điều hướng' }).click();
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
  const invalidRow = [...row];
  invalidRow[25] = '-1';
  await page.locator('input[type=file]').setInputFiles({
    name: `sanko-invalid-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`header\n${invalidRow.join(',')}`),
  });
  await page.getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.getByRole('tab', { name: 'Dòng lỗi' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('cell', { name: 'Số lượng phải lớn hơn 0.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nhập dữ liệu' })).toBeDisabled();
  await page.screenshot({ path: screenshotPath('import-errors-1440.png') });
  await page.locator('input[type=file]').setInputFiles({
    name: `sanko-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`header\n${row.join(',')}`),
  });
  await page.getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.getByRole('cell', { name: destination })).toBeVisible();
  await page.screenshot({ path: screenshotPath('import-preview-1440.png') });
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
  const draftResponse = await page.request.get(`/api/dispatch/${dispatchDay}`, { headers: { 'X-Tenant': 'dev-food' } });
  const dispatch = await draftResponse.json();
  const sample = dispatch.shipments.find((row: { store_name: string }) => row.store_name === destination);
  const solverPreview = `**/api/dispatch/${dispatchDay}/solve?save=false`;
  await page.route(solverPreview, route => route.fulfill({ json: {
    elapsed_ms: 25, warnings: [], unassigned: [], depot: { lat: 35, lng: 139 },
    points: [{ key: sample.key, lat: 35.1, lng: 139.1 }],
    routes: [{ vehicle_id: dispatch.assignments[sample.key], feasible: true, distance_km: 20,
      returning_minute: 610, stops: [{ key: sample.key, arrival_minute: 540, departure_minute: 550 }] }],
  } }));
  await page.getByRole('button', { name: 'Xem trước điều xe tự động' }).click();
  await page.getByRole('button', { name: new RegExp(firstVehicle) }).click();
  const stop = page.getByRole('button', { name: destination, exact: true });
  await stop.click();
  await expect(stop).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: 'Sơ đồ tuyến ước tính' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '09:10', exact: true })).toBeVisible();
  await page.screenshot({ path: screenshotPath('dispatch-inspector-1440.png'), animations: 'disabled' });
  await page.unroute(solverPreview);
  await page.getByRole('link', { name: 'Chi tiết chất hàng', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Phân bổ dự kiến' })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(destination) }).getByText(firstVehicle)).toBeVisible();
  await expect(page.getByRole('button', { name: 'In hoặc lưu PDF' })).toBeEnabled();
  await page.getByRole('button', { name: 'Thu gọn tất cả' }).click();
  await expect(page.getByRole('columnheader', { name: 'Phân bổ dự kiến' })).toBeHidden();
  await page.getByRole('button', { name: 'Mở tất cả' }).click();
  await page.getByRole('row', { name: new RegExp(destination) }).getByRole('button', { name: 'Chi tiết phân bổ' }).click();
  const detail = page.getByRole('dialog', { name: 'Chi tiết phân bổ' });
  await expect(detail.getByText(destination)).toBeVisible();
  await page.screenshot({ path: screenshotPath('loading-drawer-1440.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('NO_MATCH_FIXTURE');
  await expect(page.getByRole('row', { name: new RegExp(destination) })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill(destination);
  await expect(page.getByRole('row', { name: new RegExp(destination) })).toBeVisible();
  await page.screenshot({ path: screenshotPath('loading-grouped-1440.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('row', { name: new RegExp(destination) }).getByRole('button', { name: 'Chi tiết phân bổ' }).click();
  await expect(detail).toBeVisible();
  await page.screenshot({ path: screenshotPath('loading-drawer-390.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.reload();
  await page.getByLabel('Ngày giao').fill(dispatchDay);
  await expect(shipment.getByText(firstVehicle)).toBeVisible();
  await expect(page.locator('.ant-spin-spinning')).toHaveCount(0);
  await page.locator('.workspace h1').click();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 800], [1024, 768], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('heading', { name: 'Điều xe', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: screenshotPath(`dispatch-${width}.png`) });
  }
  await page.getByRole('button', { name: 'Menu nghiệp vụ' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu nghiệp vụ' })).toBeVisible();
  await page.screenshot({ path: screenshotPath('navigation-390.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Menu nghiệp vụ' })).toBeHidden();
  await page.getByRole('combobox', { name: 'Đơn vị' }).press('ArrowDown');
  await page.getByText('Dược phẩm (phát triển)', { exact: true }).click();
  await expect(shipment).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).press('ArrowDown');
  await page.getByText('日本語', { exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, name] of [
    ['overview', 'ダッシュボード'],
    ['import', '取込'], ['dispatch', '配車'], ['loading', '積込明細'], ['locations', '番地在庫'],
    ['actuals', '出荷実績'], ['inventory', '在庫'], ['billing', '請求'], ['masters', 'マスタ・設定'],
    ['schedules', '乗務員勤務管理'], ['bookings', '納品予約管理'],
    ['incidents', '破損・保険管理'],
    ['resources', '共有リソース'],
  ]) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('.ant-spin-spinning')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    await page.screenshot({ path: screenshotPath(`phase3-${path}.png`) });
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: screenshotPath(`ja-${path}-${width}.png`) });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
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
  const form = page.locator('.ant-modal[role="dialog"]:visible').filter({ has: page.locator('form') });
  await form.getByRole('combobox', { name: 'Tài xế' }).fill(driver);
  await page.locator('.ant-select-item-option-content').getByText(`${driver} · ${driver}`, { exact: true }).click();
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('row', { name: new RegExp(driver) })).toContainText('540 / 0 / 540');
  await page.getByText('7 ngày', { exact: true }).click();
  const calendar = page.getByRole('group', { name: 'Chọn ngày trong kỳ' });
  await expect(calendar.getByRole('button')).toHaveCount(7);
  await calendar.getByRole('button').first().click();
  await expect(page.getByRole('row', { name: new RegExp(driver) })).toBeVisible();
  await page.screenshot({ path: screenshotPath('scheduling-week-1440.png'), animations: 'disabled' });
  await page.getByText('Tháng', { exact: true }).click();
  await expect.poll(() => calendar.getByRole('button').count()).toBeGreaterThan(27);
  await page.getByRole('button', { name: driver, exact: true }).click();
  const scheduleDetail = page.getByRole('dialog', { name: 'Lịch tài xế' }).and(page.locator('.ant-drawer-content'));
  await expect(scheduleDetail.getByText('540 / 0 / 540')).toBeVisible();
  await scheduleDetail.getByRole('button', { name: 'Sửa', exact: true }).click();
  await form.getByLabel('Ghi chú').fill('E2E schedule revision');
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(scheduleDetail).toBeHidden();
  await page.getByRole('row', { name: new RegExp(driver) }).getByRole('button', { name: 'Lịch sử' }).click();
  const history = page.getByRole('dialog', { name: 'Lịch sử' });
  await expect(history.getByText(/v2.*E2E schedule revision/)).toBeVisible();
  await history.getByRole('button', { name: 'Đóng' }).click();
  await expect(history).toBeHidden();
  await page.getByRole('link', { name: 'Đặt hẹn giao hàng' }).click();
  const newBooking = page.getByRole('button', { name: 'Thêm mới' });
  await newBooking.click();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 800], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['Đóng', 'Lưu']) {
      const action = form.getByRole('button', { name, exact: true });
      await expect(action).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: screenshotPath(`booking-form-${width}.png`), animations: 'disabled' });
  }
  await form.getByRole('button', { name: 'Lưu' }).click();
  await expect(form.getByLabel('Điểm giao')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByLabel('Điểm giao')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(newBooking).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await newBooking.click();
  await form.getByRole('combobox', { name: 'Điểm giao' }).fill(store);
  await page.locator('.ant-select-item-option-content').getByText(`${store} · ${store}`, { exact: true }).click();
  await form.getByLabel('Mã đặt hẹn').fill(`E2E booking ${suffix}`);
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(store) })).toContainText(`E2E booking ${suffix}`);
  await page.getByRole('button', { name: store, exact: true }).click();
  const bookingDetail = page.getByRole('dialog', { name: 'Đặt hẹn giao hàng' }).and(page.locator('.ant-drawer-content'));
  await expect(bookingDetail.getByText(`E2E booking ${suffix}`)).toBeVisible();
  await page.screenshot({ path: screenshotPath('booking-details-1440.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(bookingDetail.getByRole('button', { name: 'Sửa', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: screenshotPath('booking-details-390.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(bookingDetail).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('row', { name: new RegExp(store) }).getByRole('button', { name: 'Sửa' }).click();
  const bookingStatus = form.getByLabel('Trạng thái', { exact: true });
  await bookingStatus.press('ArrowDown');
  await expect(bookingStatus).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByText('Đã hủy', { exact: true }).click();
  await expect(form.getByTitle('Đã hủy', { exact: true })).toBeVisible();
  await form.getByRole('button', { name: 'Lưu' }).click();
  const cancellation = page.getByRole('dialog', { name: 'Xác nhận hủy đặt hẹn' });
  await expect(cancellation.getByText(`E2E booking ${suffix}`, { exact: false })).toBeVisible();
  await expect.poll(() => cancellation.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
  await page.screenshot({ path: screenshotPath('booking-cancellation-1440.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(cancellation).toBeHidden();
  await expect(form.getByLabel('Mã đặt hẹn')).toHaveValue(`E2E booking ${suffix}`);
  await form.getByRole('button', { name: 'Lưu' }).click();
  const bookingUpdate = '**/api/operations/bookings/*';
  const rejectUpdate = async (route: Route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    await route.fulfill({ status: 409, json: { detail: 'stale_revision' } });
  };
  await page.route(bookingUpdate, rejectUpdate);
  await cancellation.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(cancellation.getByRole('alert').filter({ hasText: 'Dữ liệu vừa được người khác cập nhật.' })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(store) })).toContainText('Đã đặt hẹn');
  await page.unroute(bookingUpdate, rejectUpdate);
  await cancellation.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(cancellation).toBeHidden();
  await expect(page.getByRole('row', { name: new RegExp(store) })).toContainText('Đã hủy');
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByRole('button', { name: 'Học điều xe' }).click();
  await expect(page.getByRole('dialog').getByText('Lịch sử điều xe thủ công')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Mẫu tuyến đã xác nhận')).toBeVisible();
  await page.getByRole('dialog').locator('.ant-modal-close').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await runSharedResources(page, suffix);
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
  expect(errors).toEqual([]);
}

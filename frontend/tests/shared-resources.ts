import { expect, request, type Page } from '@playwright/test';

export async function runSharedResources(page: Page, suffix: string) {
  const baseURL = new URL(page.url()).origin;
  const food = { 'X-Tenant': 'dev-food' };
  const pharma = { 'X-Tenant': 'dev-pharma' };
  const [first, second] = await Promise.all([
    request.newContext({ baseURL, extraHTTPHeaders: food }),
    request.newContext({ baseURL, extraHTTPHeaders: pharma }),
  ]);
  try {
    const credentials = { username: 'dev-admin', password: process.env.DEV_ADMIN_PASSWORD };
    expect((await first.post('/api/session', { data: credentials })).status()).toBe(204);
    expect((await second.post('/api/session', { data: credentials })).status()).toBe(204);
    const create = async (client: typeof first, kind: string, prefix: string) => {
      const code = `E2E-${prefix}-${suffix}`;
      const result = await client.post(`/api/masters/${kind}`, { data: { code, name: code, attributes: {} } });
      expect(result.status(), await result.text()).toBe(201);
      return { id: Number((await result.json()).id), code };
    };
    const vehicle = await create(first, 'vehicle', 'SHARE-V');
    const driver = await create(first, 'driver', 'SHARE-D');
    const otherDriver = await create(second, 'driver', 'LOCAL-D');
    const route = (id: number) => `/api/shared-resources/${id}/permissions/dev-pharma`;
    const day = '2092-05-24';
    const nextDay = '2092-05-25';
    const adjacentDay = '2092-05-26';
    const schedules = '/api/operations/schedules';
    const listing = (date: string) => `${schedules}?start=${date}&end=${date}`;
    const reserve = (client: typeof first, date: string, driverId: number, vehicleId?: number, start = 480, end = 600) =>
      client.post(schedules, { data: { driver_id: driverId, vehicle_id: vehicleId, day: date,
        window: { start, end }, status: vehicleId ? 'assigned' : 'available' } });
    expect((await second.get(`/api/shared-resources/${vehicle.id}/permissions`)).status()).toBe(404);
    expect((await first.put(route(vehicle.id), { data: { permission: 'view' } })).status()).toBe(200);
    expect((await reserve(second, day, otherDriver.id, vehicle.id)).status()).toBe(422);

    const resourcesLoaded = page.waitForResponse(response => response.url().includes('/api/shared-resources?') &&
      response.request().headers()['x-tenant'] === 'dev-food' && response.request().method() === 'GET');
    await page.getByRole('link', { name: 'Tài nguyên dùng chung' }).click();
    expect((await resourcesLoaded).status()).toBe(200);
    const row = page.getByRole('row', { name: new RegExp(vehicle.code) });
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill(vehicle.code);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Quản lý quyền dùng chung' }).click();
    const modal = page.getByRole('dialog', { name: 'Quản lý quyền dùng chung' });
    await modal.getByRole('combobox', { name: 'Đơn vị nhận quyền' }).click();
    await page.locator('.ant-select-item-option-content').getByText('dev-pharma', { exact: true }).click();
    await modal.getByRole('combobox', { name: 'Quyền tài nguyên' }).press('ArrowDown');
    await page.locator('.ant-select-item-option-content').getByText('Được sử dụng', { exact: true }).click();
    await modal.getByRole('button', { name: 'Lưu', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Xác nhận đổi quyền tài nguyên' });
    await expect(confirmation.getByText(new RegExp(`${vehicle.code}.*dev-pharma`))).toBeVisible();
    await expect.poll(() => confirmation.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(confirmation).toBeHidden();
    expect((await (await first.get(`/api/shared-resources/${vehicle.id}/permissions`)).json()).items)
      .toEqual([expect.objectContaining({ tenant: 'dev-pharma', permission: 'view' })]);
    await modal.getByRole('button', { name: 'Lưu', exact: true }).click();
    await confirmation.getByRole('button', { name: 'Đồng ý' }).click();
    await expect(modal.getByText('Đã lưu quyền tài nguyên')).toBeVisible();
    await page.screenshot({ path: 'test-results/browser-smoke/phase46-shared-permissions.png' });
    await modal.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(modal).toBeHidden();
    expect((await first.put(route(driver.id), { data: { permission: 'use' } })).status()).toBe(200);
    const visibility = await second.get(`/api/shared-resources?day=${day}`);
    expect(await visibility.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: vehicle.id, code: vehicle.code, owned: false, permission: 'use' }),
      expect.objectContaining({ id: driver.id, code: `#${driver.id}`, name: `#${driver.id}`, owned: false }),
    ]));

    const [vehicleFood, vehiclePharma] = await Promise.all([
      reserve(first, day, driver.id, vehicle.id),
      reserve(second, day, otherDriver.id, vehicle.id),
    ]);
    expect([vehicleFood.status(), vehiclePharma.status()].sort()).toEqual([201, 409]);
    const loser = vehicleFood.status() === 409 ? vehicleFood : vehiclePharma;
    expect(await loser.json()).toEqual({ detail: 'shared_resource_conflict' });
    const vehicleRows = await Promise.all([first.get(listing(day)), second.get(listing(day))]);
    expect((await Promise.all(vehicleRows.map(response => response.json()))).flat()
      .filter(row => row.vehicle_id === vehicle.id)).toHaveLength(1);

    const driverRace = await Promise.all([
      reserve(first, nextDay, driver.id),
      reserve(second, nextDay, driver.id),
    ]);
    expect(driverRace.map(result => result.status()).sort()).toEqual([201, 409]);
    const driverRows = await Promise.all([first.get(listing(nextDay)), second.get(listing(nextDay))]);
    expect((await Promise.all(driverRows.map(response => response.json()))).flat()
      .filter(row => row.driver_id === driver.id)).toHaveLength(1);

    const adjacent = await Promise.all([
      reserve(first, adjacentDay, driver.id, vehicle.id, 480, 600),
      reserve(second, adjacentDay, driver.id, vehicle.id, 600, 720),
    ]);
    expect(adjacent.map(result => result.status())).toEqual([201, 201]);
    const revoke = await first.put(route(vehicle.id), { data: { permission: 'revoked' } });
    expect(await revoke.json()).toMatchObject({ permission: 'revoked', existing_schedules: 'pending_review' });
    expect((await reserve(second, '2092-05-27', otherDriver.id, vehicle.id)).status()).toBe(422);
    expect((await (await second.get(listing(adjacentDay))).json())
      .some((item: { vehicle_id: number }) => item.vehicle_id === vehicle.id)).toBeTruthy();
    const permissionHistory = await first.get(`/api/shared-resources/${vehicle.id}/permissions`);
    expect((await permissionHistory.json()).history.map((entry: { permission: string }) => entry.permission))
      .toEqual(['revoked', 'use', 'view']);

    await page.getByRole('combobox', { name: 'Đơn vị' }).press('ArrowDown');
    await page.getByText('Dược phẩm (phát triển)', { exact: true }).click();
    await expect(page.getByRole('row', { name: new RegExp(vehicle.code) })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Đơn vị' }).press('ArrowDown');
    await page.getByText('Thực phẩm (phát triển)', { exact: true }).click();
    await page.getByRole('link', { name: 'Danh mục và cài đặt' }).click();
    await page.getByRole('combobox', { name: 'Loại danh mục' }).fill('Điều kiện ghép hàng');
    await page.locator('.ant-select-item-option-content').getByText('Điều kiện ghép hàng', { exact: true }).click();
    await page.getByText('Kiểm tra tương thích', { exact: true }).first().click();
    await page.getByLabel('ID xe', { exact: true }).fill(String(vehicle.id));
    for (const index of [1, 2]) {
      await page.getByLabel(`Chủ hàng ${index}`).fill('sanko');
      await page.getByLabel(`Nhóm sản phẩm ${index}`).fill('food');
      await page.getByLabel(`Nhiệt độ ${index}`).fill('ambient');
      await page.getByLabel(`Vệ sinh ${index}`).fill('standard');
    }
    await page.getByRole('button', { name: 'Kiểm tra tương thích' }).click();
    await expect(page.getByRole('alert').getByText('Thiếu dữ liệu', { exact: true })).toBeVisible();
    await page.getByLabel('Đơn vị 2', { exact: true }).fill('dev-pharma');
    await page.getByRole('button', { name: 'Kiểm tra tương thích' }).click();
    await expect(page.getByRole('alert').getByText('Chưa phê duyệt ghép hàng giữa các đơn vị')).toBeVisible();
    await page.screenshot({ path: 'test-results/browser-smoke/phase46-compatibility.png' });
  } finally {
    await Promise.all([first.dispose(), second.dispose()]);
  }
}

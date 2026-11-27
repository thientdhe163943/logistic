import { expect, type Page } from '@playwright/test';

export async function runShipmentLifecycle(page: Page) {
  await page.getByRole('combobox', { name: 'Đơn vị' }).press('ArrowDown');
  await page.getByText('Thực phẩm (phát triển)', { exact: true }).click();
  const headers = { 'X-Tenant': 'dev-food' };
  const suffix = Date.now().toString();
  const day = new Date(Date.UTC(2040, 0, 1 + (Number(suffix) % 7000))).toISOString().slice(0, 10);
  async function create(kind: string, code: string, attributes: Record<string, unknown>) {
    const response = await page.request.post(`/api/masters/${kind}`, { headers, data: { code, name: code, attributes } });
    expect(response.status()).toBe(201);
    return response.json() as Promise<{ id: number; code: string }>;
  }
  const warehouse = await create('warehouse', `E2E-W-${suffix}`, {});
  const location = await create('warehouse-location', `E2E-L-${suffix}`, {
    warehouse_id: warehouse.id, stock_kind: 'loose', picking_sequence: 1,
  });
  const product = await create('product', `E2E-P-${suffix}`, { owner: 'sanko' });
  const vehicle = await create('vehicle', `E2E-V-${suffix}`, {});
  const receipt = await page.request.post('/api/warehouse/receipts', { headers, data: {
    reference: `E2E-${suffix}`, product_id: product.id, location_id: location.id,
    received_on: day, lot: 'E2E-LOT', quantity: '10',
  } });
  expect(receipt.status()).toBe(201);
  const row = Array<string>(64).fill('');
  row[7] = `E2E-S-${suffix}`;
  row[8] = `E2E Destination ${suffix}`;
  row[23] = product.code;
  row[25] = '8';
  const imported = await page.request.post('/api/imports', { headers, multipart: {
    selected_date: day, file: {
      name: `sanko-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`header\n${row.join(',')}`),
    },
  } });
  expect(imported.status()).toBe(201);
  const draft = await page.request.get(`/api/dispatch/${day}`, { headers });
  const initial = await draft.json();
  const assigned = await page.request.put(`/api/dispatch/${day}`, { headers, data: {
    revision: initial.revision, shipment_id: initial.shipments[0].key, vehicle_id: vehicle.id,
  } });
  expect(assigned.status()).toBe(200);

  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByLabel('Ngày giao').fill(day);
  await page.getByRole('button', { name: 'Xác nhận xuất hàng', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByRole('button', { name: 'Hủy xác nhận xuất hàng' })).toBeVisible();
  await page.getByRole('link', { name: 'Thực tế xuất hàng' }).click();
  await expect(page.getByRole('row', { name: new RegExp(product.code) })).toContainText('Đã xác nhận xuất hàng');
  async function closingStock() {
    const response = await page.request.get(`/api/warehouse/daily/${day}`, { headers });
    const rows = await response.json() as { product_id: number; closing: string }[];
    return Number(rows.find(item => item.product_id === product.id)?.closing);
  }
  expect(await closingStock()).toBe(2);
  await page.getByRole('link', { name: 'Chi tiết chất hàng', exact: true }).click();
  await page.getByRole('button', { name: 'Chứng từ tiếng Nhật' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/確定済み.*PROVISIONAL_TEMPLATE/)).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Tải PDF' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe(`dispatch-${day}.pdf`);
  await download.saveAs('test-results/browser-smoke/phase33-live-dispatch.pdf');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Hóa đơn', exact: true }).click();
  await expect(page.getByRole('button', { name: 'In hoặc lưu PDF' })).toBeEnabled();
  await page.pdf({ path: 'test-results/browser-smoke/phase33-billing-preview.pdf', preferCSSPageSize: true });
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByRole('button', { name: 'Hủy xác nhận xuất hàng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByRole('button', { name: 'Xác nhận xuất hàng', exact: true })).toBeVisible();
  expect(await closingStock()).toBe(10);
  await page.getByRole('link', { name: 'Thực tế xuất hàng' }).click();
  await expect(page.getByRole('row', { name: new RegExp(product.code) })).toContainText('Đã hủy xác nhận');
  await page.getByRole('link', { name: 'Tồn kho theo vị trí', exact: true }).click();
  await page.getByRole('row', { name: new RegExp(product.code) }).getByRole('button', { name: 'Lịch sử kho' }).click();
  await expect(page.getByRole('dialog').getByRole('row', { name: /Xuất kho.*-8/ })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('row', { name: /Hoàn kho.*8/ })).toBeVisible();
  await page.getByRole('dialog').locator('.ant-modal-close').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Phân tích kho', exact: true }).click();
  const analysis = page.getByRole('dialog');
  await expect(analysis.getByRole('row', { name: new RegExp(`Hoàn kho.*E2E-${suffix}`) })).toBeVisible();
  const csv = page.waitForEvent('download');
  await analysis.getByRole('button', { name: 'Tải CSV' }).click();
  expect((await csv).suggestedFilename()).toBe('warehouse-movements.csv');
  await analysis.getByRole('tab', { name: 'Phân tích ABC' }).click();
  await analysis.getByPlaceholder('Chủ hàng', { exact: true }).fill('sanko');
  await analysis.getByPlaceholder('Chủ hàng', { exact: true }).press('Enter');
  await analysis.getByRole('textbox', { name: 'Sản phẩm', exact: true }).fill(product.code);
  await expect(analysis.getByRole('row', { name: new RegExp(product.code) })).toContainText('Chưa có xuất kho');
  await analysis.locator('.ant-modal-close').click();
  await expect(analysis).toBeHidden();
}

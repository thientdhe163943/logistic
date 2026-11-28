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
  expect((await page.request.post('/api/warehouse/receipts', { headers, data: {
    reference: `E2E-${suffix}`, product_id: product.id, location_id: location.id,
    received_on: day, lot: 'E2E-LOT', quantity: '10',
  } })).status()).toBe(409);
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
  const beforeConfirm = await (await page.request.get(`/api/dispatch/${day}`, { headers })).json();
  expect((await page.request.post(`/api/shipments/${day}/confirm`, { headers, data: {
    revision: beforeConfirm.revision + 5,
  } })).status()).toBe(409);

  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByLabel('Ngày giao').fill(day);
  await page.getByRole('button', { name: 'Xác nhận xuất hàng', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByRole('button', { name: 'Hủy xác nhận xuất hàng' })).toBeVisible();
  const actualsPath = `/api/shipments/actuals/${day}`;
  const confirmRetry = await page.request.post(`/api/shipments/${day}/confirm`, { headers, data: {
    revision: beforeConfirm.revision,
  } });
  expect(confirmRetry.status()).toBe(200);
  expect(await (await page.request.get(actualsPath, { headers })).json()).toMatchObject([
    { id: (await confirmRetry.json()).event_id, reversed: false },
  ]);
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
  await page.getByRole('button', { name: 'Xem trước giao lô nhỏ' }).click();
  await expect(page.getByRole('dialog').getByRole('row', { name: new RegExp(`E2E Destination ${suffix}`) })).toBeVisible();
  await page.screenshot({ path: 'test-results/browser-smoke/phase45b-small-lot.png' });
  await page.getByRole('dialog').locator('.ant-modal-close').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.pdf({ path: 'test-results/browser-smoke/phase33-billing-preview.pdf', preferCSSPageSize: true });
  await page.getByRole('link', { name: 'Điều xe', exact: true }).click();
  await page.getByRole('button', { name: 'Hủy xác nhận xuất hàng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByRole('button', { name: 'Xác nhận xuất hàng', exact: true })).toBeVisible();
  const undoRetry = await page.request.post(`/api/shipments/${day}/undo`, { headers, data: {
    revision: beforeConfirm.revision + 1,
  } });
  expect(undoRetry.status()).toBe(200);
  expect(await (await page.request.get(actualsPath, { headers })).json()).toMatchObject([
    { id: (await confirmRetry.json()).event_id, reversed: true },
  ]);
  expect(await closingStock()).toBe(10);
  await page.getByRole('link', { name: 'Thực tế xuất hàng' }).click();
  await expect(page.getByRole('row', { name: new RegExp(product.code) })).toContainText('Đã hủy xác nhận');
  await page.getByRole('button', { name: 'Lịch sử thay đổi xuất hàng' }).click();
  const changes = page.getByRole('dialog');
  await changes.getByLabel('Mã dòng xuất hàng').fill(initial.shipments[0].key);
  await changes.getByLabel('Số lượng mới').fill('9');
  await changes.getByLabel('Lý do đề nghị').fill('E2E correction');
  const changePreview = page.waitForResponse(response => response.url().endsWith('/api/shipments/changes/preview'));
  await changes.getByRole('button', { name: 'Xem trước', exact: true }).click();
  const proposedChange = await changePreview;
  expect(proposedChange.status(), await proposedChange.text()).toBe(200);
  await expect(changes.getByText('Ảnh hưởng dự kiến', { exact: false })).toBeVisible();
  await changes.getByRole('button', { name: 'Lưu đề xuất' }).click();
  await expect(changes.getByRole('row', { name: new RegExp(initial.shipments[0].key) })).toContainText('Chờ duyệt');
  await changes.getByRole('button', { name: initial.shipments[0].key, exact: true }).click();
  const correction = page.getByRole('dialog', { name: 'Hiệu chỉnh' });
  await expect(correction.getByText('E2E correction', { exact: true })).toBeVisible();
  await correction.getByRole('button', { name: 'Đóng' }).click();
  await expect(correction).toBeHidden();
  await changes.getByRole('textbox', { name: 'Lý do duyệt' }).fill('E2E review');
  const changeRow = changes.getByRole('row', { name: new RegExp(initial.shipments[0].key) });
  await changeRow.getByRole('button', { name: 'Duyệt đề xuất' }).click();
  const review = page.getByRole('dialog', { name: 'Duyệt đề xuất' });
  await expect(review.getByText('Quyết định duyệt được lưu riêng.')).toBeVisible();
  await review.getByRole('button', { name: 'Duyệt đề xuất' }).click();
  await expect(review).toBeHidden();
  await expect(changeRow).toContainText('Đã duyệt');
  expect(await closingStock()).toBe(10);
  await page.screenshot({ path: 'test-results/browser-smoke/phase45b-shipment-changes.png' });
  await changes.locator('.ant-modal-close').click();
  await expect(changes).toBeHidden();
  await page.getByRole('link', { name: 'Tồn kho theo vị trí', exact: true }).click();
  await page.getByRole('row', { name: new RegExp(product.code) }).getByRole('button', { name: 'Lịch sử kho' }).click();
  await expect(page.getByRole('dialog').getByRole('row', { name: /Xuất kho.*-8/ })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('row', { name: /Hoàn kho.*8/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();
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
  await expect(analysis.getByRole('region', { name: 'Phân bố nhóm ABC' })).toBeVisible();
  await analysis.getByRole('button', { name: product.code, exact: true }).click();
  const abcDetail = page.getByRole('dialog', { name: 'Phân tích ABC' });
  await expect(abcDetail.getByText('Chưa có xuất kho')).toBeVisible();
  await abcDetail.getByRole('button', { name: 'Đóng' }).click();
  await expect(abcDetail).toBeHidden();
  await page.screenshot({ path: 'test-results/phase47/advanced/warehouse-abc-1440.png', animations: 'disabled' });
  await analysis.getByRole('button', { name: 'Lưu phân tích ABC' }).click();
  const history = analysis.getByRole('combobox', { name: 'Lịch sử ABC' });
  await history.click();
  await expect(page.locator('.ant-select-item-option-content').filter({ hasText: day }).first()).toBeVisible();
  await page.locator('.ant-select-item-option-content').filter({ hasText: day }).first().click();
  await analysis.getByRole('tab', { name: 'Đối soát tồn kho' }).click();
  const reconciliation = analysis.getByRole('row', { name: /E2E-LOT/ }).first();
  await expect(reconciliation).toContainText('Chờ số dư độc lập');
  await expect(reconciliation).toContainText('Chưa có dữ liệu');
  await analysis.locator('.ant-modal-close').click();
  await expect(analysis).toBeHidden();
  await page.getByRole('link', { name: 'Hư hỏng và bảo hiểm' }).click();
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  const incident = page.getByRole('dialog');
  await incident.getByLabel('ID sản phẩm').fill(String(product.id));
  await incident.getByLabel('Mã lô').fill('E2E-LOT');
  await incident.getByLabel('Số lượng').fill('1');
  await incident.getByLabel('ID phiếu nhập').fill(String((await receipt.json()).id));
  await incident.getByRole('button', { name: 'Lưu', exact: true }).click();
  const logged = page.getByRole('row', { name: new RegExp(product.code) });
  await expect(logged).toContainText('Thiếu đơn giá');
  const damageId = await logged.getByRole('cell').first().textContent();
  await page.getByRole('tab', { name: 'Bảo hiểm', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  await incident.getByLabel('ID hư hỏng').fill(damageId ?? '');
  await incident.getByLabel('Mã hồ sơ').fill(`E2E-CLAIM-${suffix}`);
  await incident.getByLabel('Đơn vị bảo hiểm').fill('E2E insurer');
  await incident.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(`E2E-CLAIM-${suffix}`) })).toBeVisible();
  expect(await closingStock()).toBe(10);
}

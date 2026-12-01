import { BusinessDialog, DetailDrawer, FormSelect } from './design-system';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Table, Tree } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { WarehouseAnalysis } from './warehouse-analysis';
import { WarehouseMap, type LocationNode } from './warehouse-map';

type MasterOptions = { items: { id: number; code: string; name: string; owner_scope: string }[] };
type Receipt = {
  id: number; reference: string; owner: string; product: string; lot: string; warehouse: string;
  location: string; quantity: string; available: string; received_on: string; expires_on: string | null;
};
type Warehouse = { items: Receipt[]; has_more: boolean; can_receive: boolean };
type ReceiptForm = {
  reference: string; product_id: number; location_id: number; lot: string; expires_on?: string; quantity: string;
};
type Daily = { product_id: number; owner: string; opening: string; inbound: string; outbound: string; reversal: string; closing: string };
type Movements = { receipt: { reference: string; lot: string; received_on: string; quantity: string }; has_more: boolean;
  items: { id: number; day: string; kind: string; quantity: string; shipment_key: string; actor: string }[] };
function treeItems(nodes: LocationNode[]): { key: number; title: string; children: ReturnType<typeof treeItems> }[] {
  return nodes.map(node => ({ key: node.id, title: `${node.code} · ${node.name}`, children: treeItems(node.children) }));
}

export function WarehousePage({ tenant, day, canReview }: { tenant: string; day: string; canReview: boolean }) {
  const { t } = useLanguage();
  const client = useQueryClient();
  const [mode, setMode] = useState<'map' | 'table'>('map');
  const [filter, setFilter] = useState('');
  const [node, setNode] = useState<number>();
  const [analysis, setAnalysis] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<number>();
  const [movementOffset, setMovementOffset] = useState(0);
  const [form] = Form.useForm<ReceiptForm>();
  const stock = useQuery({
    queryKey: ['warehouse', tenant, filter, offset, node],
    queryFn: () => {
      const params = new URLSearchParams({ q: filter, offset: String(offset) });
      if (node != null) params.set('node_id', String(node));
      return api<Warehouse>(`/warehouse?${params}`, tenant);
    },
  });
  const tree = useQuery({ queryKey: ['warehouse-tree', tenant],
    queryFn: () => api<LocationNode[]>('/warehouse/hierarchy', tenant) });
  const products = useQuery({
    queryKey: ['receipt-products', tenant], enabled: stock.data?.can_receive,
    queryFn: () => api<MasterOptions>('/masters/product?active=true', tenant),
  });
  const locations = useQuery({
    queryKey: ['receipt-locations', tenant], enabled: stock.data?.can_receive,
    queryFn: () => api<MasterOptions>('/masters/warehouse-location?active=true', tenant),
  });
  const movements = useQuery({
    queryKey: ['receipt-movements', tenant, receipt, movementOffset], enabled: receipt != null,
    queryFn: () => api<Movements>(`/warehouse/receipts/${receipt}/movements?offset=${movementOffset}`, tenant),
  });
  async function receive(values: ReceiptForm) {
    if (!day || busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/warehouse/receipts', tenant, {
        method: 'POST', body: JSON.stringify({ ...values, received_on: day, expires_on: values.expires_on || null }),
      });
      form.resetFields();
      setOffset(0);
      await Promise.all([stock.refetch(), client.invalidateQueries({ queryKey: ['warehouse-map-stock', tenant] })]);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const failure = stock.error ?? products.error ?? locations.error;
  return <>
    <Alert type="info" message={t('Sổ kho phát triển. Tồn khả dụng đã trừ xuất kho và cộng hoàn kho.')} />
    <div className="toolbar">
      <Button type={mode === 'map' ? 'primary' : 'default'} onClick={() => setMode('map')}>{t('Sơ đồ kho theo tầng')}</Button>
      <Button type={mode === 'table' ? 'primary' : 'default'} onClick={() => setMode('table')}>{t('Danh sách tồn kho')}</Button>
      <Button onClick={() => setAnalysis(true)}>{t('Phân tích kho')}</Button>
    </div>
    {mode === 'map' && (tree.error ? <Alert type="error" message={t(errorMessage(tree.error))}
      action={<Button onClick={() => void tree.refetch()}>{t('Thử lại')}</Button>} /> : tree.data ?
      <WarehouseMap tenant={tenant} roots={tree.data} onHistory={id => { setMovementOffset(0); setReceipt(id); }}
        onInventory={id => { setFilter(''); setNode(id); setOffset(0); setMode('table'); }} /> :
      <p role="status">{t('Đang tải sơ đồ kho…')}</p>)}
    <BusinessDialog open={analysis} title={t('Phân tích kho')} onCancel={() => setAnalysis(false)} footer={null} width={960}>
      {analysis && <WarehouseAnalysis tenant={tenant} day={day} canReview={canReview && stock.data?.can_receive === true} />}
    </BusinessDialog>
    <div className="warehouse-layout" hidden={mode !== 'table'}>
    <details open className="warehouse-tree">
      <summary>{t('Cây vị trí kho')}</summary>
      {tree.error && <Alert type="error" message={t(errorMessage(tree.error))} />}
      <Tree treeData={treeItems(tree.data ?? [])} selectedKeys={node == null ? [] : [node]}
        onSelect={keys => { setNode(keys.length ? Number(keys[0]) : undefined); setOffset(0); }} />
    </details>
    <div className="warehouse-workspace">
    {(error || failure) && <Alert type="error" message={t(error || errorMessage(failure))} />}
    {stock.data?.can_receive && <Form form={form} layout="inline" className="toolbar" onFinish={receive}>
      <Form.Item name="reference" label={t('Mã phiếu nhập')} rules={[{ required: true }]}><Input maxLength={80} /></Form.Item>
      <Form.Item name="product_id" label={t('Sản phẩm')} rules={[{ required: true }]}>
        <FormSelect showSearch optionFilterProp="label" loading={products.isFetching} options={products.data?.items
          .filter(item => ['sanko', 'ace', 'otsuka'].includes(item.owner_scope))
          .map(item => ({ value: item.id, label: `${item.code} · ${item.name}` }))} />
      </Form.Item>
      <Form.Item name="location_id" label={t('Vị trí kệ')} rules={[{ required: true }]}>
        <FormSelect showSearch optionFilterProp="label" loading={locations.isFetching} options={locations.data?.items
          .map(item => ({ value: item.id, label: `${item.code} · ${item.name}` }))} />
      </Form.Item>
      <Form.Item name="lot" label={t('Mã lô')} rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
      <Form.Item name="quantity" label={t('Số lượng')} rules={[{ required: true }]}><Input inputMode="decimal" /></Form.Item>
      <Form.Item name="expires_on" label={t('Hạn dùng')}><Input type="date" /></Form.Item>
      <Button type="primary" htmlType="submit" disabled={!day} loading={busy}>{t('Ghi nhận nhập kho')}</Button>
    </Form>}
    <div className="toolbar">
      <Input.Search aria-label={t('Tìm theo sản phẩm, lô hoặc vị trí')} maxLength={160} onSearch={value => { setFilter(value); setOffset(0); }} />
      <Button disabled={!offset} onClick={() => setOffset(offset - 50)}>{t('Trang trước')}</Button>
      <Button disabled={!stock.data?.has_more} onClick={() => setOffset(offset + 50)}>{t('Trang sau')}</Button>
    </div>
    <Table size="small" rowKey="id" pagination={false} loading={stock.isFetching} dataSource={stock.data?.items} scroll={{ x: 850 }}
      columns={[
        { title: t('Mã phiếu nhập'), dataIndex: 'reference' }, { title: t('Kho'), dataIndex: 'warehouse' },
        { title: t('Vị trí kệ'), dataIndex: 'location' }, { title: t('Chủ hàng'), dataIndex: 'owner' },
        { title: t('Sản phẩm'), dataIndex: 'product' }, { title: t('Mã lô'), dataIndex: 'lot' },
        { title: t('Số lượng'), dataIndex: 'quantity', render: stockQuantity }, { title: t('Tồn khả dụng'), dataIndex: 'available', render: stockQuantity },
        { title: t('Ngày nhập'), dataIndex: 'received_on' },
        { title: t('Hạn dùng'), dataIndex: 'expires_on' },
        { title: t('Thao tác'), render: (_, row) => <Button size="small" onClick={() => {
          setMovementOffset(0);
          setReceipt(row.id);
        }}>{t('Lịch sử kho')}</Button> },
      ]} />
    </div>
    </div>
    <DetailDrawer open={receipt != null} title={t('Lịch sử kho')} width={620} onClose={() => setReceipt(undefined)}>
      {movements.error && <Alert type="error" message={t(errorMessage(movements.error))} />}
      {movements.data && <p>{movements.data.receipt.reference} · {movements.data.receipt.lot}
        {' · '}{movements.data.receipt.received_on} · +{stockQuantity(movements.data.receipt.quantity)}</p>}
      <Table size="small" rowKey="id" loading={movements.isFetching} pagination={false} scroll={{ x: true }}
        dataSource={movements.data?.items} columns={[
          { title: t('Ngày'), dataIndex: 'day' },
          { title: t('Thao tác'), render: (_, row) => t(row.kind === 'undo' ? 'Hoàn kho' : 'Xuất kho') },
          { title: t('Số lượng'), dataIndex: 'quantity', render: stockQuantity },
          { title: t('Mã dòng xuất hàng'), dataIndex: 'shipment_key' },
          { title: t('Người cập nhật'), dataIndex: 'actor' },
        ]} />
      <Button disabled={!movementOffset} onClick={() => setMovementOffset(movementOffset - 50)}>{t('Trang trước')}</Button>
      <Button disabled={!movements.data?.has_more} onClick={() => setMovementOffset(movementOffset + 50)}>{t('Trang sau')}</Button>
    </DetailDrawer>
  </>;
}

export function DailyInventoryPage({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const totals = useQuery({
    queryKey: ['warehouse-daily', tenant, day], enabled: Boolean(day),
    queryFn: () => api<Daily[]>(`/warehouse/daily/${day}`, tenant),
  });
  return <>
    <Alert type="info" message={t('Số dư phát triển từ phiếu nhập, xuất và hoàn kho.')} />
    {totals.error && <Alert type="error" message={t(errorMessage(totals.error))} />}
    <Table size="small" rowKey="product_id" scroll={{ x: 730 }} loading={totals.isFetching} dataSource={totals.data}
      columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('ID sản phẩm'), dataIndex: 'product_id' },
        { title: t('Tồn đầu ngày'), dataIndex: 'opening', render: stockQuantity }, { title: t('Nhập trong ngày'), dataIndex: 'inbound', render: stockQuantity },
        { title: t('Xuất trong ngày'), dataIndex: 'outbound', render: stockQuantity }, { title: t('Hoàn kho'), dataIndex: 'reversal', render: stockQuantity },
        { title: t('Tồn cuối ngày'), dataIndex: 'closing', render: stockQuantity },
      ]} />
  </>;
}
import { stockQuantity } from './stock-quantity';

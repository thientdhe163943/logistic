import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Table, Tabs } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from './api';
import { useLanguage } from './localization';

type Movement = { id: number; kind: string; day: string; quantity: string; lot: string; owner: string;
  reference: string; shipment_key: string | null; actor: string | null };
type Abc = { product_id: number; code: string; name: string; count: number; class: string; cumulative_percent: string };
type Proposal = { receipt_id: number; product: string; lot: string; current_location: string; proposed_location: string;
  class: string; outbound_lines: number; required_units: string };
const kinds: Record<string, string> = { inbound: 'Nhập kho', outbound: 'Xuất kho', reversal: 'Hoàn kho' };

export function WarehouseAnalysis({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState('movements');
  const [start, setStart] = useState(day);
  const [end, setEnd] = useState(day);
  const [owner, setOwner] = useState('');
  const [lot, setLot] = useState('');
  const [kind, setKind] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [aThreshold, setAThreshold] = useState('70');
  const [bThreshold, setBThreshold] = useState('90');
  const [productSearch, setProductSearch] = useState('');
  const [warehouse, setWarehouse] = useState<number>();
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const params = new URLSearchParams({ start, end, owner, lot, offset: String(offset), ...filters });
  if (kind) params.set('kind', kind);
  const ledgerPath = `/warehouse/movements?${params}`;
  const ledger = useQuery({
    queryKey: [tenant, ledgerPath], enabled: tab === 'movements' && !!start && !!end,
    queryFn: () => api<{ items: Movement[]; has_more: boolean }>(ledgerPath, tenant),
  });
  const abc = useQuery({
    queryKey: [tenant, 'warehouse-abc', start, end, owner, aThreshold, bThreshold],
    enabled: tab === 'abc' && !!owner && !!start && !!end && !!aThreshold && !!bThreshold,
    queryFn: () => api<{ items: Abc[] }>(`/warehouse/abc?${new URLSearchParams({
      start, end, owner, a_threshold: aThreshold, b_threshold: bThreshold,
    })}`, tenant),
  });
  const warehouses = useQuery({
    queryKey: [tenant, 'warehouse-report-options'], enabled: tab === 'recommendations',
    queryFn: () => api<{ id: number; code: string; name: string; kind: string }[]>('/warehouse/hierarchy', tenant),
  });
  const recommendations = useQuery({
    queryKey: [tenant, 'warehouse-recommendations', start, end, owner, warehouse],
    enabled: tab === 'recommendations' && !!warehouse && !!owner && !!start && !!end,
    queryFn: () => api<{ status: string; items: Proposal[] }>(`/warehouse/storage-recommendations?${new URLSearchParams({
      start, end, owner, warehouse_id: String(warehouse),
    })}`, tenant),
  });
  async function download() {
    setError('');
    try {
      const response = await fetch(`/api${ledgerPath}&export=true`, { headers: { 'X-Tenant': tenant } });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'warehouse-movements.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  const problem = tab === 'movements' ? ledger.error : tab === 'abc' ? abc.error : warehouses.error ?? recommendations.error;
  return <>
    <Space wrap>
      <label>{t('Bắt đầu')} <input type="date" value={start} onChange={event => { setStart(event.target.value); setOffset(0); }} /></label>
      <label>{t('Kết thúc')} <input type="date" value={end} onChange={event => { setEnd(event.target.value); setOffset(0); }} /></label>
      <Input.Search aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} allowClear onSearch={value => { setOwner(value); setOffset(0); }} />
    </Space>
    {(problem || error) && <Alert type="error" message={t(error || errorMessage(problem))} />}
    <Tabs activeKey={tab} onChange={setTab} items={[
      { key: 'movements', label: t('Báo cáo biến động kho'), children: <>
        <Space wrap>
          <Input.Search aria-label={t('Mã lô')} placeholder={t('Mã lô')} allowClear onSearch={value => { setLot(value); setOffset(0); }} />
          <Select aria-label={t('Thao tác')} placeholder={t('Thao tác')} allowClear
            options={Object.entries(kinds).map(([value, label]) => ({ value, label: t(label) }))}
            onChange={value => { setKind(value ?? ''); setOffset(0); }} />
          <Button disabled={!start || !end} onClick={() => void download()}>{t('Tải CSV')}</Button>
        </Space>
        <Space wrap>
          {[['product_id', 'ID sản phẩm'], ['location_id', 'ID vị trí'], ['reference', 'Mã phiếu nhập'],
            ['actor', 'Người cập nhật']].map(([key, label]) =>
            <Input.Search key={key} aria-label={t(label)} placeholder={t(label)} allowClear onSearch={value => {
              setFilters(previous => {
                const next = { ...previous };
                if (value.trim()) next[key] = value.trim();
                else delete next[key];
                return next;
              });
              setOffset(0);
            }} />)}
        </Space>
        <Table size="small" rowKey={row => `${row.kind}:${row.id}`} scroll={{ x: true }} pagination={false}
          dataSource={ledger.data?.items} loading={ledger.isFetching} columns={[
            { title: t('Ngày'), dataIndex: 'day' },
            { title: t('Thao tác'), render: (_, row) => t(kinds[row.kind]) },
            { title: t('Mã phiếu nhập'), dataIndex: 'reference' },
            { title: t('Chủ hàng'), dataIndex: 'owner' },
            { title: t('Mã lô'), dataIndex: 'lot' },
            { title: t('Số lượng'), dataIndex: 'quantity' },
            { title: t('Mã dòng xuất hàng'), dataIndex: 'shipment_key' },
            { title: t('Người cập nhật'), dataIndex: 'actor' },
          ]} />
        <Button disabled={!offset} onClick={() => setOffset(offset - 50)}>{t('Trang trước')}</Button>
        <Button disabled={!ledger.data?.has_more} onClick={() => setOffset(offset + 50)}>{t('Trang sau')}</Button>
      </> },
      { key: 'abc', label: t('Phân tích ABC'), children: <>
        <Alert type="info" message={t(owner ? 'ABC thử nghiệm theo tần suất dòng xuất kho' : 'Nhập mã chủ hàng để xem phân tích ABC.')} />
        <Space wrap>
          <label>A (%) <input type="number" min="1" max="98" value={aThreshold} onChange={event => setAThreshold(event.target.value)} /></label>
          <label>B (%) <input type="number" min="2" max="99" value={bThreshold} onChange={event => setBThreshold(event.target.value)} /></label>
          <Input aria-label={t('Sản phẩm')} placeholder={t('Sản phẩm')} value={productSearch}
            onChange={event => setProductSearch(event.target.value)} />
        </Space>
        <Table size="small" rowKey="product_id" scroll={{ x: true }} dataSource={abc.data?.items.filter(item =>
          `${item.code} ${item.name}`.toLowerCase().includes(productSearch.trim().toLowerCase()))}
          loading={abc.isFetching} columns={[
            { title: t('Mã'), dataIndex: 'code' }, { title: t('Sản phẩm'), dataIndex: 'name' },
            { title: t('Dòng xuất kho'), dataIndex: 'count' },
            { title: t('Phân loại'), render: (_, row) => row.class === 'no_activity' ? t('Chưa có xuất kho') : row.class },
            { title: t('Tỷ lệ tích lũy (%)'), dataIndex: 'cumulative_percent' },
          ]} />
      </> },
      { key: 'recommendations', label: t('Đề xuất vị trí'), children: <>
        <Select aria-label={t('Kho')} placeholder={t('Kho')} value={warehouse} onChange={setWarehouse}
          options={warehouses.data?.filter(row => row.kind === 'warehouse')
            .map(row => ({ value: row.id, label: `${row.code} · ${row.name}` }))} />
        <Alert type="info" message={t(recommendations.data?.status === 'configuration_required'
          ? 'Cần cấu hình chính sách đề xuất vị trí.' : 'Xem trước vị trí lưu kho theo ABC')} />
        <Table size="small" rowKey="receipt_id" scroll={{ x: true }} dataSource={recommendations.data?.items}
          loading={recommendations.isFetching} columns={[
            { title: t('Sản phẩm'), dataIndex: 'product' }, { title: t('Mã lô'), dataIndex: 'lot' },
            { title: t('Vị trí hiện tại'), dataIndex: 'current_location' },
            { title: t('Vị trí đề xuất'), dataIndex: 'proposed_location' },
            { title: t('Phân loại'), dataIndex: 'class' }, { title: t('Dòng xuất kho'), dataIndex: 'outbound_lines' },
            { title: t('Số lượng'), dataIndex: 'required_units' },
          ]} />
      </> },
    ]} />
  </>;
}
